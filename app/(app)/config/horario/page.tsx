import { sql } from "@/lib/banco.ts";
import type { Metadata } from "next";
import { prepararGestao } from "@/lib/rotina.ts";
import { lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, diaComAno, partes, proximosFeriados } from "@/lib/tempo.ts";
import { FormHorario } from "./FormHorario";

export const metadata: Metadata = { title: "Horário e serviços" };

export default async function Horario() {
  const { clinica: c, agora } = await prepararGestao();
  const feriados = proximosFeriados(agora, 4).map((f) => ({ chave: chaveDia(f.dia), nome: f.nome, data: diaComAno(f.dia), semana: partes(f.dia).semana }));
  const [servicos, lista] = await Promise.all([lerServicos(c.id), sql<{ servico_id: string | null }[]>`select e.servico_id from itens i join episodios e on e.id = i.episodio_id where i.clinica_id = ${c.id} and i.estado = 'aberto'`]);
  return <FormHorario horario={c.horario} especiais={c.especiais} janela={c.janela_min} prazo={c.prazo_dias} servicos={servicos} lista={[...lista]} feriados={feriados} />;
}
