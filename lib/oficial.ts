import "server-only";
import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { sql } from "./banco.ts";
import { acertarEpisodios, type Contato, type Evento, type Guardada, juntarMensagens, lerEvento, type MensagemRecebida } from "./evento.ts";
import { ultimaDe } from "./leitura.ts";
import { type Mensagem, primeiraResposta, separarEpisodios } from "./motor.ts";
import { mascaraTelefone } from "./nomes.ts";
import { novoToken, resumo } from "./senha.ts";
import { esquecerProntas, notificar } from "./sincronia.ts";
import { DIA } from "./tempo.ts";
import type { Numero } from "./tipos.ts";
import { textosAutomaticos, veioDeAnuncio } from "./whatsapp.ts";

// Número real pela API oficial da Meta. O histórico vem uma vez só e sem reenvio: o evento entra na fila antes de ser lido.

const TENTATIVAS = 3;
export const ASSENTAR = 60_000;
export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const semPais = (telefone: string) => mascaraTelefone(telefone.replace(/^55(?=\d{10,11}$)/, ""));

/**
 * Cria o número da clínica, ou troca o endereço de um que a Meta ainda não usou, e devolve a rota e o token para colar na
 * Dualhook. Só os resumos ficam no banco, então os dois aparecem uma vez. `null` quando a clínica já tem outro número.
 */
export async function abrirNumeroOficial(clinicaId: string) {
  const rota = novoToken();
  const token = novoToken();
  const chaves = { rota_hash: resumo(rota), token_hash: resumo(token), verificado_em: null };
  const [n] = await sql<Numero[]>`select * from numeros where clinica_id = ${clinicaId} limit 1`;
  if (n && (n.origem !== "oficial" || n.telefone_id)) return null;
  if (n) await sql`update numeros set ${sql(chaves)} where id = ${n.id}`;
  else await sql`insert into numeros ${sql({ ...chaves, clinica_id: clinicaId, telefone: "", origem: "oficial", semente: randomUUID(), conectado: false })}`;
  return { rota, token };
}

export async function numeroDaRota(rota: string) {
  const [n] = await sql<(Numero & { token_hash: string })[]>`select * from numeros where rota_hash = ${resumo(rota)}`;
  return n;
}

/**
 * Guarda o evento na fila e liga o número no primeiro que trouxer os ids dele. `false` quando o evento não é deste número.
 * A Meta assina com a chave da Dualhook, que não dá para conferir: o que protege é o endereço secreto e os ids.
 */
export async function guardarEvento(n: Numero, corpo: string, e: Evento) {
  if (n.waba_id && n.waba_id !== e.waba) return false;
  if (!e.telefoneId) {
    if (e.desligou && n.conectado) {
      await sql`update numeros set conectado = false, desconectado_em = now(), telefone_id = null, waba_id = null where id = ${n.id}`;
      await notificar(n.clinica_id, null, "O WhatsApp da clínica desconectou", "/config/whatsapp");
    }
    return true;
  }
  if (n.telefone_id && n.telefone_id !== e.telefoneId) return false;
  // Desconectado na tela: o que chega não é guardado.
  if (n.telefone_id && !n.conectado) return true;
  if (!n.telefone_id) {
    const ligou = await sql`
      update numeros set waba_id = ${e.waba}, telefone_id = ${e.telefoneId}, telefone = ${semPais(e.telefone ?? "")}, conectado = true, aberto_em = now(),
        conectado_em = case when desconectado_em is null then now() else conectado_em end
      where id = ${n.id} and (telefone_id is null or telefone_id = ${e.telefoneId}) and not exists (select 1 from numeros where telefone_id = ${e.telefoneId} and id <> ${n.id}) returning id`;
    if (!ligou.length) return false;
    await sql`update clinicas set passo = 5 where id = ${n.clinica_id}`;
  }
  await sql`insert into recebidos (numero_id, corpo) values (${n.id}, ${corpo})`;
  await sql`update numeros set ultimo_evento_em = now() where id = ${n.id}`;
  return true;
}

