import "server-only";
import { sql } from "./banco.ts";
import { type Episodio, type Servico, type Situacao, estaAberta, paradoSemMarcar, primeirasRespostas, situacao, valorParado } from "./motor.ts";
import { faixa } from "./dinheiro.ts";
import { expediente } from "./sincronia.ts";
import { DIA, MIN, chaveDia, duracao, inicioDoDia, inicioDoMes, partes } from "./tempo.ts";
import type { Clinica } from "./tipos.ts";

// Contas que as telas mostram. Todas partem dos episódios e usam o horário, a meta e os preços de agora.

const comDatas = (e: Episodio): Episodio => ({ ...e, inicio: new Date(e.inicio), ultima_em: new Date(e.ultima_em), primeira_resposta_em: e.primeira_resposta_em && new Date(e.primeira_resposta_em) });

export type Diagnostico = { id: string; tipo: "gratis" | "completo"; de: Date; ate: Date; pronto_em: Date | null; erro: string | null; criado_em: Date };

export async function lerDiagnostico(clinicaId: string, tipo: "gratis" | "completo") {
  const [d] = await sql<(Diagnostico & { retrato: Episodio[] | null })[]>`
    select id, tipo, de, ate, pronto_em, erro, criado_em, retrato from diagnosticos where clinica_id = ${clinicaId} and tipo = ${tipo} order by criado_em desc limit 1`;
  return d ? { ...d, retrato: d.retrato?.map(comDatas) ?? null } : null;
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

/** Nome e telefone de quem parou, do mais recente para o mais antigo, nos 14 dias antes de `em`. */
export async function quemRetomar(parados: Episodio[], em: Date) {
  const recentes = parados.filter((ep) => ep.ultima_em.getTime() > em.getTime() - 14 * DIA && ep.analise?.mensagem).sort((a, b) => b.ultima_em.getTime() - a.ultima_em.getTime());
  const contatos = await sql<{ id: string; nome: string; telefone: string | null; chave: string }[]>`select id, nome, telefone, chave from conversas where id = any(${recentes.map((r) => r.conversa_id)}::uuid[])`;
  const de = new Map(contatos.map((c) => [c.id, c]));
  return recentes.flatMap((ep) => {
    const c = de.get(ep.conversa_id);
    return c ? [{ id: ep.id, nome: nomeDe(c), final: finalDe(c), telefone: c.telefone, pedido: ep.analise!.pedido, parou: ep.analise!.ondeParou, mensagem: ep.analise!.mensagem }] : [];
  });
}
export type Retomar = Awaited<ReturnType<typeof quemRetomar>>[number];

/** Quatro últimos dígitos do telefone. Conversa fictícia só tem um final inventado; contato de arquivo sem telefone fica vazio. */
export const finalDe = (c: { telefone: string | null; chave: string }) => (c.telefone ?? c.chave).match(/\d{4}$/)?.[0] ?? "";
/** Contato sem nome salvo aparece no arquivo só com o número. */
export const nomeDe = (c: { nome: string; telefone: string | null; chave: string }) => (/\p{L}/u.test(c.nome) ? c.nome : `Final ${finalDe(c)}`);

/** Prévia enquanto o histórico chega, sem leitura de texto: só hora de chegada, espera e quem falou por último. */
export async function previa(c: Clinica) {
  const eps = await sql<Pick<Episodio, "inicio" | "primeira_resposta_em" | "ultima_de" | "ultima_em">[]>`select inicio, primeira_resposta_em, ultima_de, ultima_em from episodios where clinica_id = ${c.id}`;
  const e = expediente(c);
  const { ligado, abre, fecha } = c.horario.semana;
  const porHora = Array.from({ length: 16 }, (_, i) => {
    const hora = `${String(i + 7).padStart(2, "0")}:00`;
    return { hora: i + 7, n: 0, fechada: !ligado || hora < abre || hora >= fecha };
  });
  for (const ep of eps) {
    const casa = porHora[partes(ep.inicio).hora - 7];
    if (casa) casa.n++;
  }
  return {
    n: eps.length,
    fechada: eps.length ? Math.round((eps.filter((ep) => !estaAberta(ep.inicio, e)).length / eps.length) * 100) : 0,
    foraMin: primeirasRespostas(eps as unknown as Episodio[], e).fora,
    pararam: eps.filter((ep) => ep.ultima_de === "clinica" && Date.now() - ep.ultima_em.getTime() > 2 * DIA).length,
    porHora,
  };
}
export type Previa = Awaited<ReturnType<typeof previa>>;

export type ItemDaLista = {
  id: string;
  aba: "novos" | "parados" | "errados";
  mensagem: string;
  estado: "aberto" | "mandado" | "fora";
  nome: string;
  telefone: string | null;
  chave: string;
  ultima_em: Date;
  ultima_de: "contato" | "clinica";
  ultima: string;
  motivo: string;
};

/** Itens abertos e os resolvidos hoje. */
export function listaDeHoje(clinicaId: string, agora: Date) {
  return sql<ItemDaLista[]>`
    select i.id, i.aba, i.mensagem, i.estado, c.nome, c.telefone, c.chave, e.ultima_em, e.ultima_de, coalesce(e.analise->>'motivo', '') as motivo,
      (select m.texto from mensagens m where m.conversa_id = c.id and m.em <= e.ultima_em order by m.ordem desc limit 1) as ultima
    from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id
    where i.clinica_id = ${clinicaId} and (i.estado = 'aberto' or i.feito_em >= ${inicioDoDia(agora)})
    order by case i.aba when 'novos' then 0 when 'parados' then 1 else 2 end, e.ultima_em desc`;
}

export async function contarLista(clinicaId: string) {
  const [x] = await sql<{ n: number }[]>`select count(*)::int as n from itens where clinica_id = ${clinicaId} and estado = 'aberto'`;
  return x.n;
}

export type SemDesfecho = { id: string; nome: string; final: string; pedido: string; parou: string; feito_em: Date; desfecho: "agendou" | "nao" | "andamento" | null; razao: string | null };

/** Retomados nos últimos 30 dias, menos hoje, que ainda não têm desfecho, e os marcados hoje, para dar para desfazer. */
export async function semDesfecho(clinicaId: string, agora: Date): Promise<SemDesfecho[]> {
  const linhas = await sql<(Omit<SemDesfecho, "final"> & { telefone: string | null; chave: string })[]>`
    select i.id, c.nome, c.telefone, c.chave, coalesce(e.analise->>'pedido', '') as pedido, coalesce(e.analise->>'ondeParou', '') as parou, i.feito_em, i.desfecho, i.razao
    from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id
    where i.clinica_id = ${clinicaId} and i.estado = 'mandado' and i.feito_em < ${inicioDoDia(agora)} and i.feito_em > ${inicioDoDia(agora, -30)}
      and (i.desfecho is null or i.desfecho_em >= ${inicioDoDia(agora)} or (i.desfecho = 'andamento' and i.desfecho_em < now() - interval '2 days'))
    order by i.feito_em`;
  return linhas.map(({ telefone, chave, ...l }) => ({ ...l, nome: nomeDe({ nome: l.nome, telefone, chave }), final: finalDe({ telefone, chave }), ...(l.desfecho === "andamento" ? { desfecho: null } : {}) }));
}

export type Retomado = { feito_em: Date; desfecho: "agendou" | "nao" | "andamento" | null; razao: string | null; servico_id: string | null };

const retomadosEntre = (clinicaId: string, de: Date, ate: Date) => sql<Retomado[]>`
  select i.feito_em, i.desfecho, i.razao, e.servico_id from itens i join episodios e on e.id = i.episodio_id
  where i.clinica_id = ${clinicaId} and i.estado = 'mandado' and i.feito_em >= ${de} and i.feito_em < ${ate}`;

const episodiosEntre = (clinicaId: string, de: Date, ate: Date) => sql<Episodio[]>`
  select id, conversa_id, inicio, primeira_resposta_em, ultima_em, ultima_de, mensagens, servico_id, comercial, agendou, analise
  from episodios where clinica_id = ${clinicaId} and inicio >= ${de} and inicio < ${ate} and analise is not null`;

const contarDesfechos = (r: Retomado[]) => ({ total: r.length, agendou: r.filter((x) => x.desfecho === "agendou").length, nao: r.filter((x) => x.desfecho === "nao").length, sem: r.filter((x) => x.desfecho !== "agendou" && x.desfecho !== "nao").length });

const somarPrecos = (r: Retomado[], servicos: Servico[]) => r.filter((x) => x.desfecho === "agendou").reduce((s, x) => s + (servicos.find((v) => v.id === x.servico_id)?.preco ?? 0), 0);

export async function numerosDoInicio(c: Clinica, servicos: Servico[], agora: Date) {
  const semana = new Date(agora.getTime() - 7 * DIA);
  const mes = inicioDoMes(agora);
  const e = expediente(c);
  const [daSemana, doMes, passado, retomados] = await Promise.all([
    episodiosEntre(c.id, semana, agora),
    episodiosEntre(c.id, mes, agora),
    episodiosEntre(c.id, inicioDoMes(agora, -1), mes),
    retomadosEntre(c.id, mes, agora),
  ]);
  const dias = Array.from({ length: partes(agora).dia }, (_, i) => {
    const dia = inicioDoDia(agora, i + 1 - partes(agora).dia);
    return { dia: i + 1, aberto: !!estaAbertaNoDia(dia, c), ...contarDesfechos(retomados.filter((r) => chaveDia(r.feito_em) === chaveDia(dia))) };
  });
  return {
    semana: { resposta: primeirasRespostas(daSemana, e), novas: daSemana.length, agendaram: daSemana.filter((x) => x.agendou).length },
    mes: { resposta: primeirasRespostas(doMes, e).dentro, antes: primeirasRespostas(passado, e).dentro, valor: valorParado(doMes, servicos, agora, e, c.janela_min), voltou: somarPrecos(retomados, servicos), desfechos: contarDesfechos(retomados), dias },
  };
}

function estaAbertaNoDia(dia: Date, c: Clinica) {
  for (let h = 6; h < 22; h++) if (estaAberta(new Date(dia.getTime() + h * 60 * MIN), expediente(c))) return true;
  return false;
}

/** Meses fechados com acompanhamento, do mais novo para o mais antigo. O relatório sai no dia 1º do mês seguinte. */
export function mesesComRelatorio(c: Clinica, agora: Date) {
  const meses: Date[] = [];
  if (!c.assinada_em) return meses;
  for (let m = inicioDoMes(agora, -1); m >= inicioDoMes(c.assinada_em) && meses.length < 12; m = inicioDoMes(m, -1)) meses.push(m);
  return meses;
}

export async function relatorioDoMes(c: Clinica, servicos: Servico[], mes: Date) {
  const fim = inicioDoMes(mes, 1);
  const e = expediente(c);
  const [eps, antes, retomados] = await Promise.all([episodiosEntre(c.id, mes, fim), episodiosEntre(c.id, inicioDoMes(mes, -1), mes), retomadosEntre(c.id, mes, fim)]);
  const emDez = (lista: Episodio[]) => (lista.length ? Math.round((lista.filter((x) => x.agendou).length / lista.length) * 10) : null);
  const valor = valorParado(eps, servicos, fim, e, c.janela_min);

  const semanas: { rotulo: string; de: number; ate: number }[] = [];
  const ultimoDia = partes(new Date(fim.getTime() - DIA)).dia;
  for (let d = 1; d <= ultimoDia; d++) {
    const s = partes(inicioDoDia(mes, d - 1)).semana;
    if (s === 0 && !e.horario.domingo.ligado) continue;
    const atual = semanas[semanas.length - 1];
    if (!atual || s === 1) semanas.push({ rotulo: "", de: d, ate: d });
    else atual.ate = d;
  }
  const agendados = servicos
    .map((s) => {
      const n = retomados.filter((r) => r.desfecho === "agendou" && r.servico_id === s.id).length;
      return { nome: s.nome, n, valor: n * s.preco };
    })
    .filter((x) => x.n)
    .sort((a, b) => b.valor - a.valor);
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
    voltou: somarPrecos(retomados, servicos),
    semanas: semanas.map((s) => ({ rotulo: s.de === s.ate ? String(s.de) : `${s.de} a ${s.ate}`, ...contarDesfechos(retomados.filter((r) => partes(r.feito_em).dia >= s.de && partes(r.feito_em).dia <= s.ate)) })),
    razoes: [...razoes].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
    agendados,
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
    { n: r.naClinica, numero: String(r.naClinica), titulo: "Param na última mensagem da clínica", texto: "Retomar em até 24 h, perguntando o melhor dia." },
    { n: r.semResposta, numero: String(r.semResposta), titulo: "Escreveram e ficaram sem resposta", texto: `Responder em até ${janelaMin} min e olhar a lista às 8h e às 14h.` },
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
  "Achou caro": ["Falar do parcelamento com o preço", "Achar caro foi o motivo que a recepção mais marcou."],
  "Parou de responder": ["Retomar no mesmo dia", "Parar de responder foi o motivo que a recepção mais marcou."],
  "Marcou em outro lugar": ["Responder antes da concorrência", "Marcar em outro lugar foi o motivo que a recepção mais marcou."],
  "Horário não serviu": ["Abrir mais opções de horário", "O horário foi o motivo que a recepção mais marcou."],
};

/** Três ações para o mês seguinte: o motivo mais marcado, o serviço que mais rendeu e onde a clínica mais perde. */
export function proximosPassos(r: Relatorio, janelaMin: number): Omit<Acao, "numero">[] {
  const passos: Omit<Acao, "numero">[] = [];
  const razao = r.razoes.find((x) => POR_RAZAO[x.nome]);
  if (razao) passos.push({ titulo: POR_RAZAO[razao.nome][0], texto: POR_RAZAO[razao.nome][1] });
  if (r.agendados[0]) passos.push({ titulo: `Priorizar ${r.agendados[0].nome.toLowerCase()} na retomada`, texto: "Foi o serviço que mais rendeu depois da mensagem da recepção." });
  return [...passos, ...acoes(r.resumo, janelaMin)].slice(0, 3);
}

/** Texto do mês para e-mail: só números, sem nome nem telefone de paciente. */
export function mesEmTexto(r: Relatorio) {
  return [
    `${r.conversas.toLocaleString("pt-BR")} conversas novas, ${r.agendaram.toLocaleString("pt-BR")} viraram agendamento.`,
    `${r.parados.toLocaleString("pt-BR")} pacientes pararam e ainda não marcaram${r.parados ? `: pode entrar ${faixa(r.valor.total)}` : ""}.`,
    `${r.desfechos.agendou.toLocaleString("pt-BR")} agendaram depois de retomados, de ${r.desfechos.total.toLocaleString("pt-BR")}.`,
    `Primeira resposta no horário: ${duracao(r.resposta.dentro)}. Fora do horário: ${duracao(r.resposta.fora)}.`,
  ].join("\n");
}
