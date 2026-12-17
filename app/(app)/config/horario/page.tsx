import type { Metadata } from "next";
import { prepararGestao } from "@/lib/rotina.ts";
import { lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, diaCurto, fimDeAno } from "@/lib/tempo.ts";
import { FormHorario } from "./FormHorario";

export const metadata: Metadata = { title: "Horário e serviços" };

export default async function Horario() {
  const { clinica: c, agora } = await prepararGestao();
  const datas = fimDeAno(agora).slice(0, 3).map((d) => ({ chave: chaveDia(d), nome: diaCurto(d) }));
  return <FormHorario horario={c.horario} especiais={c.especiais} janela={c.janela_min} servicos={await lerServicos(c.id)} datas={datas} />;
}
