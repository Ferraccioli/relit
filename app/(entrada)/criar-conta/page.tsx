import type { Metadata } from "next";
import { googleLigado } from "@/lib/google.ts";
import { Metades } from "../Metades";
import { FormCriar } from "./FormCriar";

export const metadata: Metadata = { title: "Criar conta" };

export default async function CriarConta({ searchParams }: PageProps<"/criar-conta">) {
  return (
    <Metades frase="Veja em minutos quem da sua clínica ficou sem resposta." foto="/img/medica.jpg" alt="Médica dona da clínica no balcão da recepção ao fim do dia, olhando o notebook">
      <FormCriar google={googleLigado()} semAcesso={"sem-acesso" in (await searchParams)} />
    </Metades>
  );
}
