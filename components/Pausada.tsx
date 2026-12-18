"use client";
import { useState } from "react";
import { pagarComCartao } from "@/acoes/pagamento";
import { precoCheio } from "@/lib/dinheiro.ts";
import { PRECO } from "@/lib/tipos.ts";
import { JanelaCartao } from "./Cartao";
import { Icone } from "./Icone";
import { Ilustra } from "./Ilustra";

/** Ocupa a tela quando o acompanhamento está pausado. A recepção vê o aviso sem o botão de pagar. */
export function Pausada({ dia, mes, gestao, email }: { dia: string; mes: string; gestao: boolean; email: string }) {
  const [aberta, setAberta] = useState(false);
  return (
    <main className="miolo col">
      <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <div className="panel col" style={{ width: 560, padding: 44, gap: 28 }}>
          <Ilustra nome="pausado" altura={130} />
          <div className="col" style={{ gap: 12 }}>
            <h1 className="h2">{gestao ? "Seu acompanhamento está pausado" : "A lista está pausada"}</h1>
            <span className="sub" style={{ fontSize: 16, lineHeight: 1.55 }}>
              {gestao ? `A cobrança de ${dia} não passou. O WhatsApp segue conectado e as conversas continuam entrando. A análise fica suspensa até o pagamento.` : "Fale com a gestão da clínica para voltar a receber quem retomar."}
            </span>
          </div>
          {gestao && (
            <>
              <div className="row" style={{ justifyContent: "space-between", padding: "18px 20px", borderRadius: 18, background: "#F2F2EF" }}>
                <span style={{ fontSize: 15 }}>Acompanhamento · {mes}</span>
                <span style={{ fontSize: 20, fontWeight: 500 }}>{precoCheio(PRECO.acompanhamento)}</span>
              </div>
              <button type="button" className="btn" onClick={() => setAberta(true)}>Pagar agora</button>
            </>
          )}
        </div>
      </div>
      {aberta && <JanelaCartao titulo="Reativar acompanhamento" sub={`Acompanhamento de ${mes}, ${precoCheio(PRECO.acompanhamento)}`} botao={`Pagar ${precoCheio(PRECO.acompanhamento)}`} inicial={{ email }} pagar={(d) => pagarComCartao("acompanhamento", d)} fechar={() => setAberta(false)} />}
    </main>
  );
}

/** Faixa do Início enquanto a cobrança do mês está recusada, e a confirmação logo depois de pagar. */
export function AvisoRecusado({ recusado, cartao, dias, mes, email }: { recusado: boolean; cartao: string | null; dias: number; mes: string; email: string }) {
  const [aberta, setAberta] = useState(false);
  const [pagou, setPagou] = useState(false);
  if (!recusado)
    return pagou ? (
      <div className="faixa boa" role="status">
        <Icone nome="ok" />
        <span>Pagamento confirmado{cartao ? ` no ${cartao}` : ""}.</span>
      </div>
    ) : null;
  return (
    <div className="faixa ruim" role="alert">
      <Icone nome="triangulo" />
      <span>
        {cartao ? `O ${cartao} foi recusado.` : "A cobrança do mês não passou."} A lista da recepção pausa {dias <= 0 ? "hoje" : dias === 1 ? "amanhã" : `em ${dias} dias`}.
      </span>
      <button type="button" className="btn" onClick={() => setAberta(true)} style={{ height: 40, padding: "0 18px", fontSize: 14 }}>Atualizar pagamento</button>
      {aberta && <JanelaCartao titulo="Atualizar pagamento" sub={`Acompanhamento de ${mes}, ${precoCheio(PRECO.acompanhamento)}`} botao={`Pagar ${precoCheio(PRECO.acompanhamento)}`} inicial={{ email }} pagar={(d) => pagarComCartao("acompanhamento", d)} fechar={(ok) => (setAberta(false), ok && setPagou(true))} />}
    </div>
  );
}
