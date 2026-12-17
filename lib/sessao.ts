import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "./banco.ts";
import { novoToken, resumo } from "./senha.ts";
import type { Clinica, Papel, Usuario } from "./tipos.ts";

const COOKIE = "relit";
const DIAS = 30;

function aparelho(agente: string) {
  if (/iPhone/.test(agente)) return "iPhone";
  if (/iPad/.test(agente)) return "iPad";
  if (/Android/.test(agente)) return "Android";
  if (/Macintosh/.test(agente)) return "Mac";
  if (/Windows/.test(agente)) return "Computador com Windows";
  return "Outro computador";
}

export async function abrirSessao(usuarioId: string) {
  const token = novoToken();
  await sql`insert into sessoes (token_hash, usuario_id, aparelho) values (${resumo(token)}, ${usuarioId}, ${aparelho((await headers()).get("user-agent") ?? "")})`;
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DIAS * 86400 });
}

export async function fecharSessao() {
  const jarra = await cookies();
  const token = jarra.get(COOKIE)?.value;
  if (token) await sql`delete from sessoes where token_hash = ${resumo(token)}`;
  jarra.delete(COOKIE);
}

/** Encerra as outras sessões do usuário e mantém a deste aparelho. */
export async function fecharOutras(usuarioId: string) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  await sql`delete from sessoes where usuario_id = ${usuarioId} and token_hash <> ${resumo(token)}`;
}

export async function outrosAparelhos(usuarioId: string) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  return sql<{ aparelho: string; vista_em: Date }[]>`
    select aparelho, vista_em from sessoes where usuario_id = ${usuarioId} and token_hash <> ${resumo(token)} order by vista_em desc`;
}

export type Acesso = { usuario: Usuario & { admin: boolean }; clinica: Clinica; papel: Papel };

const lerSessao = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [linha] = await sql<{ usuario: Usuario["id"]; vista_em: Date }[]>`
    select usuario_id as usuario, vista_em from sessoes where token_hash = ${resumo(token)} and criada_em > now() - ${`${DIAS} days`}::interval`;
  if (!linha) return null;
  if (Date.now() - linha.vista_em.getTime() > 10 * 60_000) await sql`update sessoes set vista_em = now() where token_hash = ${resumo(token)}`;
  const [usuario] = await sql<(Usuario & { admin: boolean })[]>`
    select u.*, coalesce(a.admin, false) as admin from usuarios u left join autorizados a on a.email = u.email where u.id = ${linha.usuario}`;
  return usuario ?? null;
});

export const usuarioAtual = lerSessao;

/** Quem está logado e a clínica dele. Sem sessão vai para a entrada; sem clínica, para o primeiro acesso. */
export const acesso = cache(async (): Promise<Acesso> => {
  const usuario = await lerSessao();
  if (!usuario) redirect("/entrar");
  const [clinica] = await sql<(Clinica & { papel: Papel })[]>`
    select c.*, m.papel from membros m join clinicas c on c.id = m.clinica_id where m.usuario_id = ${usuario.id} order by m.criado_em desc limit 1`;
  if (!clinica) redirect("/comecar");
  return { usuario, clinica, papel: clinica.papel };
});

/** Como `acesso`, mas só para a gestão. A recepção volta para a lista dela. */
export async function acessoGestao() {
  const a = await acesso();
  if (a.papel !== "gestao") redirect("/recepcao");
  return a;
}

/** Administrador do ambiente de teste. Para os outros a página não existe. */
export async function ehAdmin() {
  return (await lerSessao())?.admin ?? false;
}
