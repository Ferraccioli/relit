import "server-only";
import { json, sql } from "./banco.ts";
import { preco } from "./dinheiro.ts";
import { type Cenario, continuar, type ConversaFicticia, conversasDoDia, diaDaChave, type Leitura } from "./gerador.ts";
import { escreverComIa, iaLigada, semVolta } from "./ia.ts";
import { lerEpisodio, ultimaDe } from "./leitura.ts";
import { mascarar } from "./mascara.ts";
import { type Analise, type Episodio, type Expediente, type Mensagem, type Servico, desfecho, paradoSemMarcar, primeiraResposta, separarEpisodios, situacao, valorDoPaciente, porPotencial } from "./motor.ts";
import { DIA, inicioDoDia, inicioDoMes, ultimaVez } from "./tempo.ts";
import { veioDeAnuncio } from "./whatsapp.ts";
import { type Clinica, type Numero, type Papel, DIAS_SEM_ABRIR, LIMITE } from "./tipos.ts";

/** Dias para trás em que uma conversa simulada ainda pode receber mensagem. */
const CAUDA = 9;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function lerClinica(id: string) {
  const [clinica] = await sql<Clinica[]>`select * from clinicas where id = ${id}`;
  return clinica;
}
export const lerServicos = (clinicaId: string) => sql<Servico[]>`select id, nome, preco, taxa, cirurgia from servicos where clinica_id = ${clinicaId} order by ordem`;
export const lerNumeros = (clinicaId: string) => sql<Numero[]>`select * from numeros where clinica_id = ${clinicaId} order by conectado_em`;
export const expediente = (c: Clinica): Expediente => ({ horario: c.horario, especiais: c.especiais });

/** O acompanhamento vale enquanto está ativo, recusado há pouco ou cancelado com período pago. */
export function acompanhando(c: Clinica, agora = new Date()) {
  if (c.plano !== "acompanhamento") return false;
  if (c.assinatura === "cancelada") return !!c.vale_ate && c.vale_ate > agora;
  return c.assinatura === "ativa" || c.assinatura === "recusada";
}

/** Cada análise custa, então cobrança recusada ou assinatura pausada suspendem o pedido. */
export const podeAnalisar = (c: Clinica, agora = new Date()) => acompanhando(c, agora) && c.assinatura !== "recusada";

export function cenarioDa(c: Clinica, servicos: Servico[]): Cenario {
  const valor = (r: RegExp, padrao: number) => preco(servicos.find((s) => r.test(s.nome))?.preco ?? padrao);
  return {
    clinica: c.nome,
    endereco: c.endereco || c.cidade || "frente ao shopping",
    precos: { pterigio: valor(/pter/i, 2500), catarata: valor(/catar/i, 4000), consulta: valor(/consult/i, 170) },
    expediente: expediente(c),
  };
}

const primeiroDia = (n: Numero) => inicioDoDia(n.conectado_em, n.sem_historico_em ? 0 : -n.historico_dias);

export async function receberHistorico(n: Numero, c: Cenario, ritmo: number, aCadaBloco: () => Promise<unknown>) {
  const dias: ConversaFicticia[][] = [];
  for (let d = inicioDoDia(n.conectado_em); d >= primeiroDia(n); d = inicioDoDia(d, -1)) dias.push(conversasDoDia(n.semente, d, c).map((x) => ate(x, n.conectado_em)).filter((x) => x.mensagens.length));
  const total = dias.reduce((s, d) => s + d.length, 0);
  await sql`update numeros set total = ${total} where id = ${n.id}`;
  // Começa pelas recentes, que são as que valem para o diagnóstico grátis. O que já chegou não duplica.
  for (let i = 0; i < dias.length; i += 3) {
    const bloco = dias.slice(i, i + 3).flat();
    await gravarConversas(n, bloco);
    const [atual] = await sql<{ historico: string }[]>`update numeros set recebidas = least(total, ${dias.slice(0, i + 3).flat().length}) where id = ${n.id} returning historico`;
    if (atual?.historico !== "recebendo") return;
    await aCadaBloco();
    if (ritmo) await espera(ritmo);
  }
  await sql`update numeros set historico = 'completo', ate = ${n.conectado_em} where id = ${n.id}`;
}

