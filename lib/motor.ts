import { DIA, MIN, inicioDoDia, chaveDia, partes } from "./tempo.ts";

// Regras do diagnóstico: o que é uma conversa, quem parou, quanto tempo esperou e quanta receita dá para recuperar.

export type Faixa = { ligado: boolean; abre: string; fecha: string };
/** Uma faixa por dia da semana, de domingo (0) a sábado (6). */
export type Horario = Faixa[];
/**
 * Datas fora do padrão, por dia (`2026-12-25`). Dia ausente segue o horário normal; "normal" diz que alguém já conferiu a
 * data. Um horário (`{ abre, fecha }`) vale no lugar do da semana, inclusive em dia que normalmente fecha.
 */
export type Especiais = Record<string, "normal" | "ate12" | "fechado" | { abre: string; fecha: string }>;
export type Expediente = { horario: Horario; especiais: Especiais };

export type Mensagem = { de: "contato" | "clinica"; em: Date; texto: string; automatica?: boolean };

export type Chance = "alta" | "media" | "baixa";

export type Analise = {
  comercial: boolean;
  /** Ainda não dá para saber o que a pessoa quer ("Boa tarde"). */
  indefinida: boolean;
  pedido: string;
  agendou: boolean;
  agendadoPara: string | null;
  /** A pessoa disse que não vai marcar ou que já marcou em outro lugar. */
  naoVaiMarcar: boolean;
  /** Chance de a pessoa marcar se a clínica retomar agora. */
  chance: Chance;
  causa: "demora" | "preco" | "convenio" | "agenda" | "concorrente" | "sem-retorno" | "outro" | null;
  trecho: string | null;
  confianca: "alta" | "media" | "baixa";
  ondeParou: string;
  motivo: string;
  mensagem: string;
  /** A mensagem escrita com IA, quando alguém da clínica pediu. `mensagem` é o modelo das regras, que orienta a IA e fica de reserva. */
  pronta?: string;
  pergunta: "preco" | "onde" | "convenio" | "horario" | "pagamento" | null;
  textoErrado: boolean;
};

export type Episodio = {
  id: string;
  conversa_id: string;
  numero_id: string;
  /** Começou por um anúncio. */
  anuncio: boolean;
  inicio: Date;
  primeira_resposta_em: Date | null;
  ultima_em: Date;
  ultima_de: "contato" | "clinica";
  mensagens: number;
  servico_id: string | null;
  comercial: boolean;
  agendou: boolean;
  analise: Analise | null;
};

/** `taxa` é quantos marcam a cada 10 que perguntam; `cirurgia`, quantas avaliações viram cirurgia a cada 10, vazio fora de cirurgia. */
export type Servico = { id: string; nome: string; preco: number; taxa: number; cirurgia: number | null };

export const HORARIO_PADRAO: Horario = [
  { ligado: false, abre: "08:00", fecha: "12:00" },
  ...Array.from({ length: 5 }, () => ({ ligado: true, abre: "08:00", fecha: "17:00" })),
  { ligado: true, abre: "08:00", fecha: "12:00" },
];

/** Depois de sete dias sem troca, a próxima mensagem do contato abre outro episódio. */
const SILENCIO = 7 * DIA;
/** Abaixo disso o diagnóstico avisa que a base é pequena. */
export const MINIMO_COMERCIAIS = 30;

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Abertura e fechamento no dia de `d`, ou `null` quando a clínica não abre. */
export function expedienteDoDia(d: Date, e: Expediente): [Date, Date] | null {
  const especial = e.especiais[chaveDia(d)];
  const f = typeof especial === "object" ? { ligado: true, ...especial } : e.horario[partes(d).semana];
  if (!f.ligado || especial === "fechado") return null;
  const abre = minutos(f.abre);
  const fecha = especial === "ate12" ? Math.min(minutos(f.fecha), 12 * 60) : minutos(f.fecha);
  if (fecha <= abre) return null;
  const zero = inicioDoDia(d).getTime();
  return [new Date(zero + abre * MIN), new Date(zero + fecha * MIN)];
}

