import "server-only";
import { sql } from "./banco.ts";
import { type Chance, type Episodio, type Expediente, type Servico, type Situacao, diasUteisDepois, ehCirurgia, estaAberta, expedienteDoDia, mediana, paradoSemMarcar, porPotencial, prazoDeRetorno, primeirasRespostas, receitaARecuperar, situacao, valorDoPaciente, valorParado } from "./motor.ts";
import { faixa, preco, valorCurto } from "./dinheiro.ts";
import { EPISODIOS, expediente } from "./sincronia.ts";
import { DIA, chaveDia, duracao, inicioDoDia, inicioDoMes, partes, semanaDe } from "./tempo.ts";
import type { Clinica } from "./tipos.ts";

// Contas que as telas mostram. Todas partem dos episódios e usam o horário, a meta e os preços de agora.

const comDatas = (e: Episodio): Episodio => ({ ...e, inicio: new Date(e.inicio), ultima_em: new Date(e.ultima_em), primeira_resposta_em: e.primeira_resposta_em && new Date(e.primeira_resposta_em) });

export type Diagnostico = { id: string; tipo: "gratis" | "completo"; de: Date; ate: Date; pronto_em: Date | null; erro: string | null; criado_em: Date };

export async function lerDiagnostico(clinicaId: string, tipo: "gratis" | "completo") {
  const [d] = await sql<(Diagnostico & { retrato: Episodio[] | null })[]>`
    select id, tipo, de, ate, pronto_em, erro, criado_em, retrato from diagnosticos where clinica_id = ${clinicaId} and tipo = ${tipo} order by criado_em desc limit 1`;
  return d ? { ...d, retrato: d.retrato?.map(comDatas) ?? null } : null;
}

/** Recorte das telas: só quem veio de anúncio e só um número de WhatsApp. */
export type Filtro = { anuncio: boolean; numero: string | null };
export const SEM_FILTRO: Filtro = { anuncio: false, numero: null };
/** Recorte que veio no endereço da página: `?origem=anuncio&numero=...`. */
export const filtroDa = (q: URLSearchParams): Filtro => ({ anuncio: q.get("origem") === "anuncio", numero: q.get("numero") });
export const filtrar = <T extends Pick<Episodio, "anuncio" | "numero_id">>(eps: T[], f: Filtro) => eps.filter((ep) => (!f.anuncio || ep.anuncio) && (!f.numero || ep.numero_id === f.numero));

type Lido = Pick<Episodio, "inicio" | "ultima_de" | "analise">;
const parouNoPreco = (ep: Lido) => ep.analise?.causa === "preco" && ep.ultima_de === "clinica";

/** Por que quem quase marcou parou, lido nas conversas e do lado da clínica. A mesma pessoa pode entrar em mais de um motivo. */
function motivosDaParada(parados: Episodio[], sit: Map<string, Situacao>, e: Expediente) {
  const n = (f: (ep: Episodio) => boolean) => parados.filter(f).length;
  return [
    { nome: "Parou numa pergunta da clínica", n: n((ep) => ep.ultima_de === "clinica") },
    { nome: "Perguntou onde fica e não marcou", n: n((ep) => ep.analise?.pergunta === "onde") },
    { nome: "Recebeu o preço e ninguém retornou", n: n(parouNoPreco) },
    { nome: "Escreveu fora do horário", n: n((ep) => !estaAberta(ep.inicio, e)) },
    { nome: "Recebeu o texto do serviço errado", n: n((ep) => !!ep.analise?.textoErrado) },
    { nome: "Ficou sem resposta", n: n((ep) => sit.get(ep.id) === "semResposta") },
    { nome: "Queria usar convênio", n: n((ep) => ep.analise?.causa === "convenio") },
  ].filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 6);
}

/** Um motivo só para quem foi retomado e não marcou, do lado do que a clínica pode mudar, na ordem em que se lê a conversa. */
export function causaDaClinica(ep: Lido, e: Expediente) {
  if (ep.analise?.textoErrado) return "Recebeu o texto do serviço errado";
  if (parouNoPreco(ep)) return "Recebeu o preço e ninguém retornou";
  if (ep.ultima_de === "clinica" && ep.analise?.causa !== "preco") return "Parou numa pergunta da clínica";
  if (!estaAberta(ep.inicio, e)) return "Escreveu fora do horário";
  if (ep.analise?.causa === "preco") return "Achou caro";
  return "Outro motivo ou sem causa clara";
}

