"use client";
import { type CSSProperties, type ReactNode, useState, useTransition } from "react";

/** Botão de uma ação só: roda, mostra o que aconteceu e trava. */
export function Enviar({ acao, children, feito, className = "act", estilo }: { acao: () => Promise<unknown>; children: ReactNode; feito: ReactNode; className?: string; estilo?: CSSProperties }) {
  const [ok, setOk] = useState(false);
  const [ocupado, comecar] = useTransition();
  return (
    <button type="button" className={className} style={estilo} disabled={ocupado || ok} onClick={() => comecar(async () => (await acao(), setOk(true)))}>
      {ok ? feito : children}
    </button>
  );
}
