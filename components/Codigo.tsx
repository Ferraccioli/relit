"use client";
import { Qr } from "./Qr";

const PASSOS = ["Abra o WhatsApp Business no celular", "Toque em Aparelhos conectados", "Aponte a câmera para o código"];

/** Código de conexão com os três passos ao lado. */
export function Codigo({ tam = 200, ler, rodape }: { tam?: number; ler: () => void; rodape?: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: tam > 200 ? 36 : 28, alignItems: "flex-start" }}>
      <button type="button" onClick={ler} className="qr" aria-label="Conectar com conversas de demonstração" style={{ width: tam, height: tam }}>
        <Qr />
      </button>
      <div className="col" style={{ gap: 18, paddingTop: 8, fontSize: tam > 200 ? 16 : 15 }}>
        {PASSOS.map((p, i) => (
          <div key={p} className="row" style={{ gap: 12 }}>
            <span className="avatar" style={{ width: 28, height: 28, background: "#F2F2EF", fontSize: 13 }}>{i + 1}</span>
            <span>{p}</span>
          </div>
        ))}
        {rodape}
      </div>
    </div>
  );
}
