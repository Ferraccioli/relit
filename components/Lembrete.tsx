import Link from "next/link";
import { type Analise, BotaoAnalisar } from "./Analisar";
import { Icone } from "./Icone";

/** Faixa que aparece quando ninguém pede a análise há dias e chegaram conversas novas. `gestao` mostra o atalho para mudar o lembrete. */
export function Lembrete({ dias, novas, desde, analise, gestao }: { dias: number; novas: number; desde: string; analise: Analise; gestao: boolean }) {
  return (
    <div className="row" style={{ gap: 18, padding: "16px 22px", borderRadius: 24, background: "#15171B", color: "#FFFFFF" }}>
      <span style={{ width: 44, height: 44, borderRadius: 14, background: "rgba(255,255,255,.1)", color: "#FFC67A", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><Icone nome="relogio" tam={22} /></span>
      <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 18, fontWeight: 500 }}>Faz {dias === 1 ? "1 dia útil" : `${dias} dias úteis`} que ninguém pede uma análise</span>
        <span style={{ fontSize: 15, color: "#C9C8C2" }}>{novas === 1 ? "Chegou 1 conversa nova" : `Chegaram ${novas.toLocaleString("pt-BR")} conversas novas`} desde {desde}.</span>
      </div>
      <BotaoAnalisar {...analise} className="btn2" estilo={{ background: "#FFFFFF" }} />
      {gestao && <Link href="/config/avisos" className="btn3" style={{ color: "#FFFFFF", textDecorationColor: "rgba(255,255,255,.4)" }}>Mudar o lembrete</Link>}
    </div>
  );
}