export function estaAberta(d: Date, e: Expediente) {
  const x = expedienteDoDia(d, e);
  return !!x && d >= x[0] && d < x[1];
}

/** Minutos de clínica aberta entre dois instantes. */
export function minutosUteis(de: Date, ate: Date, e: Expediente) {
  let soma = 0;
  for (let dia = inicioDoDia(de); dia < ate; dia = inicioDoDia(dia, 1)) {
    const x = expedienteDoDia(dia, e);
    if (!x) continue;
    const a = Math.max(de.getTime(), x[0].getTime());
    const b = Math.min(ate.getTime(), x[1].getTime());
    if (b > a) soma += b - a;
  }
  return soma / MIN;
}

/** Dias de atendimento que começaram depois do dia de `de`, até `ate` inclusive. */
export function diasUteisDepois(de: Date, ate: Date, e: Expediente) {
  let n = 0;
  for (let dia = inicioDoDia(de, 1); dia <= ate; dia = inicioDoDia(dia, 1)) if (expedienteDoDia(dia, e)) n++;
  return n;
}

/**
 * Separa a conversa em episódios abertos pelo contato. Trecho aberto pela clínica não conta como conversa iniciada,
 * e a retomada dela continua o episódio que tinha parado.
 */
export function separarEpisodios<M extends Mensagem>(mensagens: M[]): M[][] {
  const blocos: M[][] = [];
  let anterior: M | null = null;
  // A saudação automática do anúncio chega junto com a primeira mensagem, às vezes antes dela: espera para saber de que episódio é.
  let automaticas: M[] = [];
  for (const m of mensagens) {
    if (m.automatica) {
      automaticas.push(m);
      continue;
    }
    if (!anterior || (m.de === "contato" && m.em.getTime() - anterior.em.getTime() >= SILENCIO)) blocos.push([]);
    else blocos[blocos.length - 1].push(...automaticas);
    automaticas = [];
    blocos[blocos.length - 1].push(m);
    anterior = m;
  }
  if (anterior) blocos[blocos.length - 1].push(...automaticas.filter((m) => m.em.getTime() - anterior!.em.getTime() < SILENCIO));
  return blocos.filter((b) => b[0].de === "contato");
}

/** Primeira mensagem escrita por uma pessoa da clínica. Resposta automática de ausência não conta. */
export function primeiraResposta(episodio: Mensagem[]) {
  return episodio.find((m) => m.de === "clinica" && !m.automatica)?.em ?? null;
}

export type Situacao = "agendou" | "textoErrado" | "semResposta" | "parou" | "recusou" | "andamento" | "fora";

/**
 * Estado do episódio em `agora`. `parou` exige dois dias de atendimento sem retorno do contato;
 * `semResposta`, uma mensagem dele esperando além da meta, contada com a clínica aberta.
 */
export function situacao(ep: Episodio, agora: Date, e: Expediente, janelaMin: number): Situacao {
  if (ep.agendou) return "agendou";
  const a = ep.analise;
  if (!a || (!a.comercial && !a.indefinida)) return "fora";
  if (a.naoVaiMarcar) return "recusou";
  const esperando = ep.ultima_de === "contato" && minutosUteis(ep.ultima_em, agora, e) > janelaMin;
  if (a.indefinida) return esperando ? "semResposta" : "fora";
  if (a.textoErrado) return "textoErrado";
  if (esperando) return "semResposta";
  if (ep.ultima_de === "clinica" && diasUteisDepois(ep.ultima_em, agora, e) >= 2) return "parou";
  return "andamento";
}

/**
 * Como terminou, até `agora`, a conversa de quem a recepção retomou em `feitoEm`. `null` enquanto ainda conversam.
 * Um "não" de hoje pode virar agendamento numa análise seguinte.
 */
