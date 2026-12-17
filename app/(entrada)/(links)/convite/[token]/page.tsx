import type { Metadata } from "next";
import { Avatar } from "@/components/Avatar";
import { sql } from "@/lib/banco.ts";
import { resumo } from "@/lib/senha.ts";
import type { Papel } from "@/lib/tipos.ts";
import { Centro } from "../../../Metades";
import { Vencido } from "../../../Vencido";
import { FormConvite } from "./FormConvite";

export const metadata: Metadata = { title: "Convite" };

export default async function Convite({ params }: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const [l] = await sql<{ email: string; papel: Papel | null; clinica: string; logo: string | null; quem: string; nome: string | null }[]>`
    select l.email, l.papel, c.nome as clinica, c.logo, coalesce(g.nome, c.nome) as quem, u.nome
    from links l join clinicas c on c.id = l.clinica_id left join usuarios g on g.id = l.usuario_id left join usuarios u on u.email = l.email
    where l.token_hash = ${resumo(token)} and l.tipo in ('convite', 'agencia') and l.usado_em is null and l.expira_em > now()`;
  if (!l)
    return (
      <Centro>
        <Vencido titulo="Este convite venceu" texto="Peça outro convite para quem cuida da clínica." para="/entrar" botao="Ir para a entrada" />
      </Centro>
    );
  return (
    <Centro largura={480}>
      <div className="row" style={{ gap: 14 }}>
        <Avatar nome={l.clinica} foto={l.logo} de="clinica" tam={56} />
        <div className="col" style={{ gap: 2 }}>
          <span className="mut" style={{ fontSize: 14 }}>{l.quem} {l.papel ? "te convidou para" : "compartilhou os números da"}</span>
          <span style={{ fontSize: 20, fontWeight: 500 }}>{l.clinica}</span>
        </div>
      </div>
      <FormConvite token={token} email={l.email} papel={l.papel} nome={l.nome} />
    </Centro>
  );
}
