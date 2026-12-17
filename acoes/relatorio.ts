"use server";
import { enviar } from "@/lib/correio.ts";
import { mesEmTexto, mesesComRelatorio, relatorioDoMes } from "@/lib/painel.ts";
import { acessoGestao } from "@/lib/sessao.ts";
import { lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, nomeDoMes } from "@/lib/tempo.ts";

/** Manda o resumo do mês para a agência. Vão só os números da clínica. */
export async function enviarRelatorio(chave: string) {
  const { clinica: c } = await acessoGestao();
  const mes = mesesComRelatorio(c, new Date()).find((m) => chaveDia(m).startsWith(chave));
  if (!mes || !c.agencia_ativa || !c.agencia_email) return;
  const r = await relatorioDoMes(c, await lerServicos(c.id), mes);
  await enviar({ para: c.agencia_email, assunto: `${c.nome}: relatório de ${nomeDoMes(mes)}`, corpo: mesEmTexto(r) });
}
