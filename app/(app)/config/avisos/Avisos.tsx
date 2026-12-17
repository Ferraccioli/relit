"use client";
import { useState } from "react";
import { salvarAviso } from "@/acoes/clinica";
import { Confirmado } from "@/components/Salvar";
import type { Clinica, TipoAviso } from "@/lib/tipos.ts";

const LINHAS: [TipoAviso | "conexao", string, string][] = [
  ["analise", "Análise pronta", "Quando a análise pedida termina, com som"],
  ["semana", "Resumo da semana", "Segunda, às 8h, para a gestão"],
  ["mes", "Relatório do mês", "Dia 1º, para a gestão e a agência"],
  ["conexao", "WhatsApp desconectado", "Na hora, para a gestão. Fica sempre ligado"],
];
const CANAIS = [["email", "E-mail"], ["tela", "Na tela"]] as const;

export function Avisos({ inicial }: { inicial: Clinica["avisos"] }) {
  const [avisos, setAvisos] = useState(inicial);
  const [salvo, setSalvo] = useState(0);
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
      <div className="col">
        <div className="row hint" style={{ gap: 20, paddingBottom: 12, minHeight: 44 }}>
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
