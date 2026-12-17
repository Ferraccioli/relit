"use client";
import { useEffect, useState } from "react";
import { Icone } from "./Icone";
import { Botao, Erro } from "./Pecas";

/** Rodapé de formulário de configuração: erro à esquerda, confirmação que some sozinha e o botão. */
export function Salvar({ ok, erro, ocupado, aoClicar }: { ok?: string; erro?: string | null; ocupado: boolean; aoClicar?: () => void }) {
  return (
    <div className="row" style={{ justifyContent: "flex-end", gap: 16, paddingTop: 8 }}>
      {erro && <span style={{ marginRight: "auto" }}><Erro>{erro}</Erro></span>}
      {ok && !erro && <Confirmado key={ok}>Alterações salvas</Confirmado>}
      <Botao ocupado={ocupado} type={aoClicar ? "button" : "submit"} onClick={aoClicar}>Salvar</Botao>
    </div>
  );
}

export function Confirmado({ children }: { children: React.ReactNode }) {
  const [visivel, setVisivel] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVisivel(false), 4000);
    return () => clearTimeout(t);
  }, []);
  return visivel ? <span className="chip ok" role="status"><Icone nome="ok" tam={14} />{children}</span> : null;
}