/** Grava o que está na fila do número, um evento por vez. Devolve se o histórico terminou nesta passada. */
export async function esvaziarFila(numeroId: string) {
  let terminou = false;
  for (let ocupada = 0; ocupada < 4; ) {
    let id: string | null = null;
    try {
      const r = await sql.begin(async (t) => {
        // Dois eventos da mesma conversa ao mesmo tempo se apagariam: só uma execução grava por número.
        const [{ livre }] = await t<{ livre: boolean }[]>`select pg_try_advisory_xact_lock(hashtextextended(${numeroId}, 0)) as livre`;
        if (!livre) return "ocupada";
        const [x] = await t<{ id: string; corpo: string }[]>`select id, corpo from recebidos where numero_id = ${numeroId} and tentativas < ${TENTATIVAS} order by id limit 1`;
        const [n] = await t<Numero[]>`select * from numeros where id = ${numeroId}`;
        if (!x || !n) return n && (await fecharHistorico(t, n)) ? "terminou" : "vazia";
        id = x.id;
        const e = lerEvento(JSON.parse(x.corpo));
        if (e) await gravarEvento(t, n, e);
        await t`delete from recebidos where id = ${x.id}`;
        return "gravou";
      });
      if (r === "terminou") terminou = true;
      if (r === "terminou" || r === "vazia") return terminou;
      // Quem está gravando pode ter olhado a fila antes deste evento entrar, por isso volta a tentar.
      ocupada = r === "ocupada" ? ocupada + 1 : 0;
      if (ocupada) await espera(1500);
    } catch (erro) {
      if (!id) throw erro;
      const texto = erro instanceof Error ? erro.message : String(erro);
      console.error("evento do WhatsApp falhou", id, texto);
      await sql`update recebidos set tentativas = tentativas + 1, erro = ${texto.slice(0, 300)} where id = ${id}`;
    }
  }
  return terminou;
}

async function gravarEvento(t: TransactionSql, n: Numero, e: Evento) {
  // O Relit lê os últimos dias, e a Meta manda até seis meses: o que é mais antigo não fica guardado.
  const corte = new Date(n.conectado_em.getTime() - n.historico_dias * DIA);
  if (e.agenda.length) await gravarAgenda(t, n, e.agenda);
  await gravarMensagens(t, n, e.mensagens.filter((m) => m.em >= corte));
  await corrigir(t, n, e);
  const eco = e.mensagens.findLast((m) => m.peloCelular);
  if (eco) await t`update numeros set aberto_em = greatest(aberto_em, ${eco.em}) where id = ${n.id}`;
  if (e.historicoRecusado && n.historico === "recebendo") await t`update numeros set historico = 'recusado', total = 0, recebidas = 0 where id = ${n.id}`;
  if (e.progresso !== null && n.historico === "recebendo") await t`update numeros set total = 100, recebidas = greatest(recebidas, ${Math.round(e.progresso)}), historico_em = now() where id = ${n.id}`;
}

const chavesDe = (c: Contato) => [c.usuario, c.telefone].filter((x) => x !== null);

async function gravarAgenda(t: TransactionSql, n: Numero, agenda: Evento["agenda"]) {
  const nomes = new Map(agenda.flatMap((c) => chavesDe(c).map((chave) => [chave, c.nome] as const)));
  const linhas = [...nomes].map(([chave, nome]) => ({ chave, nome }));
  await t`update conversas c set nome = x.nome from jsonb_to_recordset(${sql.json(linhas)}) as x(chave text, nome text) where c.numero_id = ${n.id} and (c.telefone = x.chave or c.usuario_wa = x.chave)`;
  if (n.historico !== "recebendo") return;
  await t`insert into agenda (numero_id, chave, nome) select ${n.id}, x.chave, x.nome from jsonb_to_recordset(${sql.json(linhas)}) as x(chave text, nome text) on conflict (numero_id, chave) do update set nome = excluded.nome`;
}

async function gravarMensagens(t: TransactionSql, n: Numero, recebidas: MensagemRecebida[]) {
  const porContato = new Map<string, MensagemRecebida[]>();
  for (const m of recebidas) {
    const chave = m.usuario ?? m.telefone!;
    porContato.set(chave, [...(porContato.get(chave) ?? []), m]);
  }
  const grupos = [...porContato.values()];
  for (let i = 0; i < grupos.length; i += 200) {
    const novas = new Map<string, Guardada[]>();
    for (const [conversaId, ms] of await acharConversas(t, n, grupos.slice(i, i + 200))) {
      novas.set(conversaId, [...(novas.get(conversaId) ?? []), ...ms.map((m) => ({ wamid: m.wamid, de: m.de, em: m.em, texto: m.texto, automatica: m.de === "clinica" && (n.automaticos.includes(m.texto) || veioDeAnuncio(m.texto)) }))]);
    }
    await refazer(t, n, [...novas.keys()], (id, antes) => juntarMensagens(antes, novas.get(id)!));
  }
}

