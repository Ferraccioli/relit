"use server";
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
