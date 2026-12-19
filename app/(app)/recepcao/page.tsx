import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Pausada } from "@/components/Pausada";
import { valorCurto } from "@/lib/dinheiro.ts";
import { nomeDoNumero } from "@/lib/nomes.ts";
import { finalDe, lembreteDe, listaDeHoje, nomeDe, prazoDo } from "@/lib/painel.ts";
import { Lembrete } from "@/components/Lembrete";
import { ehCirurgia, nivelDe } from "@/lib/motor.ts";
import { preparar } from "@/lib/rotina.ts";
import { acompanhando, analiseDe, lerNumeros, lerServicos } from "@/lib/sincronia.ts";
import { dataLonga, diaDoMes, nomeDoMes, quando, saudacao, semanaDe } from "@/lib/tempo.ts";
import { Lista } from "./Lista";

export const metadata: Metadata = { title: "Recepção" };
export const maxDuration = 300;

/** "R$ 170 da consulta + R$ 2.500 da cirurgia de pterígio", para a dica do valor. */
function contaDoPaciente(servicoId: string | null, servicos: Awaited<ReturnType<typeof lerServicos>>) {
  const s = servicos.find((x) => x.id === servicoId);
  if (!s) return undefined;
  const consulta = ehCirurgia(s.nome) ? servicos.find((x) => x.id !== s.id && /consult|avalia/i.test(x.nome)) : undefined;
  const parte = (x: { nome: string; preco: number }) => `${valorCurto(x.preco)} da ${x.nome.toLowerCase()}`;
  return [consulta, s].filter((x) => !!x).map(parte).join(" + ");
}

export default async function Recepcao({ searchParams }: PageProps<"/recepcao">) {
  const { clinica: c, usuario, papel, agora } = await preparar();
  if (!acompanhando(c, agora)) {
    if (papel === "gestao" && c.assinatura !== "pausada") redirect(c.plano === "gratis" ? "/planos" : "/plano");
    const dia = c.recusada_em ?? agora;
    return <Pausada dia={diaDoMes(dia)} mes={nomeDoMes(dia)} gestao={papel === "gestao"} email={usuario.email} />;
  }
  const oi = saudacao(agora);
  const [numeros, lista, servicos, lembrete, { item }] = await Promise.all([lerNumeros(c.id), listaDeHoje(c.id, usuario.id, agora), lerServicos(c.id), lembreteDe(c, papel, agora), searchParams]);
  const analise = analiseDe(c, agora);
  const itens = lista.map((i) => {
    const final = finalDe(i);
    const nome = nomeDe(i);
    const prazo = prazoDo(i.entrou_em, c, agora);
    return {
      id: i.id,
      episodio: i.episodio_id,
      chance: i.chance,
      nivel: nivelDe(i),
      valor: i.valor ? valorCurto(i.valor) : "",
      conta: contaDoPaciente(i.servico_id, servicos),
      lido: !!i.visto_em,
      nota: i.nota,
      numero: i.numero_id,
      estado: i.estado,
      nome,
      contato: nome.startsWith("Final ") ? "sem nome no WhatsApp" : final && `final ${final}`,
      telefone: i.telefone,
      prazo: prazo.texto,
      vencido: prazo.vencido,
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
      dia={`${dataLonga(agora)}, em ordem de potencial`}
      diaSo={dataLonga(agora)}
      numeros={numeros.map((n) => ({ id: n.id, nome: nomeDoNumero(n) }))}
      analise={analise}
      faixa={lembrete && <Lembrete dias={lembrete.dias} novas={lembrete.novas} desde={semanaDe(lembrete.desde)} analise={analise} gestao={papel === "gestao"} />}
      primeiro={typeof item === "string" ? item : null}
    />
  );
}
