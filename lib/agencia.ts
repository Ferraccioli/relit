import "server-only";
import { redirect } from "next/navigation";
import { sql } from "./banco.ts";
import { usuarioAtual } from "./sessao.ts";
import type { Agencia, Clinica } from "./tipos.ts";

/** Agência com acesso aos números da clínica, ou `undefined` quando não há ou está desligada. */
export async function agenciaDa(c: Clinica) {
  if (!c.agencia_ativa || !c.agencia_id) return undefined;
  const [a] = await sql<Agencia[]>`select id, nome, email from agencias where id = ${c.agencia_id}`;
  return a;
}

/** Quem entra com o e-mail da agência vê as clínicas dela. */
export async function acessoDaAgencia() {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/entrar");
  const [agencia] = await sql<Agencia[]>`select id, nome, email from agencias where email = ${usuario.email}`;
  if (!agencia) redirect("/inicio");
  return { usuario, agencia };
}
