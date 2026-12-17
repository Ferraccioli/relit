import "server-only";
import { json, sql } from "./banco.ts";
import { enviar } from "./correio.ts";
import { preco } from "./dinheiro.ts";
import { conversasDoDia, type Cenario, type ConversaFicticia, type Leitura } from "./gerador.ts";
import { iaLigada, lerComIa } from "./ia.ts";
import { type Analise, type Episodio, type Expediente, type Mensagem, type Servico, paradoSemMarcar, primeiraResposta, separarEpisodios, situacao, ultimaLista } from "./motor.ts";
import { DIA, inicioDoDia, inicioDoMes } from "./tempo.ts";
import { type Clinica, type Numero, DIAS_SEM_ABRIR, LIMITE } from "./tipos.ts";

/** Dias para trás em que uma conversa simulada ainda pode receber mensagem. */
const CAUDA = 9;
const POR_LISTA = 20;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function lerClinica(id: string) {
  const [clinica] = await sql<Clinica[]>`select * from clinicas where id = ${id}`;
  return clinica;
}
export const lerServicos = (clinicaId: string) => sql<Servico[]>`select id, nome, preco from servicos where clinica_id = ${clinicaId} order by ordem`;
export const lerNumeros = (clinicaId: string) => sql<Numero[]>`select * from numeros where clinica_id = ${clinicaId} order by conectado_em`;
export const expediente = (c: Clinica): Expediente => ({ horario: c.horario, especiais: c.especiais });

/** A recepção recebe lista enquanto o acompanhamento vale: ativo, recusado há pouco ou cancelado com período pago. */
export function acompanhando(c: Clinica, agora = new Date()) {
  if (c.plano !== "acompanhamento") return false;
  if (c.assinatura === "cancelada") return !!c.vale_ate && c.vale_ate > agora;
  return c.assinatura === "ativa" || c.assinatura === "recusada";
}

export function cenarioDa(c: Clinica, servicos: Servico[]): Cenario {
  const valor = (r: RegExp, padrao: number) => preco(servicos.find((s) => r.test(s.nome))?.preco ?? padrao);
  return {
    clinica: c.nome,
    endereco: c.endereco || "frente ao shopping",
    precos: { pterigio: valor(/pter/i, 2500), catarata: valor(/catar/i, 4000), consulta: valor(/consult/i, 170) },
    expediente: expediente(c),
  };
}

const primeiroDia = (n: Numero) => inicioDoDia(n.conectado_em, n.sem_historico_em ? 0 : -n.historico_dias);

export async function receberHistorico(n: Numero, c: Cenario, ritmo: number, renovar: () => Promise<unknown>) {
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
    await renovar();
    if (ritmo) await espera(ritmo);
  }
  await sql`update numeros set historico = 'completo', ate = ${n.conectado_em} where id = ${n.id}`;
}

/** Corta a conversa no instante `t`: o que ainda não aconteceu fica de fora. */
export const ate = (c: ConversaFicticia, t: Date): ConversaFicticia => ({ ...c, mensagens: c.mensagens.filter((m) => m.em <= t) });

export async function receberNovas(n: Numero, c: Cenario, agora: Date) {
  const inicio = new Date(Math.max(primeiroDia(n).getTime(), inicioDoDia(n.ate ?? n.conectado_em, -CAUDA).getTime()));
  const novas: ConversaFicticia[] = [];
  for (let d = inicio; d <= agora; d = inicioDoDia(d, 1)) {
    for (const x of conversasDoDia(n.semente, d, c)) {
      if (n.sem_historico_em && x.mensagens[0].em < n.conectado_em) continue;
      const visivel = ate(x, agora);
      if (visivel.mensagens.some((m) => !n.ate || m.em > n.ate)) novas.push(visivel);
    }
  }
  await gravarConversas(n, novas);
  await sql`update numeros set ate = ${agora} where id = ${n.id}`;
}

type Entrada = { chave: string; nome: string; telefone?: string | null; mensagens: (Mensagem & { leitura?: Leitura })[] };

