"use client";
import { useState } from "react";
import { salvarAviso, salvarLembrete } from "@/acoes/clinica";
import { Icone } from "@/components/Icone";
import { Confirmado } from "@/components/Salvar";
import type { Clinica, Lembrete, TipoAviso } from "@/lib/tipos.ts";

const LINHAS: [TipoAviso | "conexao", string, string][] = [
  ["analise", "Análise pronta", "Quando a análise pedida termina, com som"],
  ["semana", "Resumo da semana", "Segunda, às 8h, para a gestão"],
  ["mes", "Relatório do mês", "Dia 1º, para a gestão e a agência"],
  ["uso", "Uso do plano", "Ao chegar em 80% e em 100% das conversas"],
  ["conexao", "WhatsApp desconectado", "Na hora, para a gestão. Fica sempre ligado"],
];
const CANAIS = [["email", "E-mail"], ["tela", "Na tela"]] as const;

const PARA = { todos: ["Recepção e gestão", "a recepção e a gestão recebem"], gestao: ["Só a gestão", "a gestão recebe"], recepcao: ["Só a recepção", "a recepção recebe"] } as const;
const dias = (n: number) => (n === 1 ? "1 dia útil" : `${n} dias úteis`);

function Escolha<T extends string | number>({ rotulo, valor, opcoes, mudar }: { rotulo: string; valor: T; opcoes: [T, string][]; mudar: (v: T) => void }) {
  return (
    <label className="field" style={{ flex: 1, minWidth: 0 }}>
      <span className="lbl">{rotulo}</span>
      <div className="in" style={{ background: "#FFFFFF", height: 44, fontSize: 15 }}>
        <select value={valor} onChange={(e) => mudar(opcoes.find(([v]) => String(v) === e.target.value)![0])}>
          {opcoes.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
        </select>
        <Icone nome="abaixo" tam={18} cor="#6B6F77" />
      </div>
    </label>
  );
}

export function Avisos({ inicial, lembrete: lembreteInicial }: { inicial: Clinica["avisos"]; lembrete: Lembrete }) {
  const [avisos, setAvisos] = useState(inicial);
  const [lembrete, setLembrete] = useState(lembreteInicial);
  const [salvo, setSalvo] = useState(0);
  const mudarLembrete = async (x: Partial<Lembrete>) => {
    const novo = { ...lembrete, ...x };
    setLembrete(novo);
    await salvarLembrete(novo);
    setSalvo(salvo + 1);
  };
  const mudar = async (tipo: TipoAviso, canal: "email" | "tela") => {
    const ligado = !avisos[tipo][canal];
    setAvisos({ ...avisos, [tipo]: { ...avisos[tipo], [canal]: ligado } });
    await salvarAviso(tipo, canal, ligado);
    setSalvo(salvo + 1);
  };
  return (
    <div className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }}>
      <div className="col" style={{ gap: 6 }}>
        <h2 className="h2">Avisos</h2>
        <span className="mut" style={{ fontSize: 15 }}>A análise roda quando alguém pede, no Início ou na Recepção.</span>
      </div>
      <div className="col" style={{ gap: 18, padding: 24, borderRadius: 20, background: "radial-gradient(120% 120% at 90% 0%, #FFE2B8 0%, #FBF3E7 60%)" }}>
        <div className="row" style={{ gap: 20, alignItems: "flex-start" }}>
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span className="h3">Lembrete de dias sem análise</span>
            <span className="sub" style={{ fontSize: 14 }}>Se ninguém pedir a análise, avisamos antes que a lista fique velha.</span>
          </div>
          <button type="button" role="switch" aria-checked={lembrete.ligado} aria-label="Lembrete de dias sem análise" className={`tog${lembrete.ligado ? " on" : ""}`} onClick={() => void mudarLembrete({ ligado: !lembrete.ligado })} />
        </div>
        {lembrete.ligado && (
          <>
            <div className="row" style={{ gap: 12, alignItems: "flex-end" }}>
              <Escolha rotulo="Avisar depois de" valor={lembrete.dias} opcoes={[1, 2, 3, 5].map((n) => [n, dias(n)])} mudar={(v) => void mudarLembrete({ dias: v })} />
              <Escolha rotulo="E só se houver" valor={lembrete.conversas} opcoes={[1, 5, 10, 20, 50].map((n) => [n, n === 1 ? "1 conversa nova" : `${n} conversas novas`])} mudar={(v) => void mudarLembrete({ conversas: v })} />
              <Escolha rotulo="Quem recebe" valor={lembrete.para} opcoes={(Object.keys(PARA) as Lembrete["para"][]).map((k) => [k, PARA[k][0]])} mudar={(v) => void mudarLembrete({ para: v })} />
            </div>
            <span style={{ fontSize: 14, color: "#55595F" }}>Depois de {dias(lembrete.dias)} sem análise, {PARA[lembrete.para][1]} um aviso na tela e por e-mail, se houver {lembrete.conversas === 1 ? "1 conversa nova" : `${lembrete.conversas} conversas novas`} ou mais.</span>
          </>
        )}
      </div>
      <div className="col">
        <div className="row hint" style={{ gap: 20, paddingBottom: 12, minHeight: 44 }}>
          <span className="h3" style={{ color: "#15171B" }}>Outros avisos</span>
          <span className="row" style={{ flex: 1 }}>{salvo > 0 && <Confirmado key={salvo}>Alteração salva</Confirmado>}</span>
          {CANAIS.map(([, nome]) => <span key={nome} className="cx">{nome}</span>)}
        </div>
        {LINHAS.map(([tipo, nome, quando]) => (
          <div key={tipo} className="row" style={{ gap: 20, padding: "18px 0", borderTop: "1px solid #ECECE8" }}>
            <div className="col" style={{ gap: 3, flex: 1 }}>
              <span style={{ fontSize: 16 }}>{nome}</span>
              <span className="mut" style={{ fontSize: 14 }}>{quando}</span>
            </div>
            {CANAIS.map(([canal, rotulo]) => {
              const trava = tipo === "conexao";
              const on = trava || avisos[tipo][canal];
              return (
                <span key={canal} className="cx">
                  <button type="button" role="switch" aria-checked={on} aria-label={`${nome}: ${rotulo}`} disabled={trava} className={`tog${on ? " on" : ""}${trava ? " lock" : ""}`} onClick={() => !trava && void mudar(tipo, canal)} />
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
