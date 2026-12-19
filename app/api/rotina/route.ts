import { sql } from "@/lib/banco.ts";
import { enviar, origem } from "@/lib/correio.ts";
import { faixa } from "@/lib/dinheiro.ts";
import { lembreteDe, mesEmTexto, numerosDoInicio, relatorioDoMes } from "@/lib/painel.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { agenciaDa } from "@/lib/agencia.ts";
import { acompanhando, lerClinica, lerServicos, notificar, usoDoMes } from "@/lib/sincronia.ts";
import { DIA, chaveDia, duracao, inicioDoMes, nomeDoMes, partes, semanaDe } from "@/lib/tempo.ts";
import { type Clinica, LIMITE } from "@/lib/tipos.ts";

export const maxDuration = 300;

/** Roda todo dia às 8h de Brasília pela Vercel: anda a cobrança, manda os resumos e apaga o que venceu. A análise só roda quando alguém pede. */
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

const emails = async (c: Clinica, papel: "gestao" | "recepcao" | null) =>
  (await sql<{ email: string }[]>`select u.email from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${c.id} and (${papel}::text is null or m.papel = ${papel})`).map((x) => x.email);

/** Ninguém pede análise há dias e chegaram conversas: avisa quem o lembrete diz, na tela e por e-mail. */
async function lembrar(c: Clinica, agora: Date, base: string) {
  const papel = c.lembrete.para === "todos" ? null : c.lembrete.para;
  const l = await lembreteDe(c, papel ?? "gestao", agora);
  if (!l) return;
  const titulo = `Faz ${l.dias === 1 ? "1 dia útil" : `${l.dias} dias úteis`} que ninguém pede uma análise`;
  const corpo = `${l.novas === 1 ? "Chegou 1 conversa nova" : `Chegaram ${l.novas.toLocaleString("pt-BR")} conversas novas`} desde ${semanaDe(l.desde)}. Peça uma análise para ver quem retomar.`;
  await notificar(c.id, papel, titulo, "/recepcao");
  for (const para of await emails(c, papel)) await enviar({ para, assunto: `${c.nome}: ${titulo.toLowerCase()}`, corpo, link: `${base}/recepcao`, botao: "Pedir a análise" });
}

/** Avisa a gestão uma vez quando o mês chega a 80% e outra a 100% das conversas do plano. */
async function avisarUso(c: Clinica, agora: Date, base: string) {
  if (c.plano !== "acompanhamento") return;
  const uso = await usoDoMes(c.id, agora);
  const nivel = uso >= LIMITE.mes ? 100 : uso >= LIMITE.mes * 0.8 ? 80 : 0;
  const mes = chaveDia(agora).slice(0, 7);
  const [mesAvisado, nivelAvisado] = (c.uso_avisado ?? ":0").split(":");
  if (!nivel || (mesAvisado === mes && Number(nivelAvisado) >= nivel)) return;
  await sql`update clinicas set uso_avisado = ${`${mes}:${nivel}`} where id = ${c.id}`;
  const texto = nivel === 100 ? `As ${LIMITE.mes.toLocaleString("pt-BR")} conversas do mês acabaram` : `${uso.toLocaleString("pt-BR")} de ${LIMITE.mes.toLocaleString("pt-BR")} conversas usadas neste mês`;
  if (c.avisos.uso?.tela) await notificar(c.id, "gestao", texto, "/plano");
  if (c.avisos.uso?.email) {
    const corpo = nivel === 100 ? "As conversas novas deste mês ficam sem análise até o dia 1º." : "Ao chegar em 100%, as conversas novas ficam sem análise até o dia 1º.";
    for (const para of await emails(c, "gestao")) await enviar({ para, assunto: `${c.nome}: ${texto.toLowerCase()}`, corpo, link: `${base}/plano`, botao: "Ver o uso" });
  }
}

async function avisar(c: Clinica, agora: Date) {
  if (!acompanhando(c, agora)) return;
  const base = await origem();
  const hoje = partes(agora);
  const servicos = await lerServicos(c.id);
  await lembrar(c, agora, base);
  await avisarUso(c, agora, base);
  if (c.avisos.semana.tela && hoje.semana === 1) await notificar(c.id, "gestao", "O resumo da semana saiu", "/inicio");
  if (c.avisos.semana.email && hoje.semana === 1) {
    const { semana, mes } = await numerosDoInicio(c, servicos, agora);
    const semAnalise = !c.analisada_em || agora.getTime() - c.analisada_em.getTime() > 7 * DIA;
    const corpo = semAnalise ? "Ninguém pediu uma análise nesta semana. Peça uma para ver quem retomar." : [`${semana.novas} conversas novas nos últimos 7 dias, ${semana.agendaram} viraram agendamento.`, `Primeira resposta no horário: ${duracao(semana.resposta.dentro)}. Fora do horário: ${duracao(semana.resposta.fora)}.`, ...(mes.valor.linhas.length ? [`Receita a recuperar neste mês: ${faixa(mes.valor.total)}.`] : [])].join("\n");
    for (const para of await emails(c, "gestao")) await enviar({ para, assunto: `A semana da ${c.nome}`, corpo, link: `${base}/inicio`, botao: "Abrir o Início" });
  }
  const passado = inicioDoMes(agora, -1);
  if (hoje.dia !== 1 || !c.assinada_em || inicioDoMes(c.assinada_em) > passado) return;
  if (c.avisos.mes.tela) await notificar(c.id, "gestao", `O relatório de ${nomeDoMes(passado)} saiu`, "/relatorios");
  if (c.avisos.mes.email) {
    const corpo = mesEmTexto(await relatorioDoMes(c, servicos, passado, agora));
    const assunto = `${c.nome}: relatório de ${nomeDoMes(passado)}`;
    for (const para of await emails(c, "gestao")) await enviar({ para, assunto, corpo, link: `${base}/relatorios`, botao: "Abrir o relatório" });
    const agencia = await agenciaDa(c);
    if (agencia) await enviar({ para: agencia.email, assunto, corpo, link: `${base}/agencia`, botao: "Abrir minhas clínicas" });
  }
}

/** Mensagens somem 14 dias depois do diagnóstico grátis; tudo some 30 dias depois do fim de uma assinatura cancelada. */
async function apagarVencidos() {
  await sql`
    delete from mensagens m using conversas c, clinicas k where c.id = m.conversa_id and k.id = c.clinica_id and k.plano = 'gratis'
      and exists (select 1 from diagnosticos d where d.clinica_id = k.id and d.pronto_em < now() - interval '14 days')`;
  const fim = await sql<{ id: string }[]>`
    update clinicas set passo = 4, assinada_em = null, cancelamento = null, analisada_em = null, analise_pedida_em = null
    where cancelamento is not null and plano <> 'acompanhamento' and vale_ate < now() - interval '30 days' returning id`;
  for (const { id } of fim) {
    await sql`delete from numeros where clinica_id = ${id}`;
    await sql`delete from diagnosticos where clinica_id = ${id}`;
  }
  await sql`delete from recebidos where criado_em < now() - interval '7 days'`;
  await sql`delete from notificacoes where criada_em < now() - interval '30 days'`;
  await sql`delete from links where expira_em < now() - interval '7 days'`;
  await sql`delete from emails where criado_em < now() - interval '30 days'`;
}