/** Corta a conversa no instante `t`: o que ainda não aconteceu fica de fora. */
export const ate = (c: ConversaFicticia, t: Date): ConversaFicticia => ({ ...c, mensagens: c.mensagens.filter((m) => m.em <= t) });

export async function receberNovas(n: Numero, c: Cenario, agora: Date) {
  const inicio = new Date(Math.max(primeiroDia(n).getTime(), inicioDoDia(n.ate ?? n.conectado_em, -CAUDA).getTime()));
  const retomados = await sql<{ chave: string; id: string; feito_em: Date; mensagem: string }[]>`
    select c.chave, i.id, i.feito_em, i.mensagem from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id
    where c.numero_id = ${n.id} and i.estado = 'mandado' and i.feito_em > ${new Date(inicio.getTime() - CAUDA * DIA)} order by i.feito_em`;
  // Retomada pode cair numa conversa mais antiga que a cauda: o dia dela entra também.
  const dias = new Set(retomados.map((r) => inicioDoDia(diaDaChave(r.chave)).getTime()));
  for (let d = inicio; d <= agora; d = inicioDoDia(d, 1)) dias.add(d.getTime());
  const novas: ConversaFicticia[] = [];
  for (const d of dias) {
    for (const original of conversasDoDia(n.semente, new Date(d), c)) {
      const x = retomados.filter((r) => r.chave === original.chave).reduce((conversa, r) => continuar(conversa, r, c), original);
      if (n.sem_historico_em && x.mensagens[0].em < n.conectado_em) continue;
      const visivel = ate(x, agora);
      if (visivel.mensagens.some((m) => !n.ate || m.em > n.ate)) novas.push(visivel);
    }
  }
  await gravarConversas(n, novas);
  await sql`update numeros set ate = ${agora} where id = ${n.id}`;
}

type Entrada = { chave: string; nome: string; anuncio?: boolean; telefone?: string | null; mensagens: (Mensagem & { leitura?: Leitura })[] };

/** Grava conversas e mensagens que ainda não existem e refaz os episódios das conversas tocadas. */
export async function gravarConversas(n: Pick<Numero, "id" | "clinica_id">, conversas: Entrada[]) {
  for (let i = 0; i < conversas.length; i += 200) {
    const bloco = conversas.slice(i, i + 200);
    const linhas = bloco.map((c) => ({ clinica_id: n.clinica_id, numero_id: n.id, chave: c.chave, nome: c.nome, telefone: c.telefone ?? null, anuncio: c.anuncio ?? c.mensagens.some((m) => veioDeAnuncio(m.texto)), roteiro: c.mensagens[0]?.leitura ? json(c.mensagens.map((m) => m.leitura)) : null }));
    if (!linhas.length) return;
    const gravadas = await sql<{ id: string; chave: string }[]>`
      insert into conversas ${sql(linhas)} on conflict (numero_id, chave) do update set roteiro = excluded.roteiro, nome = excluded.nome returning id, chave`;
    const idDe = new Map(gravadas.map((g) => [g.chave, g.id]));
    const mensagens = bloco.flatMap((c) => c.mensagens.map((m, ordem) => ({ conversa_id: idDe.get(c.chave)!, ordem, de: m.de, em: m.em, texto: m.texto, automatica: m.automatica ?? false })));
    for (let j = 0; j < mensagens.length; j += 2000) await sql`insert into mensagens ${sql(mensagens.slice(j, j + 2000))} on conflict do nothing`;
    const episodios = bloco.flatMap((c) =>
      separarEpisodios(c.mensagens).map((e) => ({ clinica_id: n.clinica_id, conversa_id: idDe.get(c.chave)!, inicio: e[0].em, primeira_resposta_em: primeiraResposta(e), ultima_em: e[e.length - 1].em, ultima_de: ultimaDe(e), mensagens: e.length })),
    );
    if (episodios.length) {
      await sql`insert into episodios ${sql(episodios)} on conflict (conversa_id, inicio) do update set
        primeira_resposta_em = excluded.primeira_resposta_em, ultima_em = excluded.ultima_em, ultima_de = excluded.ultima_de, mensagens = excluded.mensagens`;
    }
  }
}

