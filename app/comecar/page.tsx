import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sql } from "@/lib/banco.ts";
import { usuarioAtual } from "@/lib/sessao.ts";
import type { Clinica } from "@/lib/tipos.ts";
import { Passos } from "./Passos";

export const metadata: Metadata = { title: "Primeiro acesso" };

export default async function Comecar() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  const [c] = await sql<Clinica[]>`select c.* from membros m join clinicas c on c.id = m.clinica_id where m.usuario_id = ${u.id} order by m.criado_em desc limit 1`;
  if (c && c.passo >= 5) redirect("/inicio");
  if (!c && !u.admin) {
    const [agencia] = await sql`select 1 from agencias where email = ${u.email}`;
    if (agencia) redirect("/agencia");
  }
  return (
    <Passos
      passo={Math.min(c?.passo ?? 0, 2)}
      sobre={{ nome: c?.nome ?? "", cnpj: c?.cnpj ?? "", cidade: c?.cidade ?? "", especialidade: c?.especialidade ?? "Oftalmologia" }}
      iaLigada={!!process.env.ANTHROPIC_API_KEY}
    />
  );
}
