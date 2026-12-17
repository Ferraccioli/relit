"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/banco.ts";
import { acesso } from "@/lib/sessao.ts";
import { acompanhando } from "@/lib/sincronia.ts";

async function daLista() {
  const a = await acesso();
  if (!acompanhando(a.clinica)) redirect("/inicio");
  return a;
}

/** Tira o paciente da lista: `mandado` quando a retomada foi enviada, `fora` quando não é para retomar. */
export async function resolver(itemId: string, como: "mandado" | "fora", mensagem?: string) {
  const { clinica, usuario } = await daLista();
  if (como !== "mandado" && como !== "fora") return;
  await sql`
    update itens set estado = ${como}, feito_em = now(), feito_por = ${usuario.id}, mensagem = coalesce(${mensagem?.slice(0, 4000) ?? null}, mensagem)
    where id = ${itemId} and clinica_id = ${clinica.id} and estado = 'aberto'`;
  revalidatePath("/", "layout");
}

export async function devolver(itemId: string) {
  const { clinica } = await daLista();
  await sql`update itens set estado = 'aberto', feito_em = null, feito_por = null, desfecho = null, razao = null, desfecho_em = null where id = ${itemId} and clinica_id = ${clinica.id}`;
  revalidatePath("/", "layout");
}

/** Como terminou a conversa de quem foi retomado. Sem desfecho, volta a ficar pendente. */
export async function marcarDesfecho(itemId: string, desfecho: "agendou" | "nao" | "andamento" | null, razao: string | null = null) {
  const { clinica } = await daLista();
  if (desfecho !== null && !["agendou", "nao", "andamento"].includes(desfecho)) return;
  await sql`
    update itens set desfecho = ${desfecho}, razao = ${desfecho === "nao" ? (razao?.slice(0, 60) ?? null) : null}, desfecho_em = ${desfecho ? new Date() : null}
    where id = ${itemId} and clinica_id = ${clinica.id} and estado = 'mandado'`;
  revalidatePath("/inicio");
}
