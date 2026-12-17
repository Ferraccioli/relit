import type { Metadata } from "next";
import { prepararGestao } from "@/lib/rotina.ts";
import { FormClinica } from "./FormClinica";

export const metadata: Metadata = { title: "Clínica" };

export default async function Clinica() {
  const { clinica: c, usuario } = await prepararGestao();
  return <FormClinica c={{ nome: c.nome, cnpj: c.cnpj, telefone: c.telefone, especialidade: c.especialidade, endereco: c.endereco, logo: c.logo }} email={usuario.email} admin={usuario.admin} />;
}
