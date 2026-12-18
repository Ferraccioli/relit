"use client";
import { preco } from "@/lib/dinheiro.ts";
import { type Faixa, type Horario, type Servico, ehCirurgia, valeDoServico } from "@/lib/motor.ts";
import { Icone } from "./Icone";

const DIAS = [[1, "Segunda"], [2, "Terça"], [3, "Quarta"], [4, "Quinta"], [5, "Sexta"], [6, "Sábado"], [0, "Domingo"]] as const;

export function Horarios({ valor, mudar }: { valor: Horario; mudar: (h: Horario) => void }) {
  return (
    <div className="col">
      {DIAS.map(([k, nome]) => (
        <LinhaHorario key={k} nome={nome} faixa={valor[k]} mudar={(f) => mudar(valor.map((v, i) => (i === k ? f : v)))} />
      ))}
    </div>
  );
}

/** Uma linha de horário: chave de aberto, nome (e uma data embaixo, quando houver) e o horário, ou "Fechado". */
export function LinhaHorario({ nome, data, faixa: f, mudar }: { nome: string; data?: string; faixa: Faixa; mudar: (f: Faixa) => void }) {
  const com = (x: Partial<Faixa>) => mudar({ ...f, ...x });
  return (
    <div className="row" style={{ gap: 16, padding: "8px 0", borderTop: "1px solid #ECECE8" }}>
      <button type="button" className={f.ligado ? "tog on" : "tog"} role="switch" aria-checked={f.ligado} onClick={() => com({ ligado: !f.ligado })} aria-label={nome} />
      {data ? (
        <span className="col" style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <span style={{ fontSize: 15, lineHeight: 1.25 }}>{nome}</span>
          <span className="mut" style={{ fontSize: 13, lineHeight: 1.25 }}>{data}</span>
        </span>
      ) : (
        <span style={{ flex: 1, fontSize: 15 }}>{nome}</span>
      )}
      <div className={f.ligado ? "in hh" : "in hh travado"} style={{ width: 180, height: 44, fontSize: 15 }}>
        {f.ligado ? (
          <>
            <input type="time" value={f.abre} onChange={(e) => com({ abre: e.target.value })} aria-label={`${nome}: abre`} />
            <span className="mut">às</span>
            <input type="time" value={f.fecha} onChange={(e) => com({ fecha: e.target.value })} aria-label={`${nome}: fecha`} />
          </>
        ) : (
          "Fechado"
        )}
      </div>
    </div>
  );
}

export function Meta({ valor, mudar }: { valor: number; mudar: (v: number) => void }) {
  return (
    <label className="field">
      <span className="lbl">Primeira resposta, no horário</span>
      <div className="in">
        <select value={valor} onChange={(e) => mudar(Number(e.target.value))}>
          {[5, 10, 15, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m === 60 ? "Em até 1 hora" : `Em até ${m} minutos`}
            </option>
          ))}
        </select>
        <Icone nome="abaixo" tam={18} cor="#6B6F77" />
      </div>
    </label>
  );
}

export type LinhaServico = { id?: string; chave: string; nome: string; preco: string; taxa: string; cirurgia: string };
const linhaVazia = (): LinhaServico => ({ chave: crypto.randomUUID(), nome: "", preco: "", taxa: "", cirurgia: "" });
const numero = (s: string) => Number(s.replace(/\D/g, ""));
/** Linhas preenchidas, prontas para gravar. Linha toda vazia sai; nome sem preço fica, para o erro aparecer. */
export const servicosPreenchidos = (l: LinhaServico[]) =>
  l.filter((s) => s.nome.trim() || s.preco).map((s) => ({ id: s.id, nome: s.nome.trim(), preco: numero(s.preco), taxa: Number(s.taxa), cirurgia: ehCirurgia(s.nome) ? Number(s.cirurgia) || null : null }));

/** As linhas da tela como serviços da conta, para mostrar quanto cada paciente vale antes de salvar. */
export const comoServicos = (l: LinhaServico[]): Servico[] => l.map((s) => ({ id: s.id ?? s.chave, nome: s.nome, preco: numero(s.preco), taxa: Number(s.taxa) || 0, cirurgia: Number(s.cirurgia) || null }));

const Taxa = ({ valor, rotulo, dica, mudar }: { valor: string; rotulo: string; dica: string; mudar: (v: string) => void }) => (
  <label className="rate">
    <input
      type="text"
      inputMode="numeric"
      value={valor}
      placeholder={dica}
      aria-label={rotulo}
      onChange={(e) => {
        const d = Number(e.target.value.replace(/\D/g, "").slice(0, 2));
        mudar(d ? String(Math.min(10, d)) : "");
      }}
    />
    <span>em 10</span>
  </label>
);

export function Servicos({ valor, mudar, rodape }: { valor: LinhaServico[]; mudar: (l: LinhaServico[]) => void; rodape?: React.ReactNode }) {
  const com = (i: number, x: Partial<LinhaServico>) => mudar(valor.map((v, j) => (j === i ? { ...v, ...x } : v)));
  const conta = comoServicos(valor);
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="sv mut" style={{ fontSize: 13, alignItems: "end" }}>
        <span>Serviço</span>
        <span>Preço</span>
        <span>De 10 que perguntam, quantos marcam</span>
        <span>De 10 avaliações, quantas viram cirurgia</span>
        <span style={{ textAlign: "right" }}>Vale por paciente</span>
        <span />
      </div>
      {valor.map((v, i) => {
        const vale = numero(v.preco) ? valeDoServico(conta[i], conta) : 0;
        return (
          <div key={v.chave} className="sv">
            <input type="text" value={v.nome} maxLength={80} onChange={(e) => com(i, { nome: e.target.value })} placeholder="Nome do serviço" aria-label="Nome do serviço" />
            <label className="money">
              <span>R$</span>
              <input
                type="text"
                inputMode="numeric"
                value={v.preco}
                placeholder="0"
                aria-label="Preço"
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 7);
                  com(i, { preco: d ? Number(d).toLocaleString("pt-BR") : "" });
                }}
              />
            </label>
            <Taxa valor={v.taxa} rotulo="Quantos marcam a cada 10" dica="3" mudar={(taxa) => com(i, { taxa })} />
            {ehCirurgia(v.nome) ? <Taxa valor={v.cirurgia} rotulo="Quantas avaliações viram cirurgia a cada 10" dica="6" mudar={(cirurgia) => com(i, { cirurgia })} /> : <span className="na">Não se aplica</span>}
            <span className="vl">{vale ? preco(Math.round(vale)) : "-"}</span>
            <button type="button" className="rm" onClick={() => mudar(valor.filter((_, j) => j !== i))} aria-label="Remover serviço">
              <Icone nome="lixeira" tam={18} />
            </button>
          </div>
        );
      })}
      {rodape}
      <button type="button" className="btn3" onClick={() => mudar([...valor, linhaVazia()])} style={{ alignSelf: "flex-start" }}>
        <Icone nome="mais" tam={16} />
        Adicionar serviço
      </button>
    </div>
  );
}