/** Situação da análise para o botão "Analisar agora". */
export const analiseDe = (c: Clinica, agora: Date) => ({ ultima: c.analisada_em && ultimaVez(c.analisada_em, agora), rodando: !!c.analise_pedida_em, pode: podeAnalisar(c, agora) });

/** Lê os episódios que mudaram desde a última leitura. Conversa fictícia usa a leitura que veio com ela. */
export async function lerEpisodios(ids: string[], clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  const alvo = await sql<{ id: string; conversa_id: string; inicio: Date; ultima_em: Date; roteiro: Leitura[] | null }[]>`
    select e.id, e.conversa_id, e.inicio, e.ultima_em, c.roteiro from episodios e join conversas c on c.id = e.conversa_id
    where e.id = any(${ids}::uuid[]) and e.analisadas < e.mensagens order by e.inicio desc`;
  for (let i = 0; i < alvo.length; i += 200) {
    const bloco = alvo.slice(i, i + 200);
    const mensagens = await sql<(Mensagem & { conversa_id: string })[]>`
      select conversa_id, de, em, texto, automatica from mensagens where conversa_id = any(${bloco.map((e) => e.conversa_id)}::uuid[]) order by conversa_id, ordem`;
    const porConversa = Map.groupBy(mensagens, (m) => m.conversa_id);
    await gravarLeituras(
      bloco.flatMap((e) => {
        if (e.roteiro) {
          const { assunto, ...analise } = e.roteiro[e.roteiro.length - 1];
          return [{ id: e.id, analise, servico_id: servicoDoRoteiro(assunto, servicos) }];
        }
        const dele = (porConversa.get(e.conversa_id) ?? []).filter((m) => m.em >= e.inicio && m.em <= e.ultima_em);
        return dele.length ? [{ id: e.id, ...lerEpisodio(dele, clinica, servicos) }] : [];
      }),
    );
    await renovar();
  }
}

function servicoDoRoteiro(assunto: Leitura["assunto"], servicos: Servico[]) {
  const r = { "pterígio": /pter/i, catarata: /catar/i, consulta: /consult/i };
  return assunto ? (servicos.find((s) => r[assunto].test(s.nome))?.id ?? null) : null;
}

async function gravarLeituras(linhas: { id: string; analise: Analise; servico_id: string | null }[]) {
  await sql`
    update episodios e set analise = x.analise, servico_id = x.servico_id, analisadas = e.mensagens,
      comercial = (x.analise->>'comercial')::boolean, agendou = (x.analise->>'agendou')::boolean
    from jsonb_to_recordset(${json(linhas)}) as x(id uuid, analise jsonb, servico_id uuid) where e.id = x.id`;
}

/**
 * Troca o modelo pela mensagem escrita com IA, só para quem vai aparecer com mensagem numa tela. O que falhar, for recusado na
 * conferência ou passar do tempo fica com o modelo, que já serve. Conversa fictícia guarda a mensagem que veio com ela.
 */
async function escreverMensagens(ids: string[], clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  if (!iaLigada() || !ids.length) return;
  const fila = await sql<{ id: string; conversa_id: string; inicio: Date; ultima_em: Date; nome: string; analise: Analise }[]>`
    select e.id, e.conversa_id, e.inicio, e.ultima_em, c.nome, e.analise from unnest(${ids}::uuid[]) with ordinality as x(id, ordem) join episodios e on e.id = x.id join conversas c on c.id = e.conversa_id
    where c.roteiro is null and e.analise->>'mensagem' <> '' and e.analise->>'escrita' is null order by x.ordem`;
  const pedidos = fila.length ? await pedidosDaRecepcao(clinica.id) : [];
  const fim = Date.now() + 120_000;
  const operario = async () => {
    for (let e = fila.shift(); e && Date.now() < fim; e = fila.shift()) {
      const mensagens = await sql<Mensagem[]>`select de, em, texto, automatica from mensagens where conversa_id = ${e.conversa_id} and em between ${e.inicio} and ${e.ultima_em} order by ordem`;
      if (!mensagens.length) continue;
      try {
        const r = await escreverComIa({ contato: e.nome, atendentes: [], mensagens, analise: e.analise }, clinica, servicos, pedidos, new Date());
        if ("mensagem" in r) await sql`update episodios set analise = analise || ${json({ mensagem: r.mensagem, escrita: "ia" })} where id = ${e.id}`;
        else console.warn("mensagem recusada", e.id, r.recusa);
      } catch (erro) {
        console.error("mensagem falhou", e.id, erro instanceof Error ? erro.message : erro);
        if (semVolta(erro)) fila.length = 0;
      }
      await renovar();
    }
  };
  await Promise.all(Array.from({ length: 8 }, operario));
}

