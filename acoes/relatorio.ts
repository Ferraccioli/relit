"use server";
import { z } from "zod";
import { sql } from "@/lib/banco.ts";
import { agenciaDa } from "@/lib/agencia.ts";
import { enviar, origem } from "@/lib/correio.ts";
import { mesEmTexto, mesesComRelatorio, relatorioDoMes } from "@/lib/painel.ts";
import { acessoGestao } from "@/lib/sessao.ts";
import { lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, nomeDoMes } from "@/lib/tempo.ts";

/** Manda o resumo do mês para a agência. Vão só os números da clínica. */
export async function enviarRelatorio(chave: string) {
  const { clinica: c } = await acessoGestao();
  const agora = new Date();
  const mes = mesesComRelatorio(c, agora).find((m) => chaveDia(m).startsWith(chave));
  const agencia = await agenciaDa(c);
  if (!mes || !agencia) return;
  const r = await relatorioDoMes(c, await lerServicos(c.id), mes, agora);
  await enviar({ para: agencia.email, assunto: `${c.nome}: relatório de ${nomeDoMes(mes)}`, corpo: mesEmTexto(r), link: `${await origem()}/agencia`, botao: "Abrir minhas clínicas" });
}

const Acao = z.enum(["retomar", "preco", "texto"]);

/** Guarda quem cuida de uma ação do plano. `null` tira o responsável. */
export async function escolherResponsavel(acao: string, usuarioId: string | null) {
  const { clinica: c } = await acessoGestao();
  const a = Acao.safeParse(acao);
  if (!a.success) return;
  if (!usuarioId) {
    await sql`delete from responsaveis where clinica_id = ${c.id} and acao = ${a.data}`;
    return;
  }
  const [m] = await sql`select 1 from membros where clinica_id = ${c.id} and usuario_id = ${usuarioId}`;
  if (!m) return;
  await sql`insert into responsaveis (clinica_id, acao, usuario_id) values (${c.id}, ${a.data}, ${usuarioId}) on conflict (clinica_id, acao) do update set usuario_id = excluded.usuario_id`;
}
