"use client";
import { useState, useTransition } from "react";
import { salvarHorario } from "@/acoes/clinica";
import { Horarios, type LinhaServico, Meta, Servicos, comoServicos, servicosPreenchidos } from "@/components/Horarios";
import { Icone } from "@/components/Icone";
import { faixa } from "@/lib/dinheiro.ts";
import { receitaARecuperar } from "@/lib/motor.ts";
import { Salvar } from "@/components/Salvar";
import type { Especiais, Horario, Servico } from "@/lib/motor.ts";

type Props = { horario: Horario; especiais: Especiais; janela: number; prazo: number; servicos: Servico[]; lista: { servico_id: string | null }[]; datas: { chave: string; nome: string }[] };
const OPCOES = [["normal", "Normal"], ["ate12", "Até 12h"], ["fechado", "Fechado"]] as const;

export function FormHorario(p: Props) {
  const [horario, setHorario] = useState(p.horario);
  const [especiais, setEspeciais] = useState(p.especiais);
  const [janela, setJanela] = useState(p.janela);
  const [prazo, setPrazo] = useState(p.prazo);
  const [servicos, setServicos] = useState<LinhaServico[]>(() => p.servicos.map((s) => ({ id: s.id, chave: s.id, nome: s.nome, preco: s.preco ? s.preco.toLocaleString("pt-BR") : "", taxa: String(s.taxa), cirurgia: s.cirurgia ? String(s.cirurgia) : "" })));
  const hoje = receitaARecuperar(p.lista, (i) => i.servico_id, comoServicos(servicos)).total;
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string>();
  const [ocupado, comecar] = useTransition();
  const salvar = () =>
    comecar(async () => {
      // Salvar confirma as datas de fim de ano: a que ficou sem escolha vale como dia normal.
      const conferidas = { ...Object.fromEntries(p.datas.map((d) => [d.chave, "normal"])), ...especiais };
      const e = await salvarHorario({ horario, especiais: conferidas, janela, prazo, servicos: servicosPreenchidos(servicos) });
      setErro(e);
      if (!e) setOk(String(Date.now()));
    });
  return (
    <div className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }}>
      <h2 className="h2">Horário e serviços</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "32px 40px" }}>
        <div className="col" style={{ gap: 14 }}>
          <span className="h3">Horário de atendimento</span>
          <Horarios valor={horario} mudar={setHorario} />
        </div>
        <div className="col" style={{ gap: 32 }}>
          <div className="col" style={{ gap: 14 }}>
            <span className="h3">Fim de ano</span>
            <div className="col">
              {p.datas.map((d) => (
                <div key={d.chave} className="row" style={{ gap: 12, padding: "8px 0", borderTop: "1px solid #ECECE8" }}>
                  <span style={{ flex: 1, fontSize: 15 }}>{d.nome[0].toUpperCase() + d.nome.slice(1)}</span>
                  <div className="seg sm">
                    {OPCOES.map(([v, nome]) => {
                      const on = (especiais[d.chave] ?? "normal") === v;
                      return <button key={v} type="button" aria-pressed={on} className={on ? "on" : ""} onClick={() => setEspeciais({ ...especiais, [d.chave]: v })}>{nome}</button>;
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="col" style={{ gap: 14 }}>
            <span className="h3">Prazos</span>
            <Meta valor={janela} mudar={setJanela} />
            <label className="field">
              <span className="lbl">Retorno de quem parou</span>
              <div className="in">
                <select value={prazo} onChange={(e) => setPrazo(Number(e.target.value))}>
                  {[1, 2, 3, 5].map((d) => <option key={d} value={d}>{d === 1 ? "Em até 1 dia útil" : `Em até ${d} dias úteis`}</option>)}
                </select>
                <Icone nome="abaixo" tam={18} cor="#6B6F77" />
              </div>
            </label>
          </div>
        </div>
        <div className="col" style={{ gap: 14, gridColumn: "1 / -1" }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="h3">Serviços, preços e conversão</span>
            <span className="mut" style={{ fontSize: 14 }}>Começa com valores de referência. Troque pelos da sua clínica.</span>
          </div>
          <Servicos
            valor={servicos}
            mudar={setServicos}
            rodape={
              p.lista.length > 0 && (
                <div className="row" style={{ gap: 16, padding: "14px 18px", borderRadius: 16, background: "#FBF3E7" }}>
                  <span style={{ fontSize: 15 }}>Com estes dados, a lista de hoje vale <b style={{ fontWeight: 500 }}>{faixa(hoje)}</b>.</span>
                </div>
              )
            }
          />
        </div>
      </div>
      <Salvar ok={ok} erro={erro} ocupado={ocupado} aoClicar={salvar} />
    </div>
  );
}
