"use client";
import { type CSSProperties, useTransition } from "react";
import { analisar } from "@/acoes/lista";

export type Analise = { ultima: string | null; rodando: boolean; pode: boolean };

/** Pede a análise e fica travado enquanto uma roda. */
export function BotaoAnalisar({ rodando, pode, className = "btn", estilo }: Analise & { className?: string; estilo?: CSSProperties }) {
  const [pedindo, comecar] = useTransition();
  const lendo = rodando || pedindo;
  return <button type="button" className={className} style={estilo} disabled={lendo || !pode} onClick={() => comecar(analisar)}>{lendo ? "Analisando…" : "Analisar agora"}</button>;
}

/** Quando foi a última análise. */
export const UltimaAnalise = ({ ultima, rodando }: Analise) => (
  <span className="mut" role="status" style={{ fontSize: 14, whiteSpace: "nowrap" }}>{rodando ? "Lendo as conversas novas" : ultima && `Última análise: ${ultima}`}</span>
);
