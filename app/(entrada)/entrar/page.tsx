import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { googleLigado } from "@/lib/google.ts";
import { usuarioAtual } from "@/lib/sessao.ts";
import { Metades } from "../Metades";
import { FormEntrar } from "./FormEntrar";

export const metadata: Metadata = { title: "Entrar" };

export default async function Entrar() {
  if (await usuarioAtual()) redirect("/inicio");
  return (
    <Metades frase="Quem escreve com a clínica fechada entra na lista da manhã.">
      <FormEntrar google={googleLigado()} />
    </Metades>
  );
}
