import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Atualiza } from "@/components/Atualiza";
import { Pausada } from "@/components/Pausada";
import { proximaLista } from "@/lib/motor.ts";
import { finalDe, listaDeHoje, nomeDe } from "@/lib/painel.ts";
import { preparar } from "@/lib/rotina.ts";
import { acompanhando, expediente } from "@/lib/sincronia.ts";
import { dataLonga, diaDoMes, ha, nomeDoMes, quando, quandoSai, saudacao } from "@/lib/tempo.ts";
import { Lista } from "./Lista";

export const metadata: Metadata = { title: "Recepção" };
export const maxDuration = 300;

export default async function Recepcao() {
  const { clinica: c, usuario, papel, agora, trabalhando } = await preparar();
  if (!acompanhando(c, agora)) {
    if (papel === "gestao" && c.assinatura !== "pausada") redirect(c.plano === "gratis" ? "/planos" : "/plano");
    const dia = c.recusada_em ?? agora;
    return <Pausada dia={diaDoMes(dia)} mes={nomeDoMes(dia)} gestao={papel === "gestao"} email={usuario.email} />;
  }
  const proxima = proximaLista(agora, expediente(c));
  const oi = saudacao(agora);
  const itens = (await listaDeHoje(c.id, agora)).map((i) => {
    const final = finalDe(i);
    const nome = nomeDe(i);
    return {
      id: i.id,
      aba: i.aba,
      estado: i.estado,
      nome,
      contato: nome.startsWith("Final ") ? "sem nome no WhatsApp" : final && `final ${final}`,
      telefone: i.telefone,
      espera: ha(i.ultima_em, agora),
      motivo: i.motivo,
      ultima: i.ultima,
      ultimaDe: i.ultima_de === "contato" ? "Do paciente" : "Da clínica",
      ultimaEm: quando(i.ultima_em, agora),
      mensagem: i.mensagem.replace("{oi}", oi),
    };
  });
  return (
    <>
      <Atualiza ativo={trabalhando} />
      <Lista itens={itens} dia={dataLonga(agora)} proxima={proxima && quandoSai(proxima, agora)} />
    </>
  );
}
