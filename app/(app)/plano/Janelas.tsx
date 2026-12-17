"use client";
import { useState, useTransition } from "react";
import { cancelarAssinatura, trocarCartao } from "@/acoes/pagamento";
import { JanelaCartao } from "@/components/Cartao";
import { Janela } from "@/components/Pecas";

export function TrocarCartao({ tem, email }: { tem: boolean; email: string }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" className="btn2" onClick={() => setAberta(true)} style={{ height: 40, fontSize: 14 }}>{tem ? "Trocar" : "Adicionar"}</button>
      {aberta && <JanelaCartao titulo={tem ? "Trocar cartão" : "Adicionar cartão"} sub="As próximas cobranças saem neste cartão." botao="Salvar cartão" inicial={{ email }} pagar={trocarCartao} fechar={() => setAberta(false)} />}
    </>
  );
}

const RAZOES = ["Preço", "A recepção não usa", "Vamos trocar de ferramenta", "Outro motivo"];

export function CancelarAssinatura({ ate }: { ate: string }) {
  const [aberta, setAberta] = useState(false);
  const [razao, setRazao] = useState("");
  const [texto, setTexto] = useState("");
  const [ocupado, comecar] = useTransition();
  const fechar = () => setAberta(false);
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} style={{ alignSelf: "center", padding: 0, border: "none", background: "none", fontSize: 14, color: "#B9BBC0", textDecoration: "underline", textUnderlineOffset: 3 }}>Cancelar assinatura</button>
      {aberta && (
        <Janela largura={560} titulo="Cancelar o acompanhamento?" sub={`Até ${ate} tudo segue igual. Depois, a análise para e os relatórios também. As conversas são apagadas 30 dias após o último acesso.`} fechar={fechar}>
          <div className="col" style={{ gap: 12 }}>
            <span className="lbl">Por que você quer cancelar?</span>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {RAZOES.map((r) => (
                <button key={r} type="button" aria-pressed={razao === r} onClick={() => setRazao(r)} className="chip" style={{ height: 40, padding: "0 16px", fontSize: 14, border: "none", background: razao === r ? "#15171B" : "#F2F2EF", color: razao === r ? "#FFFFFF" : "#3A3D44" }}>{r}</button>
              ))}
            </div>
          </div>
          <label className="field">
            <div className="row" style={{ justifyContent: "space-between" }}><span className="lbl">Quer contar mais?</span><span className="hint">opcional</span></div>
            <textarea className="in" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="O que faria você ficar" style={{ height: 96, padding: "12px 16px", lineHeight: 1.5, fontFamily: "inherit", resize: "none", outline: "none" }} />
          </label>
          <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn3 danger" disabled={ocupado} onClick={() => comecar(async () => (await cancelarAssinatura(razao, texto), fechar()))} style={{ textDecorationColor: "#E9B4AE", marginRight: "auto" }}>Cancelar assinatura</button>
            <button type="button" className="btn" onClick={fechar}>Manter o plano</button>
          </div>
        </Janela>
      )}
    </>
  );
}