/** Quem pode render mais primeiro: se o tempo acabar, o modelo fica com os de baixo. */
const emOrdem = (eps: Episodio[], servicos: Servico[]) =>
  eps
    .map((ep) => ({ id: ep.id, chance: ep.analise!.chance, valor: valorDoPaciente(ep.servico_id, servicos), ultima_em: ep.ultima_em }))
    .sort(porPotencial)
    .map((ep) => ep.id);

/** O que a recepção escreveu nas últimas mensagens que não serviram, sem dado do paciente. */
async function pedidosDaRecepcao(clinicaId: string) {
  const notas = await sql<{ texto: string; nome: string }[]>`
    select r.texto, c.nome from retornos r join itens i on i.id = r.item_id join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id
    where i.clinica_id = ${clinicaId} and r.nota = 'ruim' and r.texto <> '' order by r.criado_em desc limit 12`;
  return notas.map((n) => mascarar([n.texto], n.nome)[0]);
}

/** Episódio como as contas usam, com o número e a origem da conversa. */
export const EPISODIOS = sql`
  select e.id, e.conversa_id, c.numero_id, c.anuncio, e.inicio, e.primeira_resposta_em, e.ultima_em, e.ultima_de, e.mensagens, e.servico_id, e.comercial, e.agendou, e.analise
  from episodios e join conversas c on c.id = e.conversa_id`;

/** Deixa um aviso que aparece na tela de quem estiver com o Relit aberto. Sem papel, vale para a equipe toda. */
export const notificar = (clinicaId: string, papel: Papel | null, texto: string, link: string) => sql`insert into notificacoes (clinica_id, papel, texto, link) values (${clinicaId}, ${papel}, ${texto}, ${link})`;

export async function fecharDiagnosticos(clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  const [n] = await sql<Numero[]>`select * from numeros where clinica_id = ${clinica.id} order by conectado_em limit 1`;
  if (!n || n.historico === "recebendo" || n.historico === "parado" || (n.historico === "recusado" && !n.sem_historico_em)) return;
  // Sem o histórico, o primeiro diagnóstico espera uma semana de conversas novas.
  if (n.sem_historico_em && Date.now() - n.sem_historico_em.getTime() < 7 * DIA) return;
  const [existe] = await sql`select 1 from diagnosticos where clinica_id = ${clinica.id}`;
  if (!existe) await pedirDiagnostico(clinica.id, "gratis");

  const abertos = await sql<{ id: string; tipo: "gratis" | "completo"; ate: Date; episodios: string[] }[]>`select id, tipo, ate, episodios from diagnosticos where clinica_id = ${clinica.id} and pronto_em is null`;
  for (const d of abertos) {
    // No plano grátis as mensagens somem depois de 14 dias. Sem elas, conversa de arquivo precisa ser enviada de novo.
    const [{ apagadas }] = await sql<{ apagadas: boolean }[]>`select exists (select 1 from episodios e join conversas c on c.id = e.conversa_id where e.id = any(${d.episodios}::uuid[]) and e.analise is null and c.roteiro is null and not exists (select 1 from mensagens m where m.conversa_id = c.id)) as apagadas`;
    if (apagadas) {
      await sql`update diagnosticos set erro = 'apagadas' where id = ${d.id}`;
      continue;
    }
    await lerEpisodios(d.episodios, clinica, servicos, renovar);
    if (d.tipo === "completo") {
      const lidos = await sql<Episodio[]>`${EPISODIOS} where e.id = any(${d.episodios}::uuid[]) and e.ultima_em > ${new Date(d.ate.getTime() - 14 * DIA)}`;
      const e = expediente(clinica);
      const retomar = lidos.filter((ep) => ep.analise?.mensagem && paradoSemMarcar(situacao(ep, d.ate, e, clinica.janela_min)));
      await escreverMensagens(emOrdem(retomar, servicos), clinica, servicos, renovar);
    }
    const retrato = await sql<Episodio[]>`${EPISODIOS} where e.id = any(${d.episodios}::uuid[]) order by e.inicio desc`;
    await sql`update diagnosticos set retrato = ${json(retrato)}, pronto_em = now(), erro = null where id = ${d.id}`;
    await notificar(clinica.id, "gestao", d.tipo === "gratis" ? "Seu diagnóstico ficou pronto" : "Seu diagnóstico completo ficou pronto", "/diagnostico");
  }
}

