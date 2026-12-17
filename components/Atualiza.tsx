"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Busca a tela de novo enquanto há trabalho de fundo, mesmo com a aba escondida, para o aviso tocar. Parada, confere a cada 45 s com a aba à vista. */
export function Atualiza({ ativo }: { ativo: boolean }) {
  const { refresh } = useRouter();
  useEffect(() => {
    const t = setInterval(() => (ativo || !document.hidden) && refresh(), ativo ? 2500 : 45_000);
    return () => clearInterval(t);
  }, [ativo, refresh]);
  return null;
}