/** Grava conversas e mensagens que ainda não existem e refaz os episódios das conversas tocadas. */
export async function gravarConversas(n: Pick<Numero, "id" | "clinica_id">, conversas: Entrada[]) {
  for (let i = 0; i < conversas.length; i += 200) {
    const bloco = conversas.slice(i, i + 200);
    const linhas = bloco.map((c) => ({ clinica_id: n.clinica_id, numero_id: n.id, chave: c.chave, nome: c.nome, telefone: c.telefone ?? null, roteiro: c.mensagens[0]?.leitura ? json(c.mensagens.map((m) => m.leitura)) : null }));
    if (!linhas.length) return;
    const gravadas = await sql<{ id: string; chave: string }[]>`
      insert into conversas ${sql(linhas)} on conflict (numero_id, chave) do update set roteiro = excluded.roteiro, nome = excluded.nome returning id, chave`;
    const idDe = new Map(gravadas.map((g) => [g.chave, g.id]));
    const mensagens = bloco.flatMap((c) => c.mensagens.map((m, ordem) => ({ conversa_id: idDe.get(c.chave)!, ordem, de: m.de, em: m.em, texto: m.texto, automatica: m.automatica ?? false })));
    for (let j = 0; j < mensagens.length; j += 2000) await sql`insert into mensagens ${sql(mensagens.slice(j, j + 2000))} on conflict do nothing`;
    const episodios = bloco.flatMap((c) =>
      separarEpisodios(c.mensagens).map((e) => ({ clinica_id: n.clinica_id, conversa_id: idDe.get(c.chave)!, inicio: e[0].em, primeira_resposta_em: primeiraResposta(e), ultima_em: e[e.length - 1].em, ultima_de: e[e.length - 1].de, mensagens: e.length })),
    );
    if (episodios.length) {
      await sql`insert into episodios ${sql(episodios)} on conflict (conversa_id, inicio) do update set
        primeira_resposta_em = excluded.primeira_resposta_em, ultima_em = excluded.ultima_em, ultima_de = excluded.ultima_de, mensagens = excluded.mensagens`;
    }
  }
}

/** Lê os episódios que mudaram desde a última leitura. Conversa fictícia sem IA ligada usa a leitura que veio com ela. */
export async function lerEpisodios(ids: string[], clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  const alvo = await sql<{ id: string; conversa_id: string; inicio: Date; ultima_em: Date; nome: string; roteiro: Leitura[] | null; demo: boolean }[]>`
    select e.id, e.conversa_id, e.inicio, e.ultima_em, c.nome, c.roteiro, n.semente like 'demo-%' as demo
    from episodios e join conversas c on c.id = e.conversa_id join numeros n on n.id = c.numero_id
    where e.id = any(${ids}::uuid[]) and e.analisadas < e.mensagens order by e.inicio desc`;
  const comIa = alvo.filter((e) => iaLigada() && !e.demo);
  const prontas = alvo.filter((e) => !comIa.includes(e) && e.roteiro);
  if (prontas.length) {
    const servicoDe = (assunto: Leitura["assunto"]) => {
      const r = { "pterígio": /pter/i, catarata: /catar/i, consulta: /consult/i };
      return assunto ? (servicos.find((s) => r[assunto].test(s.nome))?.id ?? null) : null;
    };
    const linhas = prontas.map((e) => {
      const { assunto, ...analise } = e.roteiro![e.roteiro!.length - 1];
      return { id: e.id, analise, servico_id: servicoDe(assunto) };
    });
    for (let i = 0; i < linhas.length; i += 200) await gravarLeituras(linhas.slice(i, i + 200));
  }
  let falhas = 0;
  const fila = [...comIa];
  const atendentes = [clinica.nome];
  const operario = async () => {
    for (let e = fila.shift(); e; e = fila.shift()) {
      const mensagens = await sql<Mensagem[]>`select de, em, texto, automatica from mensagens where conversa_id = ${e.conversa_id} and em between ${e.inicio} and ${e.ultima_em} order by ordem`;
      try {
        const r = await lerComIa({ contato: e.nome, atendentes, mensagens }, clinica, servicos, new Date());
        await gravarLeituras([{ id: e.id, ...r }]);
      } catch (erro) {
        falhas++;
        console.error("leitura falhou", e.id, erro instanceof Error ? erro.message : erro);
      }
      await renovar();
    }
  };
  await Promise.all(Array.from({ length: 8 }, operario));
  return { falhas, semLeitura: alvo.length - comIa.length - prontas.length };
}

async function gravarLeituras(linhas: { id: string; analise: Analise; servico_id: string | null }[]) {
  await sql`
    update episodios e set analise = x.analise, servico_id = x.servico_id, analisadas = e.mensagens,
      comercial = (x.analise->>'comercial')::boolean, agendou = (x.analise->>'agendou')::boolean
    from jsonb_to_recordset(${json(linhas)}) as x(id uuid, analise jsonb, servico_id uuid) where e.id = x.id`;
}