/**
 * Abre um diagnóstico com as conversas mais recentes dos últimos 30 dias, no limite do tipo. A leitura acontece em `trabalhar`.
 * Para conversas que vieram só de arquivo, os 30 dias contam da última mensagem, e não de hoje.
 */
export async function pedirDiagnostico(clinicaId: string, tipo: "gratis" | "completo") {
  const [x] = await sql<{ vivo: boolean; ultima: Date | null }[]>`
    select exists (select 1 from numeros where clinica_id = ${clinicaId} and origem <> 'arquivo') as vivo, (select max(ultima_em) from episodios where clinica_id = ${clinicaId}) as ultima`;
  const ate = x.vivo || !x.ultima ? new Date() : x.ultima;
  const eps = await sql<{ id: string; inicio: Date }[]>`
    select id, inicio from episodios where clinica_id = ${clinicaId} and inicio > ${inicioDoDia(ate, -30)} order by inicio desc limit ${LIMITE[tipo]}`;
  const de = eps.length ? eps[eps.length - 1].inicio : ate;
  await sql`insert into diagnosticos (clinica_id, tipo, de, ate, episodios) values (${clinicaId}, ${tipo}, ${de}, ${ate}, ${eps.map((e) => e.id)}::uuid[])`;
}

/** Conversas analisadas no mês, que é o que conta para o limite do plano. */
export async function usoDoMes(clinicaId: string, agora = new Date()) {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from episodios where clinica_id = ${clinicaId} and analise is not null and inicio >= ${inicioDoMes(agora)}`;
  return n;
}

export async function lerPendentes(clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  const sobra = LIMITE.mes - (await usoDoMes(clinica.id));
  const pendentes = await sql<{ id: string }[]>`
    select id from episodios where clinica_id = ${clinica.id} and analisadas < mensagens and inicio > now() - interval '31 days'
      and (analise is not null or ${sobra} > 0) order by inicio desc limit ${Math.max(sobra, 200)}`;
  await lerEpisodios(pendentes.map((p) => p.id), clinica, servicos, renovar);
}

/** Lê nas conversas como terminou cada retomada feita desde `desde`. */
export async function lerDesfechos(clinica: Clinica, desde: Date, agora: Date) {
  const e = expediente(clinica);
  // Quem volta a escrever depois de uma semana abre outro episódio: vale o mais novo da conversa.
  const retomados = await sql<(Episodio & { item: string; feito_em: Date; respondeu: boolean })[]>`
    select distinct on (i.id) i.id as item, i.feito_em, e.*, c.numero_id, c.anuncio,
      exists (select 1 from mensagens m where m.conversa_id = c.id and m.de = 'contato' and m.em > i.feito_em) as respondeu
    from itens i join episodios o on o.id = i.episodio_id join conversas c on c.id = o.conversa_id join episodios e on e.conversa_id = c.id and e.inicio >= o.inicio
    where i.clinica_id = ${clinica.id} and i.estado = 'mandado' and i.feito_em >= ${desde} order by i.id, e.inicio desc`;
  const linhas = retomados.map((r) => {
    const d = desfecho(r, r.respondeu, r.feito_em, agora, e);
    return { id: r.item, como: d?.como ?? null, razao: d?.razao ?? null };
  });
  await sql`
    update itens i set desfecho = x.como, razao = x.razao, desfecho_em = case when i.desfecho is distinct from x.como then now() else i.desfecho_em end
    from jsonb_to_recordset(${json(linhas)}) as x(id uuid, como text, razao text) where i.id = x.id and (i.desfecho, i.razao) is distinct from (x.como, x.razao)`;
}

/**
 * Coloca na lista quem parou nos últimos 14 dias e tira quem já voltou a falar ou marcou.
 * Quem já recebeu a retomada, ou saiu da lista, só volta se escrever de novo.
 */
export async function montarLista(clinica: Clinica, servicos: Servico[], agora: Date, renovar: () => Promise<unknown>) {
  const e = expediente(clinica);
  const parou = (ep: Episodio) => paradoSemMarcar(situacao(ep, agora, e, clinica.janela_min));
  const abertos = await sql<(Episodio & { item: string; na_lista: number })[]>`select ep.*, i.id as item, i.mensagens as na_lista from itens i join episodios ep on ep.id = i.episodio_id where i.clinica_id = ${clinica.id} and i.estado = 'aberto'`;
  const mudaram = abertos.filter((ep) => !parou(ep) || ep.mensagens !== ep.na_lista).map((ep) => ep.item);
  if (mudaram.length) await sql`delete from itens where id = any(${mudaram}::uuid[])`;

  const candidatos = await sql<Episodio[]>`
    select ep.* from episodios ep where ep.clinica_id = ${clinica.id} and ep.analise is not null and not ep.agendou and ep.ultima_em > ${inicioDoDia(agora, -14)}
      and not exists (select 1 from itens i where i.episodio_id = ep.id and (i.estado = 'aberto' or i.mensagens = ep.mensagens or ep.ultima_de = 'clinica'))`;
  const entram = candidatos.filter((ep) => parou(ep) && ep.analise!.mensagem);
  await escreverMensagens(emOrdem(entram, servicos), clinica, servicos, renovar);
  const prontas = await sql<{ id: string; mensagem: string }[]>`select id, analise->>'mensagem' as mensagem from episodios where id = any(${entram.map((ep) => ep.id)}::uuid[])`;
  const mensagemDe = new Map(prontas.map((p) => [p.id, p.mensagem]));
  const novos = entram
    .map((ep) => ({ clinica_id: clinica.id, episodio_id: ep.id, mensagens: ep.mensagens, mensagem: mensagemDe.get(ep.id) ?? ep.analise!.mensagem, chance: ep.analise!.chance, valor: valorDoPaciente(ep.servico_id, servicos), entrou_em: agora }));
  if (novos.length) await sql`insert into itens ${sql(novos)} on conflict do nothing`;
}

/** Faz a análise que alguém pediu: lê as conversas novas, vê como terminaram as retomadas e refaz a lista. */
export async function analisar(clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  const agora = new Date();
  await lerPendentes(clinica, servicos, renovar);
  await lerDesfechos(clinica, inicioDoDia(agora, -30), agora);
  await montarLista(clinica, servicos, agora, renovar);
  await sql`update clinicas set analisada_em = ${agora}, analise_pedida_em = null where id = ${clinica.id}`;
  const [{ n, alta }] = await sql<{ n: number; alta: number }[]>`select count(*)::int as n, count(*) filter (where chance = 'alta')::int as alta from itens where clinica_id = ${clinica.id} and estado = 'aberto'`;
  return { n, alta };
}

/** Dias que faltam para o WhatsApp desligar por ficar sem abrir no celular. */
export const diasParaAbrir = (n: Numero, agora = new Date()) => Math.max(0, DIAS_SEM_ABRIR - Math.floor((agora.getTime() - n.aberto_em.getTime()) / DIA));
