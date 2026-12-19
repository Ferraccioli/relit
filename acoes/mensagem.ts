"use server";
import { redirect } from "next/navigation";
import { sql } from "@/lib/banco.ts";
import { escreverPronta } from "@/lib/pronta.ts";
import { acesso } from "@/lib/sessao.ts";
import { acompanhando } from "@/lib/sincronia.ts";
import { saudacao } from "@/lib/tempo.ts";

/** Escreve a mensagem pronta de um paciente. Vale para quem tem o acompanhamento ou comprou o diagnóstico em que ele aparece. */
export async function gerarMensagem(episodioId: string): Promise<string | null> {
  const { clinica } = await acesso();
  if (!acompanhando(clinica)) {
    const [pago] = await sql`select 1 from diagnosticos where clinica_id = ${clinica.id} and tipo = 'completo' and ${episodioId}::uuid = any(episodios)`;
    if (!pago) redirect("/inicio");
  }
  return (await escreverPronta(clinica, episodioId))?.replace("{oi}", saudacao(new Date())) ?? null;
}
