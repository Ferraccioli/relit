import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Pausada } from "@/components/Pausada";
import { valorCurto } from "@/lib/dinheiro.ts";
import { nomeDoNumero } from "@/lib/nomes.ts";
import { finalDe, listaDeHoje, nomeDe } from "@/lib/painel.ts";
import { preparar } from "@/lib/rotina.ts";
import { acompanhando, analiseDe, lerNumeros } from "@/lib/sincronia.ts";
import { dataLonga, diaDoMes, ha, nomeDoMes, quando, saudacao } from "@/lib/tempo.ts";
import { Lista } from "./Lista";

export const metadata: Metadata = { title: "Recepção" };
export const maxDuration = 300;

export default async function Recepcao({ searchParams }: PageProps<"/recepcao">) {
  const { clinica: c, usuario, papel, agora } = await preparar();
  if (!acompanhando(c, agora)) {
    if (papel === "gestao" && c.assinatura !== "pausada") redirect(c.plano === "gratis" ? "/planos" : "/plano");
    const dia = c.recusada_em ?? agora;
    return <Pausada dia={diaDoMes(dia)} mes={nomeDoMes(dia)} gestao={papel === "gestao"} email={usuario.email} />;
  }
  const oi = saudacao(agora);
  const [numeros, lista, { item }] = await Promise.all([lerNumeros(c.id), listaDeHoje(c.id, usuario.id, agora), searchParams]);
  const itens = lista.map((i) => {
    const final = finalDe(i);
    const nome = nomeDe(i);
    return {
      id: i.id,
      chance: i.chance,
      valor: i.valor ? valorCurto(i.valor) : "",
      lido: !!i.visto_em,
      nota: i.nota,
      numero: i.numero_id,
      estado: i.estado,
      nome,
      contato: nome.startsWith("Final ") ? "sem nome no WhatsApp" : final && `final ${final}`,
      telefone: i.telefone,
      espera: ha(i.ultima_em, agora).replace("ontem", "desde ontem"),
      motivo: i.motivo,
      ultima: i.ultima,
      ultimaDe: i.ultima_de === "contato" ? "Do paciente" : "Da clínica",
      ultimaEm: quando(i.ultima_em, agora),
      mensagem: i.mensagem.replace("{oi}", oi),
    };
  });
  return (
    <Lista
      itens={itens}
      dia={dataLonga(agora)}
      numeros={numeros.map((n) => ({ id: n.id, nome: nomeDoNumero(n) }))}
      analise={analiseDe(c, agora)}
      primeiro={typeof item === "string" ? item : null}
    />
  );
}