export async function fecharDiagnosticos(clinica: Clinica, servicos: Servico[], renovar: () => Promise<unknown>) {
  const [n] = await sql<Numero[]>`select * from numeros where clinica_id = ${clinica.id} order by conectado_em limit 1`;
  if (!n || n.historico === "recebendo" || n.historico === "parado" || (n.historico === "recusado" && !n.sem_historico_em)) return;
  // Sem o histórico, o primeiro diagnóstico espera uma semana de conversas novas.
  if (n.sem_historico_em && Date.now() - n.sem_historico_em.getTime() < 7 * DIA) return;
  const [existe] = await sql`select 1 from diagnosticos where clinica_id = ${clinica.id}`;
  if (!existe) await pedirDiagnostico(clinica.id, "gratis");

  const abertos = await sql<{ id: string; tipo: "gratis" | "completo"; episodios: string[] }[]>`select id, tipo, episodios from diagnosticos where clinica_id = ${clinica.id} and pronto_em is null`;
  for (const d of abertos) {
    // No plano grátis as mensagens somem depois de 14 dias. Sem elas, conversa de arquivo precisa ser enviada de novo.
    const [{ apagadas }] = await sql<{ apagadas: boolean }[]>`select exists (select 1 from episodios e join conversas c on c.id = e.conversa_id where e.id = any(${d.episodios}::uuid[]) and e.analise is null and c.roteiro is null and not exists (select 1 from mensagens m where m.conversa_id = c.id)) as apagadas`;
    if (apagadas) {
      await sql`update diagnosticos set erro = 'apagadas' where id = ${d.id}`;
      continue;
    }
    const { falhas, semLeitura } = await lerEpisodios(d.episodios, clinica, servicos, renovar);
    if (semLeitura || falhas > d.episodios.length * 0.1) {
      await sql`update diagnosticos set erro = ${semLeitura ? "sem-ia" : "falha"} where id = ${d.id}`;
      continue;
    }
    const retrato = await sql<Episodio[]>`select id, conversa_id, inicio, primeira_resposta_em, ultima_em, ultima_de, mensagens, servico_id, comercial, agendou, analise from episodios where id = any(${d.episodios}::uuid[]) order by inicio desc`;
    await sql`update diagnosticos set retrato = ${json(retrato)}, pronto_em = now(), erro = null where id = ${d.id}`;
    const gestores = await sql<{ email: string }[]>`select u.email from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${clinica.id} and m.papel = 'gestao'`;
    for (const g of gestores) await enviar({ para: g.email, assunto: d.tipo === "gratis" ? "Seu diagnóstico está pronto" : "Seu diagnóstico completo está pronto", corpo: `O Relit terminou de ler ${d.episodios.length} conversas da ${clinica.nome}.\nAbra o diagnóstico para ver quanto pode entrar com quem parou.` });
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

/**
 * Coloca na lista quem parou nos últimos 14 dias, às 8h e às 14h, e tira quem já voltou a falar ou marcou.
 * Quem já recebeu a retomada, ou saiu da lista, só volta se escrever de novo.
 */
export async function montarLista(clinica: Clinica, agora: Date) {
  const e = expediente(clinica);
  const abertos = await sql<(Episodio & { item: string })[]>`select ep.*, i.id as item from itens i join episodios ep on ep.id = i.episodio_id where i.clinica_id = ${clinica.id} and i.estado = 'aberto'`;
  const resolvidos = abertos.filter((ep) => !paradoSemMarcar(situacao(ep, agora, e, clinica.janela_min))).map((ep) => ep.item);
  if (resolvidos.length) await sql`delete from itens where id = any(${resolvidos}::uuid[])`;

  const turno = ultimaLista(agora, e);
  if (!turno || (clinica.listas_ate && clinica.listas_ate >= turno)) return;
  const candidatos = await sql<Episodio[]>`
    select ep.* from episodios ep where ep.clinica_id = ${clinica.id} and ep.analise is not null and not ep.agendou and ep.ultima_em > ${inicioDoDia(agora, -14)}
      and not exists (select 1 from itens i where i.episodio_id = ep.id and (i.estado = 'aberto' or i.mensagens = ep.mensagens or ep.ultima_de = 'clinica'))`;
  const aba = { textoErrado: "errados", semResposta: "novos", parou: "parados" } as const;
  const peso = { novos: 0, errados: 1, parados: 2 };
  const novos = candidatos
    .flatMap((ep) => {
      const s = situacao(ep, agora, e, clinica.janela_min);
      return paradoSemMarcar(s) ? [{ ep, aba: aba[s as keyof typeof aba] }] : [];
    })
    .sort((a, b) => peso[a.aba] - peso[b.aba] || b.ep.ultima_em.getTime() - a.ep.ultima_em.getTime())
    .slice(0, POR_LISTA)
    .map(({ ep, aba }) => ({ clinica_id: clinica.id, episodio_id: ep.id, aba, mensagens: ep.mensagens, mensagem: ep.analise!.mensagem, entrou_em: turno }));
  if (novos.length) await sql`insert into itens ${sql(novos)} on conflict do nothing`;
  await sql`update clinicas set listas_ate = ${turno} where id = ${clinica.id}`;
}

/** Dias que faltam para o WhatsApp desligar por ficar sem abrir no celular. */
export const diasParaAbrir = (n: Numero, agora = new Date()) => Math.max(0, DIAS_SEM_ABRIR - Math.floor((agora.getTime() - n.aberto_em.getTime()) / DIA));
