"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Icone } from "@/components/Icone";

export function TrocarMes({ atual, meses }: { atual: string; meses: { chave: string; nome: string }[] }) {
  const { push } = useRouter();
  const q = useSearchParams();
  return (
    <span className="mes" title="Trocar o mês">
      <Icone nome="abaixo" />
      <select aria-label="Mês do relatório" value={atual} onChange={(e) => push(`/relatorios?${new URLSearchParams([...[...q].filter(([k]) => k !== "mes"), ["mes", e.target.value]])}`)}>
        {meses.map((m) => <option key={m.chave} value={m.chave}>{m.nome}</option>)}
      </select>
    </span>
  );
}
