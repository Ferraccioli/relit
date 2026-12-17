import "server-only";
import { sql } from "./banco.ts";
import { type Chance, type Episodio, type Servico, type Situacao, estaAberta, expedienteDoDia, paradoSemMarcar, porChance, primeirasRespostas, situacao, valorDoPaciente, valorParado } from "./motor.ts";
import { faixa, valorCurto } from "./dinheiro.ts";
import { EPISODIOS, expediente } from "./sincronia.ts";
import { DIA, chaveDia, duracao, inicioDoDia, inicioDoMes, partes } from "./tempo.ts";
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

/** Por que quem quase marcou parou, lido nas conversas. A mesma pessoa pode entrar em mais de um motivo. */
function motivosDaParada(parados: Episodio[], sit: Map<string, Situacao>) {
  const n = (f: (ep: Episodio) => boolean) => parados.filter(f).length;
  return [
    { nome: "Parou numa pergunta da clínica", n: n((ep) => ep.ultima_de === "clinica") },
    { nome: "Perguntou onde fica e não marcou", n: n((ep) => ep.analise?.pergunta === "onde") },
    { nome: "Recebeu o texto do serviço errado", n: n((ep) => !!ep.analise?.textoErrado) },
    { nome: "Ficou sem resposta", n: n((ep) => sit.get(ep.id) === "semResposta") },
    { nome: "Parou depois do preço", n: n((ep) => ep.analise?.causa === "preco") },
    { nome: "Queria usar convênio", n: n((ep) => ep.analise?.causa === "convenio") },
  ].filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 4);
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
    maisChance: parados.filter((ep) => ep.analise?.chance === "alta").length,
    motivos: motivosDaParada(parados, sit),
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