/** Números do diagnóstico, calculados no instante em que ele ficou pronto. */
export function resumir(eps: Episodio[], c: Clinica, servicos: Servico[], em: Date) {
  const e = expediente(c);
  const sit = new Map<string, Situacao>(eps.map((ep) => [ep.id, situacao(ep, em, e, c.janela_min)]));
  const parados = eps.filter((ep) => paradoSemMarcar(sit.get(ep.id)!));
  const comerciais = eps.filter((ep) => ep.comercial);
  const contar = (f: (ep: Episodio) => boolean) => eps.filter(f).length;
  const mapa = new Map<string, number>();
  for (const ep of eps) {
    const p = partes(ep.inicio);
    mapa.set(`${p.semana}-${p.hora}`, (mapa.get(`${p.semana}-${p.hora}`) ?? 0) + 1);
  }
  const pedidos = servicos.map((s) => ({ nome: s.nome, n: comerciais.filter((ep) => ep.servico_id === s.id).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const perguntou = (p: string) => contar((ep) => ep.comercial && ep.analise?.pergunta === p);
  return {
    conversas: eps.length,
    comerciais: comerciais.length,
    fechada: contar((ep) => !estaAberta(ep.inicio, e)),
    resposta: primeirasRespostas(eps, e),
    parados,
    quentes: parados.filter((ep) => ep.analise?.chance === "alta").length,
    motivos: motivosDaParada(parados, sit, e),
    agendaram: contar((ep) => ep.agendou),
    naClinica: parados.filter((ep) => ep.ultima_de === "clinica").length,
    valor: valorParado(eps, servicos, em, e, c.janela_min),
    mapa,
    pedidos,
    perguntas: ([["preco", "Quanto custa"], ["onde", "Onde fica"], ["convenio", "Se aceita convênio"], ["horario", "Se tem horário"], ["pagamento", "Como paga"]] as const)
      .map(([k, nome]) => ({ chave: k, nome, n: perguntou(k) }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n),
    textoErrado: contar((ep) => !!ep.analise?.textoErrado),
    semResposta: parados.filter((ep) => sit.get(ep.id) === "semResposta").length,
  };
}
export type Resumo = ReturnType<typeof resumir>;

/** Quem retomar primeiro, entre quem parou nos 14 dias antes de `em`, em ordem de potencial: nome, telefone, chance e quanto pode render. `mensagem` fica vazia até alguém pedir. */
export async function quemRetomar(parados: Episodio[], servicos: Servico[], em: Date) {
  const recentes = parados
    .filter((ep) => ep.ultima_em.getTime() > em.getTime() - 14 * DIA && ep.analise?.mensagem)
    .map((ep) => ({ ...ep, chance: ep.analise!.chance, valor: valorDoPaciente(ep.servico_id, servicos) }))
    .sort(porPotencial);
  const contatos = await sql<{ id: string; nome: string; telefone: string | null; chave: string }[]>`select id, nome, telefone, chave from conversas where id = any(${recentes.map((r) => r.conversa_id)}::uuid[])`;
  const de = new Map(contatos.map((c) => [c.id, c]));
  // O retrato do diagnóstico não muda; a mensagem é escrita depois, no episódio.
  const escritas = await sql<{ id: string; pronta: string }[]>`select id, analise->>'pronta' as pronta from episodios where id = any(${recentes.map((r) => r.id)}::uuid[]) and analise ? 'pronta'`;
  const pronta = new Map(escritas.map((x) => [x.id, x.pronta]));
  return recentes.flatMap((ep) => {
    const c = de.get(ep.conversa_id);
    return c ? [{ id: ep.id, nome: nomeDe(c), final: finalDe(c), telefone: c.telefone, chance: ep.chance, valor: ep.valor, pedido: ep.analise!.pedido, parou: ep.analise!.ondeParou, mensagem: pronta.get(ep.id) ?? "" }] : [];
  });
}
export type Retomar = Awaited<ReturnType<typeof quemRetomar>>[number];

/** Quatro últimos dígitos do telefone. Conversa fictícia só tem um final inventado; contato de arquivo sem telefone fica vazio. */
export const finalDe = (c: { telefone: string | null; chave: string }) => (c.telefone ?? c.chave).match(/\d{4}$/)?.[0] ?? "";
/** Contato sem nome salvo aparece no arquivo só com o número. */
export const nomeDe = (c: { nome: string; telefone: string | null; chave: string }) => (/\p{L}/u.test(c.nome) ? c.nome : `Final ${finalDe(c)}`);

/** Prévia enquanto o histórico chega, com o que já foi lido até agora. `valor` vem nulo enquanto nada foi lido. */
export async function previa(c: Clinica, servicos: Servico[], agora: Date) {
  const eps = await sql<Episodio[]>`${EPISODIOS} where e.clinica_id = ${c.id}`;
  const lidos = eps.filter((ep) => ep.analise);
  const e = expediente(c);
  const valor = valorParado(lidos, servicos, agora, e, c.janela_min);
  return {
    valor: valor.linhas.length ? valor.total : null,
    parados: lidos.length ? lidos.filter((ep) => paradoSemMarcar(situacao(ep, agora, e, c.janela_min))).length : null,
    foraMin: primeirasRespostas(eps, e).fora,
  };
}
export type Previa = Awaited<ReturnType<typeof previa>>;

export type ItemDaLista = {
  episodio_id: string;
  id: string;
  chance: Chance;
  servico_id: string | null;
  entrou_em: Date;
  valor: number;
  mensagem: string;
  estado: "aberto" | "mandado" | "fora";
  visto_em: Date | null;
  numero_id: string;
  nome: string;
  telefone: string | null;
  chave: string;
  ultima_em: Date;
  ultima_de: "contato" | "clinica";
  ultima: string;
  pedido: string;
  motivo: string;
  nota: "boa" | "ruim" | null;
};

/** Itens abertos e os resolvidos hoje, em ordem de potencial. `usuarioId` traz a nota que a pessoa deu a cada mensagem. */
export async function listaDeHoje(clinicaId: string, usuarioId: string, agora: Date) {
  const itens = await sql<ItemDaLista[]>`
    select i.id, i.episodio_id, i.chance, i.valor, i.mensagem, i.estado, i.visto_em, i.entrou_em, e.servico_id, c.numero_id, c.nome, c.telefone, c.chave, e.ultima_em, e.ultima_de, r.nota,
      coalesce(e.analise->>'pedido', '') as pedido, coalesce(e.analise->>'motivo', '') as motivo,
      (select m.texto from mensagens m where m.conversa_id = c.id and m.em <= e.ultima_em and not m.automatica and m.de = e.ultima_de order by m.ordem desc limit 1) as ultima
    from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id left join retornos r on r.item_id = i.id and r.usuario_id = ${usuarioId}
    where i.clinica_id = ${clinicaId} and (i.estado = 'aberto' or i.feito_em >= ${inicioDoDia(agora)})`;
  return [...itens].sort(porPotencial);
}

/** Até quando retomar quem entrou na lista em `entrou_em`, e como dizer isso hoje. */
export function prazoDo(entrouEm: Date, c: Clinica, agora: Date) {
  const dia = prazoDeRetorno(entrouEm, c.prazo_dias, expediente(c));
  const dias = Math.round((dia.getTime() - inicioDoDia(agora).getTime()) / DIA);
  const texto = dias === 0 ? "vence hoje" : dias === 1 ? "vence amanhã" : dias > 1 ? `vence ${semanaDe(dia)}` : dias === -1 ? "venceu ontem" : `venceu há ${-dias} dias`;
  return { dia, texto, vencido: dias < 0, hoje: dias === 0 };
}

/** A lista aberta em números: quantos, quantos quentes, a receita a recuperar e o que vence ou já venceu. */
export async function contarLista(c: Clinica, servicos: Servico[], agora: Date) {
  const itens = await sql<{ chance: Chance; servico_id: string | null; entrou_em: Date }[]>`
    select i.chance, e.servico_id, i.entrou_em from itens i join episodios e on e.id = i.episodio_id where i.clinica_id = ${c.id} and i.estado = 'aberto'`;
  const prazos = itens.map((i) => ({ ...i, prazo: prazoDo(i.entrou_em, c, agora) }));
  const vencidos = prazos.filter((i) => i.prazo.vencido);
  const receita = (l: { servico_id: string | null }[]) => receitaARecuperar(l, (i) => i.servico_id, servicos).total;
  return {
    n: itens.length,
    quentes: itens.filter((i) => i.chance === "alta").length,
    receita: receita(itens),
    vencemHoje: prazos.filter((i) => i.prazo.hoje).length,
    vencidos: { n: vencidos.length, quentes: vencidos.filter((i) => i.chance === "alta").length, receita: receita(vencidos), receitaQuentes: receita(vencidos.filter((i) => i.chance === "alta")) },
  };
}
export type ContaDaLista = Awaited<ReturnType<typeof contarLista>>;

export async function quantosNaLista(clinicaId: string) {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from itens where clinica_id = ${clinicaId} and estado = 'aberto'`;
  return n;
}

/** O lembrete que a pessoa vê quando ninguém pede análise há dias e chegaram conversas novas. `null` quando não é hora. */
export async function lembreteDe(c: Clinica, papel: "gestao" | "recepcao", agora: Date) {
  const l = c.lembrete;
  if (!l.ligado || !c.analisada_em || c.analise_pedida_em || (l.para !== "todos" && l.para !== papel)) return null;
  const dias = diasUteisDepois(c.analisada_em, agora, expediente(c));
  if (dias < l.dias) return null;
  const [{ novas }] = await sql<{ novas: number }[]>`select count(*)::int as novas from episodios where clinica_id = ${c.id} and inicio > ${c.analisada_em}`;
  return novas >= l.conversas ? { dias, novas, desde: c.analisada_em } : null;
}

export type Retomado = { episodio_id: string; feito_em: Date; entrou_em: Date; chance: Chance; desfecho: "agendou" | "nao" | null; razao: string | null; servico_id: string | null; valor: number; anuncio: boolean; numero_id: string } & Lido;

/** Quem foi retomado no período. Uma conversa retomada duas vezes conta uma, pela última. */
const retomadosEntre = (clinicaId: string, de: Date, ate: Date) => sql<Retomado[]>`
  select distinct on (e.id) e.id as episodio_id, i.feito_em, i.entrou_em, i.chance, i.desfecho, i.razao, i.valor, e.servico_id, e.inicio, e.ultima_de, e.analise, c.anuncio, c.numero_id
  from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id
  where i.clinica_id = ${clinicaId} and i.estado = 'mandado' and i.feito_em >= ${de} and i.feito_em < ${ate} order by e.id, i.feito_em desc`;

const episodiosEntre = (clinicaId: string, de: Date, ate: Date) => sql<Episodio[]>`
  ${EPISODIOS} where e.clinica_id = ${clinicaId} and e.inicio >= ${de} and e.inicio < ${ate} and e.analise is not null`;

const contarDesfechos = (r: Retomado[]) => {
  const [agendou, nao] = [r.filter((x) => x.desfecho === "agendou").length, r.filter((x) => x.desfecho === "nao").length];
  return { total: r.length, agendou, nao, conversando: r.length - agendou - nao };
};

const somarValor = (r: Retomado[]) => r.reduce((s, x) => s + x.valor, 0);
const naAgenda = (r: Retomado[]) => somarValor(r.filter((x) => x.desfecho === "agendou"));

export async function numerosDoInicio(c: Clinica, servicos: Servico[], agora: Date) {
  const semana = new Date(agora.getTime() - 7 * DIA);
  const mes = inicioDoMes(agora);
  const e = expediente(c);
  const [daSemana, doMes, passado, retomados, ultimos] = await Promise.all([
    episodiosEntre(c.id, semana, agora),
    episodiosEntre(c.id, mes, agora),
    episodiosEntre(c.id, inicioDoMes(agora, -1), mes),
    retomadosEntre(c.id, mes, agora),
    retomadosEntre(c.id, semana, agora),
  ]);
  const dias = Array.from({ length: partes(agora).dia }, (_, i) => {
    const dia = inicioDoDia(agora, i + 1 - partes(agora).dia);
    return { dia: i + 1, aberto: !!expedienteDoDia(dia, e), ...contarDesfechos(retomados.filter((r) => chaveDia(r.feito_em) === chaveDia(dia))) };
  });
  return {
    semana: { resposta: primeirasRespostas(daSemana, e), novas: daSemana.length, agendaram: daSemana.filter((x) => x.agendou).length, retomados: ultimos.length, valor: somarValor(ultimos) },
    mes: { resposta: primeirasRespostas(doMes, e).dentro, antes: primeirasRespostas(passado, e).dentro, valor: valorParado(doMes, servicos, agora, e, c.janela_min), voltou: naAgenda(retomados), desfechos: contarDesfechos(retomados), dias },
  };
}

/** Meses fechados com acompanhamento, do mais novo para o mais antigo. O relatório sai no dia 1º do mês seguinte. */
export const mesesComRelatorio = (c: Clinica, agora: Date) => (c.assinada_em ? mesesEntre(c.assinada_em, inicioDoMes(agora, -1)) : []);

/** Os meses de `ate` para trás até o de `desde`, no máximo doze. */
function mesesEntre(desde: Date, ate: Date) {
  const meses: Date[] = [];
  for (let m = inicioDoMes(ate); m >= inicioDoMes(desde) && meses.length < 12; m = inicioDoMes(m, -1)) meses.push(m);
  return meses;
}

/** O mês em números, até `agora` quando ele ainda não fechou. */
export async function relatorioDoMes(c: Clinica, servicos: Servico[], mes: Date, agora: Date, filtro = SEM_FILTRO) {
  const virada = inicioDoMes(mes, 1);
  const fim = agora < virada ? agora : virada;
  const e = expediente(c);
  const [todos, todosAntes, todosRetomados, retomadosAntes] = await Promise.all([episodiosEntre(c.id, mes, fim), episodiosEntre(c.id, inicioDoMes(mes, -1), mes), retomadosEntre(c.id, mes, fim), retomadosEntre(c.id, inicioDoMes(mes, -1), mes)]);
  const [eps, antes, retomados] = [filtrar(todos, filtro), filtrar(todosAntes, filtro), filtrar(todosRetomados, filtro)];
  const emDez = (lista: Episodio[]) => (lista.length ? Math.round((lista.filter((x) => x.agendou).length / lista.length) * 10) : null);
  const valor = valorParado(eps, servicos, fim, e, c.janela_min);

  const semanas: { rotulo: string; de: number; ate: number }[] = [];
  const ultimoDia = partes(new Date(virada.getTime() - DIA)).dia;
  for (let d = 1; d <= ultimoDia; d++) {
    const s = partes(inicioDoDia(mes, d - 1)).semana;
    if (s === 0 && !e.horario[0].ligado) continue;
    const atual = semanas[semanas.length - 1];
    if (!atual || s === 1) semanas.push({ rotulo: "", de: d, ate: d });
    else atual.ate = d;
  }
  const [quentesAntes, quentesAgora] = await Promise.all([quentesNoPrazo(c.id, inicioDoMes(mes, -1), mes, e), quentesNoPrazo(c.id, mes, fim, e)]);

  return {
    mes,
    conversas: eps.length,
    agendaram: eps.filter((x) => x.agendou).length,
    emDez: emDez(eps),
    emDezAntes: emDez(antes),
    valor,
    parados: valor.linhas.reduce((s, l) => s + l.parados, 0),
    resposta: primeirasRespostas(eps, e),
    respostaAntes: primeirasRespostas(antes, e).dentro,
    desfechos: contarDesfechos(retomados),
    voltou: naAgenda(retomados),
    semanas: semanas.map((s) => ({ rotulo: s.de === s.ate ? String(s.de) : `${s.de} a ${s.ate}`, ...contarDesfechos(retomados.filter((r) => partes(r.feito_em).dia >= s.de && partes(r.feito_em).dia <= s.ate)) })),
    resumo: resumir(eps, c, servicos, fim),
    causas: contarPor(retomados.filter((r) => r.desfecho === "nao"), (r) => causaDaClinica(r, e)),
    funil: [
      ["Conversas novas", eps.length],
      ["Comerciais", eps.filter((x) => x.comercial).length],
      ["Pediram preço ou horário", eps.filter((x) => x.comercial && (x.analise?.pergunta === "preco" || x.analise?.pergunta === "horario")).length],
      ["Viraram agendamento", eps.filter((x) => x.agendou).length],
    ] as [string, number][],
    origem: porOrigem(filtrar(todos, { ...filtro, anuncio: false }), e),
    espera: esperaPorHora(eps),
    medidas: { quentesAntes, quentesAgora, textoAntes: textoCerto(antes), textoAgora: textoCerto(eps), precoAntes: retomadosNoPreco(antes, retomadosAntes), precoAgora: retomadosNoPreco(eps, todosRetomados) },
  };
}
export type Relatorio = Awaited<ReturnType<typeof relatorioDoMes>>;

const contarPor = <T,>(l: T[], chave: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of l) m.set(chave(x), (m.get(chave(x)) ?? 0) + 1);
  return [...m].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n);
};

/** Quem veio de anúncio e quem chamou direto: conversas comerciais, quantas viraram agendamento e a primeira resposta no horário. */
function porOrigem(eps: Episodio[], e: Expediente) {
  const lado = (anuncio: boolean) => {
    const l = eps.filter((x) => x.comercial && x.anuncio === anuncio);
    const agendaram = l.filter((x) => x.agendou).length;
    return { conversas: l.length, agendaram, taxa: l.length ? agendaram / l.length : null, resposta: primeirasRespostas(l, e).dentro };
  };
  return { anuncio: lado(true), direto: lado(false) };
}

const FAIXAS = [["8h às 12h", 8, 12], ["12h às 14h", 12, 14], ["14h às 17h", 14, 17], ["17h às 22h", 17, 22], ["22h às 8h", 22, 32]] as const;
/** Mediana da primeira resposta, em minutos corridos, por dia da semana (segunda primeiro) e faixa do dia em que a conversa chegou. */
function esperaPorHora(eps: Episodio[]) {
  const celulas = FAIXAS.map(([nome, de, ate]) => ({
    nome,
    dias: [1, 2, 3, 4, 5, 6, 0].map((semana) => {
      const minutos = eps.flatMap((ep) => {
        const p = partes(ep.inicio);
        const h = p.hora < 8 ? p.hora + 24 : p.hora;
        return ep.primeira_resposta_em && p.semana === semana && h >= de && h < ate ? [(ep.primeira_resposta_em.getTime() - ep.inicio.getTime()) / 60_000] : [];
      });
      return mediana(minutos);
    }),
  }));
  return celulas;
}

/** Parte das respostas comerciais que veio com o texto do serviço certo. */
const textoCerto = (eps: Episodio[]) => {
  const l = eps.filter((x) => x.comercial);
  return l.length ? 1 - l.filter((x) => x.analise?.textoErrado).length / l.length : null;
};

/** Parte de quem parou depois de receber o preço que a recepção retomou. */
function retomadosNoPreco(eps: Episodio[], retomados: Retomado[]) {
  const parados = eps.filter((x) => x.comercial && !x.agendou && parouNoPreco(x));
  if (!parados.length) return null;
  const feitos = new Set(retomados.map((r) => r.episodio_id));
  return parados.filter((x) => feitos.has(x.id)).length / parados.length;
}

/** Parte dos quentes que entraram na lista no período e foram retomados até o dia útil seguinte. */
async function quentesNoPrazo(clinicaId: string, de: Date, ate: Date, e: Expediente) {
  const l = await sql<{ entrou_em: Date; feito_em: Date | null; estado: string }[]>`
    select entrou_em, feito_em, estado from itens where clinica_id = ${clinicaId} and chance = 'alta' and entrou_em >= ${de} and entrou_em < ${ate}`;
  return l.length ? l.filter((i) => i.estado === "mandado" && i.feito_em && diasUteisDepois(i.entrou_em, i.feito_em, e) <= 1).length / l.length : null;
}

export type Acao = { titulo: string; texto: string; numero: string };

/** Onde a clínica perde, do que mais pesa para o que menos pesa, com uma ação para cada. */
export function acoes(r: Resumo, janelaMin: number): Acao[] {
  const onde = r.perguntas.find((p) => p.chave === "onde")?.n ?? 0;
  const precoN = r.perguntas.find((p) => p.chave === "preco")?.n ?? 0;
  const todas: (Acao & { n: number })[] = [
    { n: r.fechada, numero: `${r.fechada} de ${r.conversas}`, titulo: "Chegam com a clínica fechada", texto: "Mensagem de ausência que já pergunta o procedimento e o melhor turno." },
    { n: r.naClinica, numero: String(r.naClinica), titulo: "Param na última mensagem da clínica", texto: "Retomar em até 24 h, começando pelos quentes." },
    { n: r.semResposta, numero: String(r.semResposta), titulo: "Escreveram e ficaram sem resposta", texto: `Responder em até ${janelaMin} min e pedir uma análise no começo de cada turno.` },
    { n: r.textoErrado * 3, numero: String(r.textoErrado), titulo: "Receberam o texto de outro procedimento", texto: "Separar as respostas rápidas por procedimento." },
    { n: onde, numero: String(onde), titulo: "Perguntam onde fica antes de marcar", texto: "Pôr bairro e referência no anúncio e na primeira resposta." },
    { n: precoN * 0.9, numero: String(precoN), titulo: "Perguntam o preço primeiro", texto: "Falar do parcelamento junto com o preço e já oferecer um horário." },
  ];
  return todas.filter((a) => a.n > 0).sort((a, b) => b.n - a.n).slice(0, 4);
}

/** Parte das mensagens dos últimos 7 dias que já foi lida, por número. */
export async function coberturaDosNumeros(clinicaId: string) {
  const linhas = await sql<{ id: string; conversas: number; mensagens: number; lidas: number }[]>`
    select n.id, count(e.id)::int as conversas, coalesce(sum(e.mensagens), 0)::int as mensagens, coalesce(sum(least(e.analisadas, e.mensagens)), 0)::int as lidas
    from numeros n left join conversas c on c.numero_id = n.id left join episodios e on e.conversa_id = c.id and e.inicio > now() - interval '7 days'
    where n.clinica_id = ${clinicaId} group by n.id`;
  return new Map(linhas.map((l) => [l.id, { conversas: l.conversas, parte: l.mensagens ? l.lidas / l.mensagens : null }]));
}

export const porcento = (v: number) => `${(Math.floor(v * 1000) / 10).toLocaleString("pt-BR")}%`;

export type AcaoMedida = { chave: string; titulo: string; texto: string; casos: number; medida: string; antes: number | null; agora: number | null; meta: number };

/** As três ações do plano do mês, cada uma com o motivo que ataca e a medida tirada das conversas, das que atacam mais casos para as que atacam menos. */
export function planoMedido(r: Relatorio): AcaoMedida[] {
  const casos = (nome: string) => r.causas.find((x) => x.nome === nome)?.n ?? 0;
  const m = r.medidas;
  return [
    { chave: "retomar", titulo: "Retomar em até 1 dia útil, com dois horários", texto: "Quem parou numa pergunta da clínica volta mais fácil quando só precisa escolher.", casos: casos("Parou numa pergunta da clínica"), medida: "Quentes retomados em até 1 dia útil", antes: m.quentesAntes, agora: m.quentesAgora, meta: 0.9 },
    { chave: "preco", titulo: "Enviar o preço com convite para a avaliação", texto: "O preço vai junto com o que está incluso e dois horários para escolher.", casos: casos("Recebeu o preço e ninguém retornou"), medida: "Quem parou no preço e foi retomado", antes: m.precoAntes, agora: m.precoAgora, meta: 0.8 },
    { chave: "texto", titulo: "Separar as respostas prontas por procedimento", texto: "Quem pergunta de um serviço recebe o texto daquele serviço.", casos: casos("Recebeu o texto do serviço errado"), medida: "Respostas com o serviço certo", antes: m.textoAntes, agora: m.textoAgora, meta: 0.98 },
  ].sort((a, b) => b.casos - a.casos);
}

const FALA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** "de segunda a sexta, das 8h às 17h, e sábado, das 8h às 12h" */
function horarioFalado(c: Clinica) {
  const h = (x: string) => `${Number(x.slice(0, 2))}h${x.slice(3) === "00" ? "" : x.slice(3)}`;
  const grupos: { dias: number[]; faixa: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const f = c.horario[d];
    if (!f.ligado) continue;
    const faixa = `das ${h(f.abre)} às ${h(f.fecha)}`;
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.faixa === faixa && ultimo.dias[ultimo.dias.length - 1] === (d === 0 ? 6 : d - 1)) ultimo.dias.push(d);
    else grupos.push({ dias: [d], faixa });
  }
  const dias = (l: number[]) => (l.length > 2 ? `de ${FALA[l[0]]} a ${FALA[l[l.length - 1]]}` : l.map((d) => FALA[d]).join(" e "));
  return new Intl.ListFormat("pt-BR").format(grupos.map((g) => `${dias(g.dias)}, ${g.faixa}`));
}

/** Textos prontos para as perguntas que mais aparecem, só com o que a clínica cadastrou. */
export function roteiros(c: Clinica, servicos: Servico[]) {
  const consulta = servicos.find((s) => !ehCirurgia(s.nome) && s.preco);
  const cirurgias = servicos.filter((s) => ehCirurgia(s.nome) && s.preco);
  const nomeCurto = (n: string) => n.replace(/^cirurgia (de |do |da )?/i, "");
  const precos = [
    consulta && `A ${consulta.nome.toLowerCase()} é ${preco(consulta.preco)}.`,
    cirurgias.length > 0 && `Se o médico indicar a cirurgia, ${new Intl.ListFormat("pt-BR").format(cirurgias.map((s, i) => `a de ${nomeCurto(s.nome).toLowerCase()}${i ? "" : " fica"} em ${preco(s.preco)}`))}.`,
  ].filter(Boolean);
  const onde = c.endereco || c.cidade;
  return [
    precos.length > 0 && ["Preço", `${precos.join(" ")} Qual dia e turno ficam melhores para a sua avaliação?`],
    ["Agenda", `Atendemos ${horarioFalado(c)}. Qual dia e turno ficam melhores para você? Assim que me disser, eu reservo o horário.`],
    onde && ["Onde fica", `Ficamos em ${onde}. Quer que eu já reserve um horário?`],
  ].filter((x): x is [string, string] => !!x);
}

/** Quanto vale cada conversão de 0 a 1, em porcentagem inteira. */
const pct = (v: number | null) => (v === null ? "-" : `${Math.round(v * 100)}%`);

/** O que puxar na próxima reunião com cada clínica, de quem precisa de mais atenção. No máximo três. */
export function assuntosDaAgencia(linhas: { c: Clinica; r: Relatorio; alerta: { anuncio: boolean; resposta: boolean; analise: boolean } }[], agora: Date) {
  type Assunto = { titulo: string; texto: string };
  const assuntos: Assunto[] = [];
  const leves: Assunto[] = [];
  for (const { c, r, alerta } of linhas) {
    const o = r.origem;
    if (alerta.anuncio)
      assuntos.push({
        titulo: `${c.nome}: a recepção trava antes da campanha`,
        texto: [`Só ${pct(o.anuncio.taxa)} de quem vem de anúncio agenda, contra ${pct(o.direto.taxa)} no contato direto.`, alerta.resposta && `A resposta leva ${duracao(r.resposta.dentro)}.`, alerta.analise && c.analisada_em && `Ninguém pede análise há ${Math.round((agora.getTime() - c.analisada_em.getTime()) / DIA)} dias.`].filter(Boolean).join(" "),
      });
    else if (alerta.resposta) leves.push({ titulo: `${c.nome}: responder mais rápido no horário`, texto: `${duracao(r.resposta.dentro)} até a primeira resposta, com a clínica aberta.` });
  }
  const maior = linhas.find((l) => l.r.valor.linhas.length);
  const linha = maior?.r.valor.linhas[0];
  if (maior && linha)
    assuntos.push({ titulo: `${maior.c.nome}: o maior valor está em ${linha.servico.nome.toLowerCase()}`, texto: `${linha.parados.toLocaleString("pt-BR")} pacientes pediram e não agendaram, entre ${faixa(linha.valor).replace(" a ", " e ")}. Vale abrir mais horários de avaliação.` });
  return [...assuntos, ...leves].slice(0, 3);
}
export const porcentagem = pct;

/** Quem da equipe pode cuidar de cada ação, e quem já cuida. */
export async function responsaveisDo(clinicaId: string) {
  const [equipe, escolhidos] = await Promise.all([
    sql<{ id: string; nome: string }[]>`select u.id, u.nome from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${clinicaId} order by u.nome`,
    sql<{ acao: string; usuario_id: string }[]>`select acao, usuario_id from responsaveis where clinica_id = ${clinicaId}`,
  ]);
  return { equipe: equipe.map((x) => ({ id: x.id, nome: x.nome.split(" ")[0] })), escolhidos: Object.fromEntries(escolhidos.map((x) => [x.acao, x.usuario_id])) as Record<string, string> };
}

/** Texto do mês para e-mail: só números, sem nome nem telefone de paciente. */
export function mesEmTexto(r: Relatorio) {
  return [
    `${r.conversas.toLocaleString("pt-BR")} conversas novas, ${r.agendaram.toLocaleString("pt-BR")} viraram agendamento.`,
    `${r.parados.toLocaleString("pt-BR")} pacientes pararam e ainda não marcaram${r.parados ? `. Receita a recuperar: ${faixa(r.valor.total)}` : ""}.`,
    `${r.desfechos.total.toLocaleString("pt-BR")} conversas retomadas, ${r.desfechos.agendou.toLocaleString("pt-BR")} marcaram${r.voltou ? ` (${valorCurto(r.voltou)} na agenda)` : ""}.`,
    `Primeira resposta no horário: ${duracao(r.resposta.dentro)}. Fora do horário: ${duracao(r.resposta.fora)}.`,
  ].join("\n");
}

/** O mês atual e os anteriores em que alguma clínica da agência já tinha conversa analisada. */
export async function mesesDaAgencia(agenciaId: string, agora: Date) {
  const [{ desde }] = await sql<{ desde: Date | null }[]>`
    select min(e.inicio) as desde from episodios e join clinicas c on c.id = e.clinica_id where c.agencia_id = ${agenciaId} and c.agencia_ativa and c.passo = 5 and e.analise is not null`;
  return mesesEntre(desde ?? agora, agora);
}

/** Números de cada clínica da agência no mês, de quem tem mais a recuperar para quem tem menos. Nada de conversa, nome ou telefone. */
export async function clinicasDaAgencia(agenciaId: string, mes: Date, agora: Date) {
  const clinicas = await sql<Clinica[]>`select * from clinicas where agencia_id = ${agenciaId} and agencia_ativa and passo = 5 order by nome`;
  const linhas = await Promise.all(clinicas.map(async (c) => ({ c, r: await relatorioDoMes(c, await sql<Servico[]>`select id, nome, preco, taxa, cirurgia from servicos where clinica_id = ${c.id} order by ordem`, mes, agora) })));
  return linhas.sort((a, b) => b.r.valor.total[1] - a.r.valor.total[1]);
}
