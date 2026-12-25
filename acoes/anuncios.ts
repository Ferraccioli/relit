"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import type { Plataforma } from "@/lib/anuncios.ts";
import { cookieDe, lerGuardadas } from "@/lib/anuncios-contas.ts";
import { acessoGestao } from "@/lib/sessao.ts";

/** Demonstração: conecta ou desconecta só neste navegador. Na integração, vira chamada à API. */
export async function mudarAnuncios(plataforma: Plataforma, conectar: boolean) {
  const { clinica } = await acessoGestao();
  const contas = { ...(await lerGuardadas(clinica.id)), [plataforma]: conectar ? new Date().toISOString() : null };
  (await cookies()).set(cookieDe(clinica.id), JSON.stringify(contas), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 180 });
  revalidatePath("/", "layout");
}
