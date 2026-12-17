"use client";
import { useRouter } from "next/navigation";

export function TrocarMes({ atual, meses }: { atual: string; meses: { chave: string; nome: string }[] }) {
  const { push } = useRouter();
  return (
    <select className="sel" aria-label="Mês do relatório" value={atual} onChange={(e) => push(`/relatorios?mes=${e.target.value}`)} style={{ height: 44, backgroundColor: "#FFFFFF" }}>
      {meses.map((m) => <option key={m.chave} value={m.chave}>{m.nome}</option>)}
    </select>
  );
}