/** Acha a conversa de cada contato, pelo usuário ou pelo telefone, e cria a que falta. */
async function acharConversas(t: TransactionSql, n: Numero, grupos: MensagemRecebida[][]): Promise<[string, MensagemRecebida[]][]> {
  const chaves = [...new Set(grupos.flat().flatMap(chavesDe))];
  const [existentes, nomes] = [
    await t<{ id: string; nome: string; telefone: string | null; usuario_wa: string | null }[]>`select id, nome, telefone, usuario_wa from conversas where numero_id = ${n.id} and (telefone = any(${chaves}) or usuario_wa = any(${chaves}))`,
    new Map((await t<{ chave: string; nome: string }[]>`select chave, nome from agenda where numero_id = ${n.id} and chave = any(${chaves})`).map((a) => [a.chave, a.nome])),
  ];
  const saida: [string, MensagemRecebida[]][] = [];
  for (const ms of grupos) {
    const usuario = ms.find((m) => m.usuario)?.usuario ?? null;
    const telefone = ms.find((m) => m.telefone)?.telefone ?? null;
    const perfil = ms.findLast((m) => m.nome)?.nome ?? null;
    const anuncio = ms.some((m) => m.anuncio || veioDeAnuncio(m.texto));
    const provisorio = telefone ? semPais(telefone) : "Contato sem telefone";
    const achada = existentes.find((c) => (usuario && c.usuario_wa === usuario) || (telefone && c.telefone === telefone));
    if (achada) {
      const semNome = achada.nome === "Contato sem telefone" || (!!achada.telefone && achada.nome === semPais(achada.telefone));
      const nome = semNome ? (perfil ?? achada.nome) : achada.nome;
      await t`update conversas set nome = ${nome}, telefone = coalesce(telefone, ${telefone}), usuario_wa = coalesce(usuario_wa, ${usuario}), anuncio = anuncio or ${anuncio} where id = ${achada.id}`;
      saida.push([achada.id, ms]);
      continue;
    }
    const nome = (usuario && nomes.get(usuario)) || (telefone && nomes.get(telefone)) || perfil || provisorio;
    const [c] = await t<{ id: string }[]>`
      insert into conversas (clinica_id, numero_id, chave, nome, telefone, usuario_wa, anuncio) values (${n.clinica_id}, ${n.id}, ${usuario ?? telefone!}, ${nome}, ${telefone}, ${usuario}, ${anuncio})
      on conflict (numero_id, chave) do update set nome = conversas.nome returning id`;
    existentes.push({ id: c.id, nome, telefone, usuario_wa: usuario });
    saida.push([c.id, ms]);
  }
  return saida;
}

/** Edição e exclusão feitas por qualquer um dos lados. */
async function corrigir(t: TransactionSql, n: Numero, e: Evento) {
  const textos = new Map(e.editadas.map((x) => [x.wamid, x.texto]));
  const apagadas = new Set(e.apagadas);
  const alvo = [...textos.keys(), ...apagadas];
  if (!alvo.length) return;
  const ids = await t<{ id: string }[]>`select distinct c.id from conversas c join mensagens m on m.conversa_id = c.id where c.numero_id = ${n.id} and m.wamid = any(${alvo})`;
  await refazer(t, n, ids.map((x) => x.id), (_, antes) => antes.filter((m) => !apagadas.has(m.wamid!)).map((m) => ({ ...m, texto: textos.get(m.wamid!) ?? m.texto })));
}

