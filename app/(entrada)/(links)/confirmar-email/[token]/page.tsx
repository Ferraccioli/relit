import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { confirmarEmail } from "@/acoes/conta";
import { sql } from "@/lib/banco.ts";
import { resumo } from "@/lib/senha.ts";
import { Centro } from "../../../Metades";
import { Vencido } from "../../../Vencido";

export const metadata: Metadata = { title: "Confirmar e-mail" };

export default async function ConfirmarEmail({ params }: PageProps<"/confirmar-email/[token]">) {
  const { token } = await params;
  const [l] = await sql<{ email: string }[]>`
    select email from links l where token_hash = ${resumo(token)} and tipo = 'email' and usado_em is null and expira_em > now() and not exists (select 1 from usuarios u where u.email = l.email)`;
  if (!l)
    return (
      <Centro>
        <Vencido texto="Peça outro link em Minha conta." para="/config/conta" botao="Abrir Minha conta" />
      </Centro>
    );
  return (
    <Centro>
      <form
        className="col"
        style={{ gap: 28 }}
        action={async () => {
          "use server";
          await confirmarEmail(token);
          redirect("/config/conta");
        }}
      >
        <div className="col" style={{ gap: 10 }}>
          <h1 className="h2">Confirme seu e-mail</h1>
          <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>Você passa a entrar no Relit com {l.email}.</span>
        </div>
        <button className="btn" style={{ width: "100%" }}>Confirmar e-mail</button>
      </form>
    </Centro>
  );
}
