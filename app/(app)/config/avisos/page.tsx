import type { Metadata } from "next";
import { prepararGestao } from "@/lib/rotina.ts";
import { Avisos } from "./Avisos";

export const metadata: Metadata = { title: "Avisos" };

export default async function PaginaAvisos() {
  const { clinica } = await prepararGestao();
  return <Avisos inicial={clinica.avisos} lembrete={clinica.lembrete} />;
}
