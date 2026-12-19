"use client";
import { useState } from "react";

const CARTOES = [
  ["Achamos quem quase marcou", "Pedido de preço, pergunta de horário, conversa que parou numa pergunta da clínica: cada sinal conta."],
  ["Calculamos quanto cada um pode render", "Preço do serviço vezes a chance de marcar. Quem vale mais aparece primeiro."],
  ["A recepção gera a mensagem em um clique", "Para cada paciente, um texto para conferir, copiar e mandar no WhatsApp da clínica."],
];

/** O que o Relit faz com as conversas, para ler enquanto o histórico chega. Os três textos ocupam o mesmo lugar, para a altura não pular. */
export function Enquanto() {
  const [atual, setAtual] = useState(0);
  return (
    <div className="col" style={{ gap: 16, padding: 24, borderRadius: 20, background: "radial-gradient(120% 120% at 90% 0%, #FFE2B8 0%, #FBEEDC 45%, #F7F3EC 100%)" }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span style={{ fontSize: 13, color: "#6A4210" }}>Enquanto analisamos · {atual + 1} de 3</span>
        <div className="row" style={{ gap: 6 }}>
          {CARTOES.map(([titulo], i) => (
            <button key={titulo} type="button" aria-label={titulo} aria-current={i === atual || undefined} onClick={() => setAtual(i)} style={{ width: i === atual ? 22 : 8, height: 8, padding: 0, border: "none", borderRadius: 4, background: i === atual ? "#15171B" : "rgba(21,23,27,0.2)", transition: "width .2s" }} />
          ))}
        </div>
      </div>
      <div style={{ display: "grid" }}>
        {CARTOES.map(([titulo, texto], i) => (
          <div key={titulo} className="col" aria-hidden={i !== atual} style={{ gap: 16, gridArea: "1 / 1", visibility: i === atual ? "visible" : "hidden" }}>
            <span style={{ fontSize: 26, lineHeight: 1.2, letterSpacing: -0.6 }}>{titulo}</span>
            <span style={{ fontSize: 15, lineHeight: 1.5, color: "#55595F", maxWidth: 520 }}>{texto}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
