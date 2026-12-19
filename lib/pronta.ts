import "server-only";
import { json, sql } from "./banco.ts";
import { escreverComIa, iaLigada } from "./ia.ts";
import { mascarar } from "./mascara.ts";
import type { Analise, Mensagem } from "./motor.ts";
import { lerServicos } from "./sincronia.ts";
import type { Clinica } from "./tipos.ts";

/**
 * Mensagem pronta de um paciente, escrita só quando alguém da clínica pede. A primeira fica guardada e vale para a equipe toda,
 * até a conversa andar. Se a IA falhar ou o texto não passar na conferência, volta o modelo das regras, sem guardar, para dar para pedir de novo.
 * Nulo quando não há mais o que retomar.
 */
export async function escreverPronta(clinica: Clinica, episodioId: string): Promise<string | null> {
  const [e] = await sql<{ conversa_id: string; inicio: Date; ultima_em: Date; nome: string; analise: Analise | null }[]>`
    select e.conversa_id, e.inicio, e.ultima_em, c.nome, e.analise from episodios e join conversas c on c.id = e.conversa_id where e.id = ${episodioId} and e.clinica_id = ${clinica.id}`;
  if (!e?.analise?.mensagem) return null;
  if (e.analise.pronta) return e.analise.pronta;
  if (!iaLigada()) return e.analise.mensagem;
  const [mensagens, servicos, pedidos] = await Promise.all([
    sql<Mensagem[]>`select de, em, texto, automatica from mensagens where conversa_id = ${e.conversa_id} and em between ${e.inicio} and ${e.ultima_em} order by ordem`,
    lerServicos(clinica.id),
    pedidosDaRecepcao(clinica.id),
  ]);
  if (!mensagens.length) return e.analise.mensagem;
  try {
    const r = await escreverComIa({ contato: e.nome, atendentes: [], mensagens, analise: e.analise }, clinica, servicos, pedidos, new Date());
    if ("mensagem" in r) {
      await sql`update episodios set analise = analise || ${json({ pronta: r.mensagem })} where id = ${episodioId}`;
      await sql`update itens set mensagem = ${r.mensagem} where episodio_id = ${episodioId} and estado = 'aberto'`;
      return r.mensagem;
    }
    console.warn("mensagem recusada", episodioId, r.recusa);
  } catch (erro) {
    console.error("mensagem falhou", episodioId, erro instanceof Error ? erro.message : erro);
  }
  return e.analise.mensagem;
}

/** O que a recepção escreveu nas últimas mensagens que não serviram, sem dado do paciente. */
async function pedidosDaRecepcao(clinicaId: string) {
  const notas = await sql<{ texto: string; nome: string }[]>`
    select r.texto, c.nome from retornos r join itens i on i.id = r.item_id join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id
    where i.clinica_id = ${clinicaId} and r.nota = 'ruim' and r.texto <> '' order by r.criado_em desc limit 12`;
  return notas.map((n) => mascarar([n.texto], n.nome)[0]);
}
