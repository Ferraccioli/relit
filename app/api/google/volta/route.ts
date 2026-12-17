import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { sql } from "@/lib/banco.ts";
import { origem } from "@/lib/correio.ts";
import { googleLigado } from "@/lib/google.ts";
import { abrirSessao, usuarioAtual } from "@/lib/sessao.ts";

type Perfil = { sub: string; email: string; email_verified: boolean; name?: string };

export async function GET(req: NextRequest) {
  const jarra = await cookies();
  const estado = jarra.get("relit_google")?.value;
  const codigo = req.nextUrl.searchParams.get("code");
  if (!googleLigado() || !codigo || !estado || estado !== req.nextUrl.searchParams.get("state")) redirect("/entrar");
  jarra.delete({ name: "relit_google", path: "/api/google" });

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code: codigo, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${await origem()}/api/google/volta`, grant_type: "authorization_code" }),
  });
  const { access_token } = (await r.json()) as { access_token?: string };
  if (!access_token) redirect("/entrar");
  const g = (await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${access_token}` } })).json()) as Perfil;
  if (!g.sub || !g.email_verified) redirect("/entrar");

  // Já dentro da conta, o pedido é ligar o Google a ela.
  const logado = await usuarioAtual();
  if (logado) {
    await sql`update usuarios set google_sub = ${g.sub} where id = ${logado.id} and not exists (select 1 from usuarios where google_sub = ${g.sub})`;
    redirect("/config/conta");
  }
  const email = g.email.toLowerCase();
  let [u] = await sql<{ id: string }[]>`select id from usuarios where google_sub = ${g.sub}`;
  if (!u) [u] = await sql<{ id: string }[]>`update usuarios set google_sub = ${g.sub} where email = ${email} and google_sub is null returning id`;
  if (!u) [u] = await sql<{ id: string }[]>`insert into usuarios (email, nome, google_sub) select ${email}, ${g.name ?? email.split("@")[0]}, ${g.sub} where exists (select 1 from autorizados where email = ${email}) on conflict do nothing returning id`;
  if (!u) redirect("/criar-conta?sem-acesso=1");
  await abrirSessao(u.id);
  redirect("/inicio");
}
