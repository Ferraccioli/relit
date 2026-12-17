import { DIA, MIN, inicioDoDia, chaveDia, partes } from "./tempo.ts";

// Regras do diagnóstico: o que é uma conversa, quem parou, quanto tempo esperou e quanto pode entrar.

export type Faixa = { ligado: boolean; abre: string; fecha: string };
export type Horario = { semana: Faixa; sabado: Faixa; domingo: Faixa };
/** Datas fora do padrão, por dia (`2026-12-24`). Dia ausente segue o horário normal; "normal" diz que alguém já conferiu a data. */
export type Especiais = Record<string, "normal" | "ate12" | "fechado">;
export type Expediente = { horario: Horario; especiais: Especiais };

export type Mensagem = { de: "contato" | "clinica"; em: Date; texto: string; automatica?: boolean };

export type Analise = {
  comercial: boolean;
  /** Ainda não dá para saber o que a pessoa quer ("Boa tarde"). */
  indefinida: boolean;
  pedido: string;
  agendou: boolean;
  agendadoPara: string | null;
  causa: "demora" | "preco" | "convenio" | "agenda" | "sem-retorno" | "outro" | null;
  trecho: string | null;
  confianca: "alta" | "media" | "baixa";
  ondeParou: string;
  motivo: string;
  mensagem: string;
  pergunta: "preco" | "onde" | "convenio" | "horario" | "pagamento" | null;
  textoErrado: boolean;
};

