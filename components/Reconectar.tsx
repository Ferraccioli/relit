"use client";
import { useState } from "react";
import { reconectar } from "@/acoes/clinica";
import { Codigo } from "./Codigo";
import { Icone } from "./Icone";
import { Janela } from "./Pecas";

export function JanelaCodigo({ titulo, numeroId, fechar, feito }: { titulo: string; numeroId: string; fechar: () => void; feito?: () => void }) {
  return (
    <Janela titulo={titulo} largura={640} fechar={fechar}>
      <Codigo ler={async () => (fechar(), await reconectar(numeroId), feito?.())} rodape={<span className="mut" style={{ fontSize: 14 }}>Neste teste, clique no código.</span>} />
    </Janela>
  );
}

/** Faixa do topo do Início enquanto o número estiver fora, e a confirmação logo depois de voltar. */
export function AvisoDesconectado({ numeroId, desde }: { numeroId: string | null; desde: string }) {
  const [aberta, setAberta] = useState(false);
  const [voltou, setVoltou] = useState<string | null>(null);
  if (!numeroId)
    return voltou ? (
      <div className="faixa boa" role="status">
        <Icone nome="ok" />
        <span>WhatsApp conectado. As conversas desde {voltou} estão entrando.</span>
      </div>
    ) : null;
  return (
    <>
      <div className="faixa ruim" role="alert">
        <Icone nome="desconectado" />
        <span>O WhatsApp desconectou {desde}. As conversas novas pararam de entrar.</span>
        <button type="button" className="btn" onClick={() => setAberta(true)} style={{ height: 40, padding: "0 18px", fontSize: 14 }}>Reconectar</button>
      </div>
      {aberta && <JanelaCodigo titulo="Reconectar o WhatsApp" numeroId={numeroId} fechar={() => setAberta(false)} feito={() => setVoltou(desde)} />}
    </>
  );
}
