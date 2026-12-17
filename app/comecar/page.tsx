import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sql } from "@/lib/banco.ts";
import { HORARIO_PADRAO } from "@/lib/motor.ts";
import { usuarioAtual } from "@/lib/sessao.ts";
import { lerServicos } from "@/lib/sincronia.ts";
import type { Clinica } from "@/lib/tipos.ts";
import { Passos } from "./Passos";

export const metadata: Metadata = { title: "Primeiro acesso" };

export default async function Comecar() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  const [c] = await sql<Clinica[]>`select c.* from membros m join clinicas c on c.id = m.clinica_id where m.usuario_id = ${u.id} order by m.criado_em desc limit 1`;
  if (c && c.passo >= 5) redirect("/inicio");
  const servicos = c ? await lerServicos(c.id) : [];
  return (
    <Passos
      passo={c?.passo ?? 0}
      sobre={{ nome: c?.nome ?? "", cnpj: c?.cnpj ?? "", endereco: c?.endereco ?? "", especialidade: c?.especialidade ?? "Oftalmologia" }}
      horario={c?.horario ?? HORARIO_PADRAO}
      janela={c?.janela_min ?? 15}
      servicos={servicos.length ? servicos.map((s) => ({ nome: s.nome, preco: s.preco })) : [{ nome: "Consulta completa", preco: 170 }, { nome: "Cirurgia de pterígio", preco: 2500 }, { nome: "Cirurgia de catarata", preco: 4000 }]}
      iaLigada={!!process.env.ANTHROPIC_API_KEY}
    />
  );
}