/** Regrava as mensagens das conversas na ordem certa e acerta os episódios com elas. */
async function refazer(t: TransactionSql, n: Numero, ids: string[], mudar: (id: string, antes: Guardada[]) => Guardada[]) {
  if (!ids.length) return;
  const mensagens = await t<(Guardada & { conversa_id: string })[]>`select conversa_id, wamid, de, em, texto, automatica from mensagens where conversa_id = any(${ids}::uuid[]) order by conversa_id, ordem`;
  const gravados = await t<{ id: string; conversa_id: string; inicio: Date; ultima_em: Date }[]>`select id, conversa_id, inicio, ultima_em from episodios where conversa_id = any(${ids}::uuid[]) order by inicio`;
  const linhas = [];
  const episodios = [];
  const mover: { id: string; inicio: Date }[] = [];
  const tirar: string[] = [];
  const andaram: string[] = [];
  for (const id of ids) {
    const antes = mensagens.filter((m) => m.conversa_id === id).map(({ wamid, de, em, texto, automatica }) => ({ wamid, de, em, texto, automatica }));
    const atuais = mudar(id, antes);
    if (atuais.length !== antes.length || atuais.some((m, i) => m.texto !== antes[i].texto)) andaram.push(id);
    linhas.push(...atuais.map((m, ordem) => ({ conversa_id: id, ordem, wamid: m.wamid, de: m.de, em: m.em, texto: m.texto, automatica: m.automatica ?? false })));
    const acerto = acertarEpisodios(gravados.filter((g) => g.conversa_id === id), atuais);
    mover.push(...acerto.mover);
    tirar.push(...acerto.tirar);
    for (const b of separarEpisodios(atuais)) episodios.push({ clinica_id: n.clinica_id, conversa_id: id, inicio: b[0].em, primeira_resposta_em: primeiraResposta(b), ultima_em: b[b.length - 1].em, ultima_de: ultimaDe(b), mensagens: b.length });
  }
  await t`delete from mensagens where conversa_id = any(${ids}::uuid[])`;
  for (let i = 0; i < linhas.length; i += 2000) await t`insert into mensagens ${sql(linhas.slice(i, i + 2000))}`;
  if (tirar.length) await t`delete from episodios where id = any(${tirar}::uuid[])`;
  for (const m of mover) await t`update episodios set inicio = ${m.inicio} where id = ${m.id}`;
  for (let i = 0; i < episodios.length; i += 2000) {
    await t`insert into episodios ${sql(episodios.slice(i, i + 2000))} on conflict (conversa_id, inicio) do update set
      primeira_resposta_em = excluded.primeira_resposta_em, ultima_em = excluded.ultima_em, ultima_de = excluded.ultima_de, mensagens = excluded.mensagens`;
  }
  if (andaram.length) await esquecerProntas(t, n.clinica_id, andaram);
}

/**
 * Com tudo recebido e a fila vazia, acha as respostas automáticas e libera a análise. Devolve se fechou agora.
 * Espera um minuto sem pedaço novo, porque o que marca 100% pode chegar antes de outros.
 */
async function fecharHistorico(t: TransactionSql, n: Numero) {
  if (n.historico !== "recebendo" || n.total !== 100 || n.recebidas < 100 || Date.now() - n.historico_em!.getTime() < ASSENTAR) return false;
  const ids = (await t<{ id: string }[]>`select id from conversas where numero_id = ${n.id}`).map((c) => c.id);
  const mensagens = await t<{ conversa_id: string; de: Mensagem["de"]; em: Date; texto: string }[]>`select conversa_id, de, em, texto from mensagens where conversa_id = any(${ids}::uuid[]) order by conversa_id, ordem`;
  const automaticos = [...textosAutomaticos([...Map.groupBy(mensagens, (m) => m.conversa_id).values()].map((ms) => ms.map((m) => ({ ...m, em: m.em.getTime() }))))];
  if (automaticos.length) {
    const marcar = (_: string, antes: Guardada[]) => antes.map((m) => ({ ...m, automatica: m.automatica || (m.de === "clinica" && automaticos.includes(m.texto)) }));
    for (let i = 0; i < ids.length; i += 200) await refazer(t, n, ids.slice(i, i + 200), marcar);
  }
  await t`delete from agenda where numero_id = ${n.id}`;
  await t`
    update numeros set historico = 'completo', ate = now(), automaticos = ${automaticos}, total = x.n, recebidas = x.n
    from (select count(*)::int as n from conversas where numero_id = ${n.id}) x where id = ${n.id}`;
  return true;
}
