import type { Metadata } from "next";
import { sql } from "@/lib/banco.ts";
import { resumo } from "@/lib/senha.ts";
import { Centro } from "../../../Metades";
import { Vencido } from "../../../Vencido";
import { FormNova } from "./FormNova";

export const metadata: Metadata = { title: "Criar senha nova" };

export default async function NovaSenha({ params }: PageProps<"/nova-senha/[token]">) {
  const { token } = await params;
  const [l] = await sql<{ email: string; vale: boolean }[]>`select email, usado_em is null and expira_em > now() as vale from links where token_hash = ${resumo(token)} and tipo = 'senha'`;
  return (
    <Centro largura={480}>
      {/* O formulário fica montado depois de salvar, para mostrar a confirmação. */}
      {l ? <FormNova token={token} email={l.email} vale={l.vale} /> : <Vencido />}
    </Centro>
  );
}
