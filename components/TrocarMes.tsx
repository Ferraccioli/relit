"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icone } from "@/components/Icone";

/** Troca o mês da tela pelo endereço, sem mexer nos outros filtros. `chave` é o mês como `2026-12`. */
export function TrocarMes({ atual, meses }: { atual: string; meses: { chave: string; nome: string }[] }) {
  const { push } = useRouter();
  const caminho = usePathname();
  const q = useSearchParams();
  return (
    <span className="mes" title="Trocar o mês">
      <Icone nome="abaixo" />
      <select aria-label="Mês" value={atual} onChange={(e) => push(`${caminho}?${new URLSearchParams([...[...q].filter(([k]) => k !== "mes"), ["mes", e.target.value]])}`)}>
        {meses.map((m) => <option key={m.chave} value={m.chave}>{m.nome}</option>)}
      </select>
    </span>
  );
}
