import type { Metadata } from "next";
import { googleLigado } from "@/lib/google.ts";
import { preparar } from "@/lib/rotina.ts";
import { outrosAparelhos } from "@/lib/sessao.ts";
import { diaDoMes, ha } from "@/lib/tempo.ts";
import { FormConta } from "./FormConta";

export const metadata: Metadata = { title: "Minha conta" };

export default async function Conta() {
  const { usuario: u, papel, agora } = await preparar();
  const outros = await outrosAparelhos(u.id);
  return (
    <FormConta
      papel={papel}
      nome={u.nome}
      celular={u.celular}
      email={u.email}
      foto={u.foto}
      senha={u.senha_em ? `Criada em ${diaDoMes(u.senha_em)}` : null}
      google={u.google_sub ? "ligada" : googleLigado() ? "desligada" : null}
      aparelhos={outros.map((x) => `${x.aparelho}, ${ha(x.vista_em, agora)}`)}
    />
  );
}