export function desfecho(ep: Episodio, respondeu: boolean, feitoEm: Date, agora: Date, e: Expediente): { como: "agendou" | "nao"; razao: string | null } | null {
  if (ep.agendou) return { como: "agendou", razao: null };
  if (!respondeu) return diasUteisDepois(feitoEm, agora, e) >= 2 ? { como: "nao", razao: "Parou de responder" } : null;
  const esperaClinica = ep.ultima_de === "contato";
  if (ep.analise?.naoVaiMarcar || (!esperaClinica && diasUteisDepois(ep.ultima_em, agora, e) >= 2)) return { como: "nao", razao: RAZAO[ep.analise?.causa ?? "outro"] };
  return null;
}
const RAZAO = { preco: "Achou caro", agenda: "Horário não serviu", concorrente: "Marcou em outro lugar", "sem-retorno": "Parou de responder", demora: "Parou de responder", convenio: "Queria usar convênio", outro: "Outro motivo" } as const;

export const paradoSemMarcar = (s: Situacao) => s === "textoErrado" || s === "semResposta" || s === "parou";

export function percentil(valores: number[], p: number) {
  if (!valores.length) return null;
  const v = [...valores].sort((a, b) => a - b);
  const i = (v.length - 1) * p;
  const baixo = Math.floor(i);
  return v[baixo] + ((v[baixo + 1] ?? v[baixo]) - v[baixo]) * (i - baixo);
}
export const mediana = (v: number[]) => percentil(v, 0.5);

/** Espera pela primeira resposta: minutos úteis quando chegou com a clínica aberta, corridos quando chegou fechada. */
export function espera(ep: Pick<Episodio, "inicio" | "primeira_resposta_em">, e: Expediente) {
  if (!ep.primeira_resposta_em) return null;
  const aberta = estaAberta(ep.inicio, e);
  const min = aberta ? minutosUteis(ep.inicio, ep.primeira_resposta_em, e) : (ep.primeira_resposta_em.getTime() - ep.inicio.getTime()) / MIN;
  return { aberta, min };
}

/** Mediana da primeira resposta, em minutos, com a clínica aberta e fechada. */
export function primeirasRespostas(eps: Episodio[], e: Expediente) {
  const dentro: number[] = [];
  const fora: number[] = [];
  for (const ep of eps) {
    const r = espera(ep, e);
    if (r) (r.aberta ? dentro : fora).push(r.min);
  }
  return { dentro: mediana(dentro), fora: mediana(fora) };
}

export type Taxa = { de: number; ate: number };

export const ehCirurgia = (nome: string) => /cirurg|procedim|implante|laser|aplica[cç][aã]o/i.test(nome);
/** Média do mercado usada até a clínica ajustar: 3 em cada 10 marcam cirurgia, 5 em cada 10 os outros serviços. */
export const taxaPadrao = (servico: string) => (ehCirurgia(servico) ? 3 : 5);
/** Referência até a clínica ajustar: 6 em cada 10 avaliações viram cirurgia. Fora de cirurgia, não se aplica. */
export const cirurgiaPadrao = (servico: string) => (ehCirurgia(servico) ? 6 : null);

/** Faixa em volta da taxa do serviço, perto de 20% para cada lado em números inteiros: 3 vira 3 a 4, 5 vira 4 a 6. */
export function faixaDaTaxa(taxa: number): Taxa {
  const largura = Math.max(1, Math.round(taxa * 0.4));
  const de = taxa - Math.floor(largura / 2);
  return { de, ate: Math.min(10, de + largura) };
}

/** Consulta ou avaliação que vem antes da cirurgia. */
const consultaDe = (s: Servico, servicos: Servico[]) => (ehCirurgia(s.nome) ? servicos.find((x) => x.id !== s.id && /consult|avalia/i.test(x.nome)) : undefined);

/** Quanto um paciente rende se fizer o que pediu. Cirurgia passa antes pela consulta, então soma as duas. */
export function valorDoPaciente(servicoId: string | null, servicos: Servico[]) {
  const s = servicos.find((x) => x.id === servicoId);
  return s ? s.preco + (consultaDe(s, servicos)?.preco ?? 0) : 0;
}

