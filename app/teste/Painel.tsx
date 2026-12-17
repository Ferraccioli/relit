"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { abrirClinica, abrirHora, autorizar, comecarDoZero, criarDemonstracao, desautorizar, type Estado, fecharHora, forcarEstado, verComo } from "@/acoes/teste";
import { Icone } from "@/components/Icone";
import { Anel, Botao, Campo } from "@/components/Pecas";

const miudo = { height: 40, fontSize: 14 } as const;

export function Clinicas({ clinicas, papel }: { clinicas: { id: string; nome: string; plano: string }[]; papel: "gestao" | "recepcao" }) {
  const [fazendo, setFazendo] = useState("");
  const [ocupado, comecar] = useTransition();
  const rodar = (nome: string, f: () => Promise<unknown>) => {
    setFazendo(nome);
    comecar(async () => void (await f()));
  };
  return (
    <>
      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
        <Botao type="button" ocupado={ocupado && fazendo === "demo"} disabled={ocupado} onClick={() => rodar("demo", criarDemonstracao)}>Montar clínica de demonstração</Botao>
        <button type="button" className="btn2" style={{ background: "#F2F2EF" }} disabled={ocupado} onClick={() => rodar("zero", comecarDoZero)}>Começar do zero</button>
        {clinicas.length > 0 && <button type="button" className="btn2" style={{ background: "#F2F2EF" }} disabled={ocupado} onClick={() => rodar("papel", () => verComo(papel === "gestao" ? "recepcao" : "gestao"))}>{papel === "gestao" ? "Ver como recepção" : "Ver como gestão"}</button>}
      </div>
      {ocupado && fazendo === "demo" && <span className="mut" style={{ fontSize: 14 }}>Criando dois meses de conversas e retomadas. Leva perto de um minuto.</span>}
      <div className="col">
        {clinicas.map((c, i) => (
          <div key={c.id} className="row" style={{ gap: 12, padding: "10px 0", borderTop: "1px solid #ECECE8", minHeight: 61 }}>
            <span style={{ flex: 1, fontSize: 15 }}>{c.nome}</span>
            <span className="mut" style={{ fontSize: 14 }}>{c.plano}</span>
            {i === 0 ? <span className="chip ok">Aberta</span> : <button type="button" className="btn2" style={{ ...miudo, background: "#F2F2EF" }} disabled={ocupado} onClick={() => rodar("abrir", () => abrirClinica(c.id))}>Abrir</button>}
          </div>
        ))}
      </div>
    </>
  );
}

const GRUPOS: [string, [Estado, string, string][]][] = [
  ["Plano", [["gratis", "Grátis", "/inicio"], ["diagnostico", "Diagnóstico pago", "/diagnostico"], ["acompanhamento", "Acompanhamento", "/inicio"], ["recusada", "Cobrança recusada", "/inicio"], ["pausada", "Pausado", "/recepcao"]]],
  ["WhatsApp", [["desconectado", "Desconectado", "/inicio"], ["conectado", "Conectado", "/config/whatsapp"], ["celular", "Celular sem abrir há 11 dias", "/config/whatsapp"], ["segundo", "Dois números", "/config/whatsapp"]]],
  ["Histórico", [["parado", "Parou no meio", "/inicio"], ["negado", "Não foi compartilhado", "/inicio"]]],
  ["Recepção", [["lista", "Lista nova", "/recepcao"], ["vazia", "Lista zerada", "/recepcao"]]],
];

export function Estados() {
  const [feito, setFeito] = useState<{ nome: string; para: string } | null>(null);
  const [fazendo, setFazendo] = useState<Estado | null>(null);
  const [ocupado, comecar] = useTransition();
  return (
    <div className="col" style={{ gap: 16 }}>
      {GRUPOS.map(([grupo, itens]) => (
        <div key={grupo} className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          <span className="mut" style={{ width: 100, fontSize: 14 }}>{grupo}</span>
          {itens.map(([estado, nome, para]) => (
            <button key={estado} type="button" className="btn2" style={{ ...miudo, background: "#F2F2EF" }} disabled={ocupado} onClick={() => (setFazendo(estado), comecar(async () => (await forcarEstado(estado), setFeito({ nome, para }))))}>
              {ocupado && fazendo === estado && <Anel tam={16} cor="#15171B" />}
              {nome}
            </button>
          ))}
        </div>
      ))}
      {feito && !ocupado && (
        <div className="row" style={{ gap: 14 }} role="status">
          <span className="chip ok"><Icone nome="ok" tam={14} />{feito.nome}</span>
          <Link href={feito.para} className="btn3" style={{ height: 32, fontSize: 14 }}>Ver a tela</Link>
        </div>
      )}
    </div>
  );
}

export function Tirar({ que, valor, rotulo }: { que: "email" | "hora"; valor: string; rotulo: string }) {
  const [ocupado, comecar] = useTransition();
  return (
    <button type="button" className="rmv" aria-label={rotulo} disabled={ocupado} onClick={() => comecar(() => (que === "email" ? desautorizar(valor) : fecharHora(valor)))}>
      <Icone nome="lixeira" tam={18} />
    </button>
  );
}

export function Autorizar() {
  const [r, agir, ocupado] = useActionState(autorizar, null);
  return (
    <form action={agir} className="row" style={{ gap: 16, paddingTop: 12, alignItems: "flex-end" }} noValidate>
      <Campo rotulo="E-mail" name="email" type="email" erro={r?.erro} estilo={{ flex: 1 }} />
      <label className="row" style={{ gap: 8, fontSize: 14, height: 52 }}><input type="checkbox" name="admin" />Vê este painel</label>
      <Botao ocupado={ocupado}>Autorizar</Botao>
    </form>
  );
}

export function NovaHora() {
  const [r, agir, ocupado] = useActionState(abrirHora, null);
  return (
    <form action={agir} className="row" style={{ gap: 16, paddingTop: 12, alignItems: "flex-end" }} noValidate>
      <Campo rotulo="Novo horário (Brasília)" name="quando" type="datetime-local" erro={r?.erro} estilo={{ flex: 1 }} />
      <Botao ocupado={ocupado}>Abrir horário</Botao>
    </form>
  );
}
