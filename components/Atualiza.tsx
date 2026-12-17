"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Busca a tela de novo a cada `cada` ms enquanto houver trabalho de fundo e a aba estiver à vista. */
export function Atualiza({ ativo, cada = 2500 }: { ativo: boolean; cada?: number }) {
  const { refresh } = useRouter();
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => !document.hidden && refresh(), cada);
    return () => clearInterval(t);
  }, [ativo, cada, refresh]);
  return null;
}