export type Episodio = {
  id: string;
  conversa_id: string;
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

export type Servico = { id: string; nome: string; preco: number };

export const HORARIO_PADRAO: Horario = {
  semana: { ligado: true, abre: "08:00", fecha: "17:00" },
  sabado: { ligado: true, abre: "08:00", fecha: "12:00" },
  domingo: { ligado: false, abre: "08:00", fecha: "12:00" },
};

/** Sete dias ou mais sem troca encerram um episódio; a próxima mensagem do contato abre outro. */
const SILENCIO = 7 * DIA;
/** Conversas bem atendidas de um serviço para medir a taxa dele em vez de usar a estimativa. */
export const MINIMO_PARA_MEDIR = 20;
/** Abaixo disso o diagnóstico avisa que a base é pequena. */
export const MINIMO_COMERCIAIS = 30;

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Abertura e fechamento no dia de `d`, ou `null` quando a clínica não abre. */
export function expedienteDoDia(d: Date, e: Expediente): [Date, Date] | null {
  const { semana } = partes(d);
  const f = semana === 0 ? e.horario.domingo : semana === 6 ? e.horario.sabado : e.horario.semana;
  const especial = e.especiais[chaveDia(d)];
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

/** Separa a conversa em episódios abertos pelo contato. Trecho aberto pela clínica não conta como conversa iniciada. */
export function separarEpisodios<M extends Mensagem>(mensagens: M[]): M[][] {
  const blocos: M[][] = [];
  let anterior: M | null = null;
  for (const m of mensagens) {
    if (!anterior || m.em.getTime() - anterior.em.getTime() >= SILENCIO) blocos.push([]);
    blocos[blocos.length - 1].push(m);
    anterior = m;
  }
  return blocos.filter((b) => b[0].de === "contato");
}

/** Primeira mensagem escrita por uma pessoa da clínica. Resposta automática de ausência não conta. */
export function primeiraResposta(episodio: Mensagem[]) {
  return episodio.find((m) => m.de === "clinica" && !m.automatica)?.em ?? null;
}

export type Situacao = "agendou" | "textoErrado" | "semResposta" | "parou" | "andamento" | "fora";

/**
 * Estado do episódio em `agora`. `parou` exige dois dias de atendimento sem retorno do contato;
 * `semResposta`, uma mensagem dele esperando além da meta, contada com a clínica aberta.
 */
export function situacao(ep: Episodio, agora: Date, e: Expediente, janelaMin: number): Situacao {
  if (ep.agendou) return "agendou";
  const a = ep.analise;
  if (!a || (!a.comercial && !a.indefinida)) return "fora";
  const esperando = ep.ultima_de === "contato" && minutosUteis(ep.ultima_em, agora, e) > janelaMin;
  if (a.indefinida) return esperando ? "semResposta" : "fora";
  if (a.textoErrado) return "textoErrado";
  if (esperando) return "semResposta";
  if (ep.ultima_de === "clinica" && diasUteisDepois(ep.ultima_em, agora, e) >= 2) return "parou";
  return "andamento";
}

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

export type Taxa = { de: number; ate: number; medida: boolean };

const ehCirurgia = (nome: string) => /cirurg|procedim|implante|laser|aplica[cç][aã]o/i.test(nome);

/**
 * Quantos em cada 10 marcam num serviço, entre as conversas respondidas dentro da meta.
 * Com menos de 20 dessas conversas vale a estimativa: 3 a 4 em cirurgia, 4 a 6 nos outros serviços.
 */
export function taxaDoServico(servico: Servico, eps: Episodio[], agora: Date, e: Expediente, janelaMin: number): Taxa {
  const bem = eps.filter((ep) => {
    if (!ep.comercial || ep.servico_id !== servico.id || situacao(ep, agora, e, janelaMin) === "andamento") return false;
    const r = ep.primeira_resposta_em;
    return !!r && minutosUteis(ep.inicio, r, e) <= janelaMin;
  });
  if (bem.length < MINIMO_PARA_MEDIR) return ehCirurgia(servico.nome) ? { de: 3, ate: 4, medida: false } : { de: 4, ate: 6, medida: false };
  const de = Math.min(9, Math.floor((bem.filter((ep) => ep.agendou).length / bem.length) * 10));
  return { de, ate: de + 1, medida: true };
}

export type LinhaDeValor = { servico: Servico; parados: number; taxa: Taxa; valor: [number, number] };

/** Quanto pode entrar em faturamento se a clínica retomar quem parou, por serviço, do maior para o menor. */
export function valorParado(eps: Episodio[], servicos: Servico[], agora: Date, e: Expediente, janelaMin: number) {
  const linhas: LinhaDeValor[] = servicos
    .map((servico) => {
      const parados = eps.filter((ep) => ep.servico_id === servico.id && ep.comercial && paradoSemMarcar(situacao(ep, agora, e, janelaMin))).length;
      const taxa = taxaDoServico(servico, eps, agora, e, janelaMin);
      const cheio = (parados * servico.preco) / 10;
      return { servico, parados, taxa, valor: [cheio * taxa.de, cheio * taxa.ate] as [number, number] };
    })
    .filter((l) => l.parados > 0)
    .sort((a, b) => b.valor[1] - a.valor[1]);
  const total: [number, number] = [linhas.reduce((s, l) => s + l.valor[0], 0), linhas.reduce((s, l) => s + l.valor[1], 0)];
  return { linhas, total };
}

/** Próxima lista da recepção: 8h ou 14h de um dia em que a clínica abre. */
export function proximaLista(agora: Date, e: Expediente) {
  for (let i = 0; i < 15; i++) {
    const dia = inicioDoDia(agora, i);
    if (!expedienteDoDia(dia, e)) continue;
    for (const h of HORAS_DA_LISTA) {
      const t = new Date(dia.getTime() + h * 60 * MIN);
      if (t > agora) return t;
    }
  }
  return null;
}

/** Última lista que já deveria ter saído, ou `null` se nenhuma saiu nos últimos 15 dias. */
export function ultimaLista(agora: Date, e: Expediente) {
  for (let i = 0; i < 15; i++) {
    const dia = inicioDoDia(agora, -i);
    if (!expedienteDoDia(dia, e)) continue;
    for (const h of [...HORAS_DA_LISTA].reverse()) {
      const t = new Date(dia.getTime() + h * 60 * MIN);
      if (t <= agora) return t;
    }
  }
  return null;
}
const HORAS_DA_LISTA = [8, 14];
