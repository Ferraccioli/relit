"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { escolherResponsavel } from "@/acoes/relatorio";

/** Respostas prontas por pergunta, com o botão de copiar. */
export function Roteiros({ lista }: { lista: [string, string][] }) {
  const [atual, setAtual] = useState(0);
  const [copiado, setCopiado] = useState(false);
  if (!lista.length) return null;
  return (
    <div className="col" style={{ gap: 16, marginTop: 12, padding: 24, borderRadius: 20, background: "#F7F7F5" }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span style={{ fontSize: 16, fontWeight: 500 }}>Roteiros para a recepção</span>
        <div className="pilulas">
          {lista.map(([nome], i) => (
            <button key={nome} type="button" aria-pressed={atual === i} onClick={() => { setAtual(i); setCopiado(false); }}>{nome}</button>
          ))}
        </div>
      </div>
      <span style={{ fontSize: 16, lineHeight: 1.55, maxWidth: 880 }}>{lista[atual][1]}</span>
      <button type="button" className="btn" style={{ alignSelf: "flex-start", height: 44, fontSize: 14 }} onClick={() => navigator.clipboard.writeText(lista[atual][1]).then(() => setCopiado(true))}>{copiado ? "Roteiro copiado" : "Copiar roteiro"}</button>
    </div>
  );
}

type Linha = { nome: string; parados: string; taxa: string; cirurgia: string; vale: string; valor: string };

/** Abre a conta da receita a recuperar, serviço por serviço. */
export function Conta({ linhas }: { linhas: Linha[] }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} style={{ border: "none", background: "none", padding: 0, font: "inherit", color: "#6A4210", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>Ver a conta</button>
      {aberta && (
        <div className="veil" style={{ alignItems: "flex-start", paddingTop: 120 }} onClick={(e) => e.target === e.currentTarget && setAberta(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="A conta da receita a recuperar" style={{ width: 920 }}>
            <div className="col" style={{ gap: 4 }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
                <span className="h2" style={{ fontSize: 26 }}>A conta da receita a recuperar</span>
                <button type="button" className="btn2" onClick={() => setAberta(false)} style={{ height: 40, fontSize: 14 }}>Fechar</button>
              </div>
              <span className="mut" style={{ fontSize: 14 }}>Pacientes sem agendamento × quantos costumam marcar × valor. Na cirurgia, entra também quantas avaliações viram cirurgia.</span>
            </div>
            <table className="tbl2">
              <thead><tr><th>Serviço</th><th>Sem agendamento</th><th>Costumam marcar</th><th>Avaliação vira cirurgia</th><th>Vale por paciente</th><th>Pode voltar</th></tr></thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.nome}><td>{l.nome}</td><td>{l.parados}</td><td>{l.taxa}</td><td>{l.cirurgia}</td><td>{l.vale}</td><td><b style={{ fontWeight: 500 }}>{l.valor}</b></td></tr>
                ))}
              </tbody>
            </table>
            <Link href="/config/horario" className="btn3" style={{ alignSelf: "flex-start" }}>Ajustar preços e taxas</Link>
          </div>
        </div>
      )}
    </>
  );
}

/** Quem cuida da ação, trocado ali mesmo. */
export function Responsavel({ acao, equipe, atual }: { acao: string; equipe: { id: string; nome: string }[]; atual: string | null }) {
  const [valor, setValor] = useState(atual ?? "");
  const [, comecar] = useTransition();
  return (
    <label className="mut" style={{ fontSize: 13 }}>
      Responsável:{" "}
      <select
        className="quem"
        aria-label="Responsável pela ação"
        value={valor}
        onChange={(e) => {
          const v = e.target.value;
          setValor(v);
          comecar(() => escolherResponsavel(acao, v || null));
        }}
      >
        <option value="">escolher</option>
        {equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
    </label>
  );
}
