import type { Metadata } from "next";
import { sql } from "@/lib/banco.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { Equipe, type Pessoa } from "./Equipe";

export const metadata: Metadata = { title: "Equipe" };

export default async function PaginaEquipe() {
  const { clinica: c, usuario } = await prepararGestao();
  const pessoas = await sql<Pessoa[]>`
    select u.nome, u.email, u.foto, m.papel, false as convite, false as vencido from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${c.id}
    union all
    select '', email, null, papel, true, expira_em < now() from links where clinica_id = ${c.id} and tipo = 'convite' and usado_em is null
    order by convite, nome, email`;
  const primeiroEu = [...pessoas.filter((p) => p.email === usuario.email), ...pessoas.filter((p) => p.email !== usuario.email)];
  return <Equipe eu={usuario.email} pessoas={primeiroEu} agencia={c.agencia_email ? { nome: c.agencia_nome ?? "Agência", ativa: c.agencia_ativa } : null} />;
}