/** Quem retomar primeiro, entre quem parou nos 14 dias antes de `em`: nome, telefone, chance e quanto pode render. */
export async function quemRetomar(parados: Episodio[], servicos: Servico[], em: Date) {
  const recentes = parados
    .filter((ep) => ep.ultima_em.getTime() > em.getTime() - 14 * DIA && ep.analise?.mensagem)
    .map((ep) => ({ ...ep, chance: ep.analise!.chance, valor: valorDoPaciente(ep.servico_id, servicos) }))
    .sort(porChance);
  const contatos = await sql<{ id: string; nome: string; telefone: string | null; chave: string }[]>`select id, nome, telefone, chave from conversas where id = any(${recentes.map((r) => r.conversa_id)}::uuid[])`;
  const de = new Map(contatos.map((c) => [c.id, c]));
  return recentes.flatMap((ep) => {
    const c = de.get(ep.conversa_id);
    return c ? [{ id: ep.id, nome: nomeDe(c), final: finalDe(c), telefone: c.telefone, chance: ep.chance, valor: ep.valor, pedido: ep.analise!.pedido, parou: ep.analise!.ondeParou, mensagem: ep.analise!.mensagem }] : [];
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
  id: string;
  chance: Chance;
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

/** Itens abertos e os resolvidos hoje, na ordem de retomada. `usuarioId` traz a nota que a pessoa deu a cada mensagem. */
export async function listaDeHoje(clinicaId: string, usuarioId: string, agora: Date) {
  const itens = await sql<ItemDaLista[]>`
    select i.id, i.chance, i.valor, i.mensagem, i.estado, i.visto_em, c.numero_id, c.nome, c.telefone, c.chave, e.ultima_em, e.ultima_de, r.nota,
      coalesce(e.analise->>'pedido', '') as pedido, coalesce(e.analise->>'motivo', '') as motivo,
      (select m.texto from mensagens m where m.conversa_id = c.id and m.em <= e.ultima_em order by m.ordem desc limit 1) as ultima
    from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id left join retornos r on r.item_id = i.id and r.usuario_id = ${usuarioId}
    where i.clinica_id = ${clinicaId} and (i.estado = 'aberto' or i.feito_em >= ${inicioDoDia(agora)})`;
  return [...itens].sort(porChance);
}

export async function contarLista(clinicaId: string) {
  const [x] = await sql<{ n: number; alta: number; valor: number; desde: Date | null }[]>`
    select count(*)::int as n, count(*) filter (where chance = 'alta')::int as alta, coalesce(sum(valor) filter (where chance = 'alta'), 0)::int as valor, min(entrou_em) filter (where chance = 'alta') as desde
    from itens where clinica_id = ${clinicaId} and estado = 'aberto'`;
  return x;
}

export type Retomado = { feito_em: Date; desfecho: "agendou" | "nao" | null; razao: string | null; servico_id: string | null; valor: number; anuncio: boolean; numero_id: string };

/** Quem foi retomado no período. Uma conversa retomada duas vezes conta uma, pela última. */
const retomadosEntre = (clinicaId: string, de: Date, ate: Date) => sql<Retomado[]>`
  select distinct on (e.id) i.feito_em, i.desfecho, i.razao, i.valor, e.servico_id, c.anuncio, c.numero_id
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
export function mesesComRelatorio(c: Clinica, agora: Date) {
  const meses: Date[] = [];
  if (!c.assinada_em) return meses;
  for (let m = inicioDoMes(agora, -1); m >= inicioDoMes(c.assinada_em) && meses.length < 12; m = inicioDoMes(m, -1)) meses.push(m);
  return meses;
}

/** O mês em números, até `agora` quando ele ainda não fechou. */
export async function relatorioDoMes(c: Clinica, servicos: Servico[], mes: Date, agora: Date, filtro = SEM_FILTRO) {
  const virada = inicioDoMes(mes, 1);
  const fim = agora < virada ? agora : virada;
  const e = expediente(c);
  const [todos, todosAntes, todosRetomados] = await Promise.all([episodiosEntre(c.id, mes, fim), episodiosEntre(c.id, inicioDoMes(mes, -1), mes), retomadosEntre(c.id, mes, fim)]);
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
  const rendeu = servicos.map((s) => ({ nome: s.nome, valor: naAgenda(retomados.filter((r) => r.servico_id === s.id)) })).sort((a, b) => b.valor - a.valor)[0];
  const razoes = new Map<string, number>();
  for (const r of retomados) if (r.desfecho === "nao") razoes.set(r.razao ?? "Outro motivo", (razoes.get(r.razao ?? "Outro motivo") ?? 0) + 1);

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
    razoes: [...razoes].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
    maisRendeu: rendeu?.valor ? rendeu.nome : null,
    resumo: resumir(eps, c, servicos, fim),
  };
}
export type Relatorio = Awaited<ReturnType<typeof relatorioDoMes>>;

export type Acao = { titulo: string; texto: string; numero: string };

/** Onde a clínica perde, do que mais pesa para o que menos pesa, com uma ação para cada. */
export function acoes(r: Resumo, janelaMin: number): Acao[] {
  const onde = r.perguntas.find((p) => p.chave === "onde")?.n ?? 0;
  const precoN = r.perguntas.find((p) => p.chave === "preco")?.n ?? 0;
  const todas: (Acao & { n: number })[] = [
    { n: r.fechada, numero: `${r.fechada} de ${r.conversas}`, titulo: "Chegam com a clínica fechada", texto: "Mensagem de ausência que já pergunta o procedimento e o melhor turno." },
    { n: r.naClinica, numero: String(r.naClinica), titulo: "Param na última mensagem da clínica", texto: "Retomar em até 24 h, começando por quem tem mais chance de marcar." },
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

const POR_RAZAO: Record<string, [string, string]> = {
  "Achou caro": ["Falar do parcelamento com o preço", "Achar caro foi o motivo que mais apareceu nas conversas."],
  "Parou de responder": ["Retomar no mesmo dia", "Parar de responder foi o motivo que mais apareceu nas conversas."],
  "Marcou em outro lugar": ["Responder antes da concorrência", "Marcar em outro lugar foi o motivo que mais apareceu nas conversas."],
  "Horário não serviu": ["Abrir mais opções de horário", "O horário foi o motivo que mais apareceu nas conversas."],
};

/** Três ações em ordem de impacto: o motivo que mais apareceu, o serviço que mais rendeu e onde a clínica mais perde. */
export function proximosPassos(r: Relatorio, janelaMin: number): Omit<Acao, "numero">[] {
  const passos: Omit<Acao, "numero">[] = [];
  const razao = r.razoes.find((x) => POR_RAZAO[x.nome]);
  if (razao) passos.push({ titulo: POR_RAZAO[razao.nome][0], texto: POR_RAZAO[razao.nome][1] });
  if (r.maisRendeu) passos.push({ titulo: `Priorizar ${r.maisRendeu.toLowerCase()} na retomada`, texto: "Foi o serviço que mais rendeu depois da mensagem da recepção." });
  return [...passos, ...acoes(r.resumo, janelaMin)].slice(0, 3);
}

/** Texto do mês para e-mail: só números, sem nome nem telefone de paciente. */
export function mesEmTexto(r: Relatorio) {
  return [
    `${r.conversas.toLocaleString("pt-BR")} conversas novas, ${r.agendaram.toLocaleString("pt-BR")} viraram agendamento.`,
    `${r.parados.toLocaleString("pt-BR")} pacientes pararam e ainda não marcaram${r.parados ? `: podem voltar ${faixa(r.valor.total)}` : ""}.`,
    `${r.desfechos.total.toLocaleString("pt-BR")} conversas retomadas, ${r.desfechos.agendou.toLocaleString("pt-BR")} marcaram${r.voltou ? ` (${valorCurto(r.voltou)} na agenda)` : ""}.`,
    `Primeira resposta no horário: ${duracao(r.resposta.dentro)}. Fora do horário: ${duracao(r.resposta.fora)}.`,
  ].join("\n");
}

/** Números de cada clínica da agência no mês, de quem tem mais a recuperar para quem tem menos. Nada de conversa, nome ou telefone. */
export async function clinicasDaAgencia(agenciaId: string, mes: Date, agora: Date) {
  const clinicas = await sql<Clinica[]>`select * from clinicas where agencia_id = ${agenciaId} and agencia_ativa and passo = 5 order by nome`;
  const linhas = await Promise.all(clinicas.map(async (c) => ({ c, r: await relatorioDoMes(c, await sql<Servico[]>`select id, nome, preco, taxa from servicos where clinica_id = ${c.id} order by ordem`, mes, agora) })));
  return linhas.sort((a, b) => b.r.valor.total[1] - a.r.valor.total[1]);
}
