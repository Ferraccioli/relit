"use client";
import { useState, useTransition } from "react";
import { salvarHorario } from "@/acoes/clinica";
import { Horarios, LinhaHorario, type LinhaServico, Meta, Servicos, comoServicos, servicosPreenchidos } from "@/components/Horarios";
import { Icone } from "@/components/Icone";
import { faixa } from "@/lib/dinheiro.ts";
import { receitaARecuperar } from "@/lib/motor.ts";
import { Salvar } from "@/components/Salvar";
import type { Especiais, Faixa, Horario, Servico } from "@/lib/motor.ts";

type Feriado = { chave: string; nome: string; data: string; semana: number };
type Props = { horario: Horario; especiais: Especiais; janela: number; prazo: number; servicos: Servico[]; lista: { servico_id: string | null }[]; feriados: Feriado[] };

/** Horário do feriado: o que a clínica gravou, ou fechado com o horário do dia da semana pronto para quando abrir. */
const faixaDoFeriado = (v: Especiais[string] | undefined, dia: Faixa): Faixa =>
  typeof v === "object" ? { ligado: true, ...v } : v === "ate12" ? { ligado: true, abre: dia.abre, fecha: "12:00" } : { ...dia, ligado: false };

export function FormHorario(p: Props) {
  const [horario, setHorario] = useState(p.horario);
  const [especiais, setEspeciais] = useState(p.especiais);
  // Desligado, os feriados contam como dia normal; a clínica que já decidiu isso volta com a chave desligada.
  const [feriadosOn, setFeriadosOn] = useState(!p.feriados.every((f) => p.especiais[f.chave] === "normal"));
  const [janela, setJanela] = useState(p.janela);
  const [prazo, setPrazo] = useState(p.prazo);
  const [servicos, setServicos] = useState<LinhaServico[]>(() => p.servicos.map((s) => ({ id: s.id, chave: s.id, nome: s.nome, preco: s.preco ? s.preco.toLocaleString("pt-BR") : "", taxa: String(s.taxa), cirurgia: s.cirurgia ? String(s.cirurgia) : "" })));
  const hoje = receitaARecuperar(p.lista, (i) => i.servico_id, comoServicos(servicos)).total;
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string>();
  const [ocupado, comecar] = useTransition();
  const salvar = () =>
    comecar(async () => {
      // Salvar confirma os feriados listados: com a chave ligada, o que ficou sem escolha fecha; desligada, vale como dia normal.
      const conferidas: Especiais = { ...especiais, ...Object.fromEntries(p.feriados.map((f) => [f.chave, feriadosOn ? (faixaDoFeriado(especiais[f.chave], horario[f.semana]).ligado ? especiais[f.chave]! : "fechado") : "normal"])) };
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
            <div className="row" style={{ gap: 16, justifyContent: "space-between", height: 23 }}>
              <span className="h3">Feriados nacionais</span>
              <button type="button" className={feriadosOn ? "tog on" : "tog"} role="switch" aria-checked={feriadosOn} onClick={() => setFeriadosOn(!feriadosOn)} aria-label="Considerar feriados nacionais" />
            </div>
            {feriadosOn && (
              <div className="col">
                {p.feriados.map((f) => (
                  <LinhaHorario
                    key={f.chave}
                    nome={f.nome}
                    data={f.data}
                    faixa={faixaDoFeriado(especiais[f.chave], horario[f.semana])}
                    mudar={(x) => setEspeciais({ ...especiais, [f.chave]: x.ligado ? { abre: x.abre, fecha: x.fecha } : "fechado" })}
                  />
                ))}
              </div>
            )}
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