/**
 * Quanto vale em média quem marca o serviço. Na cirurgia, quem marca faz a consulta e só parte vira cirurgia:
 * consulta + preço × cirurgia / 10. Cirurgia sem a segunda taxa conta inteira.
 */
export function valeDoServico(s: Servico, servicos: Servico[]) {
  if (!ehCirurgia(s.nome)) return s.preco;
  return (consultaDe(s, servicos)?.preco ?? 0) + (s.preco * (s.cirurgia ?? 10)) / 10;
}

export type LinhaDeValor = { servico: Servico; parados: number; taxa: Taxa; vale: number; valor: [number, number] };

/**
 * Receita a recuperar se a clínica retomar quem não marcou, por serviço, do maior para o menor: pacientes × quantos
 * costumam marcar × quanto vale quem marca. `servicoDe` diz o serviço de cada paciente.
 */
export function receitaARecuperar<T>(pacientes: T[], servicoDe: (p: T) => string | null, servicos: Servico[]) {
  const linhas: LinhaDeValor[] = servicos
    .map((servico) => {
      const parados = pacientes.filter((p) => servicoDe(p) === servico.id).length;
      const taxa = faixaDaTaxa(servico.taxa);
      const vale = valeDoServico(servico, servicos);
      const cheio = (parados * vale) / 10;
      return { servico, parados, taxa, vale, valor: [cheio * taxa.de, cheio * taxa.ate] as [number, number] };
    })
    .filter((l) => l.parados > 0)
    .sort((a, b) => b.valor[1] - a.valor[1]);
  const total: [number, number] = [linhas.reduce((s, l) => s + l.valor[0], 0), linhas.reduce((s, l) => s + l.valor[1], 0)];
  return { linhas, total };
}

/** Receita a recuperar com quem parou sem marcar, lido nos episódios em `agora`. */
export function valorParado(eps: Episodio[], servicos: Servico[], agora: Date, e: Expediente, janelaMin: number) {
  const parados = eps.filter((ep) => ep.comercial && paradoSemMarcar(situacao(ep, agora, e, janelaMin)));
  return receitaARecuperar(parados, (ep) => ep.servico_id, servicos);
}

/** Temperatura de cada chance de marcar. */
export const TEMPERATURA: Record<Chance, string> = { alta: "Quente", media: "Morna", baixa: "Fria" };
/** Parte do valor do paciente que a temperatura costuma trazer de volta. */
const PESO: Record<Chance, number> = { alta: 0.6, media: 0.35, baixa: 0.15 };
/** Potencial do paciente: chance de marcar vezes quanto ele rende. */
export const potencial = (x: { chance: Chance; valor: number }) => PESO[x.chance] * x.valor;
export type Nivel = "alto" | "medio" | "baixo";
/** Alto a partir de R$ 1.500 de potencial, médio a partir de R$ 500. */
export const nivelDe = (x: { chance: Chance; valor: number }): Nivel => (potencial(x) >= 1500 ? "alto" : potencial(x) >= 500 ? "medio" : "baixo");
/** Ordem de retomada: maior potencial primeiro, depois quem falou por último. */
export const porPotencial = (a: { chance: Chance; valor: number; ultima_em: Date }, b: { chance: Chance; valor: number; ultima_em: Date }) => potencial(b) - potencial(a) || b.ultima_em.getTime() - a.ultima_em.getTime();

/** Dia em que vence o retorno de quem parou em `ultima`: o `dias`-ésimo dia de atendimento depois daquele dia. */
export function prazoDeRetorno(ultima: Date, dias: number, e: Expediente) {
  let dia = inicioDoDia(ultima);
  // Um ano sem dia de atendimento só acontece com o horário todo desligado; aí o prazo fica no último dia contado.
  for (let n = 0, voltas = 0; n < dias && voltas < 366; voltas++) {
    dia = inicioDoDia(dia, 1);
    if (expedienteDoDia(dia, e)) n++;
  }
  return dia;
}
