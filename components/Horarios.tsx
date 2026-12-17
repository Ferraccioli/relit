"use client";
import type { Horario } from "@/lib/motor.ts";
import { Icone } from "./Icone";

const DIAS = [["semana", "Segunda a sexta"], ["sabado", "Sábado"], ["domingo", "Domingo"]] as const;

export function Horarios({ valor, mudar, folga = 14 }: { valor: Horario; mudar: (h: Horario) => void; folga?: number }) {
  return (
    <div className="col">
      {DIAS.map(([k, nome]) => {
        const f = valor[k];
        const com = (x: Partial<typeof f>) => mudar({ ...valor, [k]: { ...f, ...x } });
        return (
          <div key={k} className="row" style={{ gap: 16, padding: `${folga}px 0`, borderTop: "1px solid #ECECE8" }}>
            <button type="button" className={f.ligado ? "tog on" : "tog"} role="switch" aria-checked={f.ligado} onClick={() => com({ ligado: !f.ligado })} aria-label={nome} />
            <span style={{ flex: 1, fontSize: 16, whiteSpace: "nowrap" }}>{nome}</span>
            <div className={f.ligado ? "in hh" : "in hh travado"} style={{ width: 188, height: 44, gap: 2, padding: "0 10px", justifyContent: "center" }}>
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
      })}
    </div>
  );
}

export function Meta({ valor, mudar }: { valor: number; mudar: (v: number) => void }) {
  return (
    <label className="field">
      <span className="lbl">Responder um paciente em até</span>
      <div className="in">
        <select value={valor} onChange={(e) => mudar(Number(e.target.value))}>
          {[5, 10, 15, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m === 60 ? "1 hora" : `${m} minutos`}
            </option>
          ))}
        </select>
        <Icone nome="abaixo" tam={18} cor="#6B6F77" />
      </div>
    </label>
  );
}

export type LinhaServico = { id?: string; chave: string; nome: string; preco: string };
export const linhaVazia = (): LinhaServico => ({ chave: crypto.randomUUID(), nome: "", preco: "" });
/** Linhas preenchidas, prontas para gravar. Linha toda vazia sai; nome sem preço fica, para o erro aparecer. */
export const servicosPreenchidos = (l: LinhaServico[]) => l.filter((s) => s.nome.trim() || s.preco).map((s) => ({ id: s.id, nome: s.nome.trim(), preco: Number(s.preco.replace(/\D/g, "")) }));

export function Servicos({ valor, mudar, cabecalho }: { valor: LinhaServico[]; mudar: (l: LinhaServico[]) => void; cabecalho?: boolean }) {
  const com = (i: number, x: Partial<LinhaServico>) => mudar(valor.map((v, j) => (j === i ? { ...v, ...x } : v)));
  return (
    <div className="col" style={{ gap: cabecalho ? 12 : 10 }}>
      {cabecalho && (
        <div className="sv hint">
          <span>Serviço</span>
          <span>Preço</span>
          <span />
        </div>
      )}
      {valor.map((v, i) => (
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
          <button type="button" className="rm" onClick={() => mudar(valor.filter((_, j) => j !== i))} aria-label="Remover serviço">
            <Icone nome="lixeira" tam={18} />
          </button>
        </div>
      ))}
      <button type="button" className="btn3" onClick={() => mudar([...valor, linhaVazia()])} style={{ alignSelf: "flex-start" }}>
        <Icone nome="mais" tam={16} />
        Adicionar serviço
      </button>
    </div>
  );
}
