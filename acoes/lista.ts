"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { sql } from "@/lib/banco.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { acesso } from "@/lib/sessao.ts";
import { acompanhando, podeAnalisar } from "@/lib/sincronia.ts";

async function daLista() {
  const a = await acesso();
  if (!acompanhando(a.clinica)) redirect("/inicio");
  return a;
}

/** Pede a análise das conversas. Um pedido em andamento vale para todos; o segundo não roda de novo. */
export async function analisar() {
  const { clinica, usuario } = await acesso();
  if (!podeAnalisar(clinica)) return;
  await sql`update clinicas set analise_pedida_em = now(), analise_pedida_por = ${usuario.id} where id = ${clinica.id} and analise_pedida_em is null`;
  after(() => trabalhar(clinica.id, 0));
  revalidatePath("/", "layout");
}

export async function marcarLido(itemId: string) {
  const { clinica } = await daLista();
  await sql`update itens set visto_em = now() where id = ${itemId} and clinica_id = ${clinica.id} and visto_em is null`;
}

/** O que a recepção achou da mensagem pronta. Trocar de ideia substitui a nota; sem nota, apaga. */
export async function darRetorno(itemId: string, nota: "boa" | "ruim" | null, texto = "") {
  const { clinica, usuario } = await daLista();
  if (nota === null) await sql`delete from retornos where item_id = ${itemId} and usuario_id = ${usuario.id}`;
  else if (nota === "boa" || nota === "ruim")
    await sql`
      insert into retornos (item_id, usuario_id, nota, texto) select id, ${usuario.id}, ${nota}, ${texto.trim().slice(0, 500)} from itens where id = ${itemId} and clinica_id = ${clinica.id}
      on conflict (item_id, usuario_id) do update set nota = excluded.nota, texto = excluded.texto, criado_em = now()`;
}

/** Marca como vistos os avisos da tela até o de número `id`. */
export async function verAviso(id: string) {
  const { clinica, usuario } = await acesso();
  await sql`update membros set avisos_vistos_em = greatest(avisos_vistos_em, (select criada_em from notificacoes where id = ${id} and clinica_id = ${clinica.id})) where clinica_id = ${clinica.id} and usuario_id = ${usuario.id}`;
}

/** Tira o paciente da lista: `mandado` quando a recepção copiou a mensagem ou abriu no WhatsApp, `fora` quando não é para retomar. */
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
