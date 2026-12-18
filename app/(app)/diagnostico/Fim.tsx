"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { comecarAcompanhamento } from "@/acoes/pagamento";
import { precoCheio } from "@/lib/dinheiro.ts";
import { PRECO } from "@/lib/tipos.ts";
import { Botao, Janela } from "@/components/Pecas";

/** Botão que abre a conta do acompanhamento. Sem o mês grátis, leva ao pagamento. */
export function ComecarAcompanhamento({ mesGratis, cartao, claro, largo }: { mesGratis: boolean; cartao: string | null; claro?: boolean; largo?: boolean }) {
  const [aberta, setAberta] = useState(false);
  const [ocupado, comecar] = useTransition();
  const estilo = { ...(largo ? { width: "100%" } : { alignSelf: "flex-start" }), ...(claro ? { background: "#FFFFFF", color: "#15171B" } : {}) } as const;
  if (!mesGratis) return <Link href="/pagamento?produto=acompanhamento" className="btn" style={estilo}>Começar acompanhamento</Link>;
  return (
    <>
      <button type="button" className="btn" onClick={() => setAberta(true)} style={estilo}>Começar acompanhamento</button>
      {aberta && (
        <Janela titulo="Começar acompanhamento" largura={520} gap={26} fechar={() => setAberta(false)}>
          <div className="col" style={{ gap: 14, fontSize: 16 }}>
            <div className="row" style={{ justifyContent: "space-between" }}><span>Hoje</span><span style={{ fontSize: 28, fontWeight: 300, letterSpacing: -0.8 }}>R$ 0,00</span></div>
            <div className="row sub" style={{ justifyContent: "space-between" }}><span>Primeiro mês</span><span>grátis com o diagnóstico</span></div>
            <div className="row sub" style={{ justifyContent: "space-between" }}><span>Depois</span><span>{precoCheio(PRECO.acompanhamento)} por mês{cartao ? `, no ${cartao}` : ""}</span></div>
          </div>
          <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn2" onClick={() => setAberta(false)}>Agora não</button>
            <Botao type="button" ocupado={ocupado} onClick={() => comecar(comecarAcompanhamento)}>Começar</Botao>
          </div>
        </Janela>
      )}
    </>
  );
}
