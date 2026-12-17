import type { Metadata } from "next";
import { usuarioAtual } from "@/lib/sessao.ts";
import { Centro } from "../Metades";
import { FormEsqueci } from "./FormEsqueci";

export const metadata: Metadata = { title: "Esqueceu a senha?" };

export default async function EsqueciSenha() {
  return (
    <Centro>
      <FormEsqueci email={(await usuarioAtual())?.email ?? ""} />
    </Centro>
  );
}
