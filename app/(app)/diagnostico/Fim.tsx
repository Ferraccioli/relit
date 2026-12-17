"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { comecarAcompanhamento, marcarEspecialista } from "@/acoes/pagamento";
import { Icone } from "@/components/Icone";
import { Botao, Erro, Janela } from "@/components/Pecas";
import { diaCurto, hora } from "@/lib/tempo.ts";

const nome = (iso: string) => `${diaCurto(new Date(iso))} · ${hora(new Date(iso))}`;

export function Especialista({ horas, marcada }: { horas: string[]; marcada: string | null }) {
  const [trocando, setTrocando] = useState(false);
  const [escolhida, setEscolhida] = useState(horas[0] ?? null);
  const [todas, setTodas] = useState(false);
  const [erro, setErro] = useState(false);
  const [ocupado, comecar] = useTransition();
  return (
    <div id="especialista" className="panel col" style={{ gap: 20, justifyContent: "space-between" }}>
      <div className="col" style={{ gap: 6 }}>
        <span className="h3">Conversa com especialista</span>
        <span className="sub" style={{ fontSize: 15 }}>45 minutos para revisar o diagnóstico com você.</span>
      </div>
      {marcada && !trocando ? (
        <div className="row" style={{ gap: 14, padding: "18px 20px", borderRadius: 18, background: "#E6F2EA", color: "#1E6B3E" }}>
          <Icone nome="ok" tam={22} />
          <div className="col" style={{ gap: 2, flex: 1 }}>
            <span style={{ fontSize: 16, fontWeight: 500 }}>Marcada: {nome(marcada)}</span>
            <span style={{ fontSize: 14 }}>O link chega no seu e-mail</span>
          </div>
          {horas.length > 0 && <button type="button" className="btn3" onClick={() => setTrocando(true)} style={{ height: 36, fontSize: 14 }}>Trocar</button>}
        </div>
      ) : escolhida ? (
        <div className="col" style={{ gap: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {(todas ? horas : horas.slice(0, 4)).map((h) => (
              <button key={h} type="button" className={h === escolhida ? "hora on" : "hora"} aria-pressed={h === escolhida} onClick={() => (setEscolhida(h), setErro(false))}>{nome(h)}</button>
            ))}
          </div>
          {erro && <Erro>Esse horário acabou de ser ocupado. Escolha outro.</Erro>}
          <div className="row" style={{ gap: 10 }}>
            <Botao type="button" ocupado={ocupado} onClick={() => comecar(async () => ((await marcarEspecialista(escolhida)) ? setTrocando(false) : setErro(true)))}>Marcar {nome(escolhida)}</Botao>
            {!todas && horas.length > 4 && <button type="button" className="btn3" onClick={() => setTodas(true)}>Mais horários</button>}
          </div>
        </div>
      ) : (
        <span className="sub" style={{ fontSize: 15 }}>Sem horário livre agora. Novos horários entram toda semana.</span>
      )}
    </div>
  );
}

/** Botão que abre a conta do acompanhamento. Sem os três meses pagos, leva ao pagamento. */
export function ComecarAcompanhamento({ tresMeses, cartao, claro, largo }: { tresMeses: boolean; cartao: string | null; claro?: boolean; largo?: boolean }) {
  const [aberta, setAberta] = useState(false);
  const [ocupado, comecar] = useTransition();
  const estilo = { ...(largo ? { width: "100%" } : { alignSelf: "flex-start" }), ...(claro ? { background: "#FFFFFF", color: "#15171B" } : {}) } as const;
  if (!tresMeses) return <Link href="/pagamento?produto=acompanhamento" className="btn" style={estilo}>Começar acompanhamento</Link>;
  return (
    <>
      <button type="button" className="btn" onClick={() => setAberta(true)} style={estilo}>Começar acompanhamento</button>
      {aberta && (
        <Janela titulo="Começar acompanhamento" largura={520} gap={26} fechar={() => setAberta(false)}>
          <div className="col" style={{ gap: 14, fontSize: 16 }}>
            <div className="row" style={{ justifyContent: "space-between" }}><span>Hoje</span><span style={{ fontSize: 28, fontWeight: 300, letterSpacing: -0.8 }}>R$ 0,00</span></div>
            <div className="row sub" style={{ justifyContent: "space-between" }}><span>3 primeiros meses</span><span>pagos com o diagnóstico</span></div>
            <div className="row sub" style={{ justifyContent: "space-between" }}><span>Depois</span><span>R$ 500 por mês{cartao ? `, no ${cartao}` : ""}</span></div>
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
