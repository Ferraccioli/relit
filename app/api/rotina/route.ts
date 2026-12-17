import { sql } from "@/lib/banco.ts";
import { enviar, origem } from "@/lib/correio.ts";
import { faixa } from "@/lib/dinheiro.ts";
import { contarLista, mesEmTexto, numerosDoInicio, relatorioDoMes } from "@/lib/painel.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { acompanhando, lerClinica, lerServicos } from "@/lib/sincronia.ts";
import { duracao, inicioDoMes, nomeDoMes, partes } from "@/lib/tempo.ts";
import type { Clinica } from "@/lib/tipos.ts";

export const maxDuration = 300;

/** Roda todo dia às 8h de Brasília pela Vercel: atualiza cada clínica, manda os avisos do dia e apaga o que venceu. */
export async function GET(pedido: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || pedido.headers.get("authorization") !== `Bearer ${segredo}`) return new Response(null, { status: 401 });
  await apagarVencidos();
  const clinicas = await sql<{ id: string }[]>`select id from clinicas where passo = 5`;
  let falhas = 0;
  for (const { id } of clinicas) {
    try {
      await trabalhar(id, 0);
      await avisar(await lerClinica(id), new Date());
    } catch (erro) {
      falhas++;
      console.error("rotina falhou", id, erro);
    }
  }
  return Response.json({ clinicas: clinicas.length, falhas });
}

const emails = async (c: Clinica, papel: "gestao" | "recepcao") =>
  (await sql<{ email: string }[]>`select u.email from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${c.id} and m.papel = ${papel}`).map((x) => x.email);

async function avisar(c: Clinica, agora: Date) {
  if (!acompanhando(c, agora)) return;
  const base = await origem();
  const hoje = partes(agora);
  const servicos = await lerServicos(c.id);
  if (c.avisos.lista.email) {
    const n = await contarLista(c.id);
    if (n) for (const para of await emails(c, "recepcao")) await enviar({ para, assunto: "A lista de hoje chegou", corpo: n === 1 ? "1 paciente espera retorno." : `${n} pacientes esperam retorno.`, link: `${base}/recepcao`, botao: "Abrir a lista" });
  }
  if (c.avisos.semana.email && hoje.semana === 1) {
    const { semana, mes } = await numerosDoInicio(c, servicos, agora);
    const corpo = [`${semana.novas} conversas novas nos últimos 7 dias, ${semana.agendaram} viraram agendamento.`, `Primeira resposta no horário: ${duracao(semana.resposta.dentro)}. Fora do horário: ${duracao(semana.resposta.fora)}.`, ...(mes.valor.linhas.length ? [`Pode entrar com quem parou neste mês: ${faixa(mes.valor.total)}.`] : [])].join("\n");
    for (const para of await emails(c, "gestao")) await enviar({ para, assunto: `A semana da ${c.nome}`, corpo, link: `${base}/inicio`, botao: "Abrir o Início" });
  }
  const passado = inicioDoMes(agora, -1);
  if (c.avisos.mes.email && hoje.dia === 1 && c.assinada_em && inicioDoMes(c.assinada_em) <= passado) {
    const corpo = mesEmTexto(await relatorioDoMes(c, servicos, passado));
    const assunto = `${c.nome}: relatório de ${nomeDoMes(passado)}`;
    for (const para of await emails(c, "gestao")) await enviar({ para, assunto, corpo, link: `${base}/relatorios`, botao: "Abrir o relatório" });
    if (c.agencia_ativa && c.agencia_email) await enviar({ para: c.agencia_email, assunto, corpo });
  }
}

/** Mensagens somem 14 dias depois do diagnóstico grátis; tudo some 30 dias depois do fim de uma assinatura cancelada. */
async function apagarVencidos() {
  await sql`
    delete from mensagens m using conversas c, clinicas k where c.id = m.conversa_id and k.id = c.clinica_id and k.plano = 'gratis'
      and exists (select 1 from diagnosticos d where d.clinica_id = k.id and d.pronto_em < now() - interval '14 days')`;
  const fim = await sql<{ id: string }[]>`
    update clinicas set passo = 4, assinada_em = null, cancelamento = null, listas_ate = null
    where cancelamento is not null and plano <> 'acompanhamento' and vale_ate < now() - interval '30 days' returning id`;
  for (const { id } of fim) {
    await sql`delete from numeros where clinica_id = ${id}`;
    await sql`delete from diagnosticos where clinica_id = ${id}`;
  }
  await sql`delete from links where expira_em < now() - interval '7 days'`;
  await sql`delete from emails where criado_em < now() - interval '30 days'`;
}
