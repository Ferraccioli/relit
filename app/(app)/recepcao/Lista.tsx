"use client";
import { useState } from "react";
import { devolver, resolver } from "@/acoes/lista";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Copiar } from "@/components/Pecas";
import { Topo } from "@/components/Topo";
import type { ItemDaLista } from "@/lib/painel.ts";

type Item = Pick<ItemDaLista, "id" | "aba" | "estado" | "nome" | "telefone" | "motivo" | "ultima" | "mensagem"> & { contato: string; espera: string; ultimaDe: string; ultimaEm: string };
type Aba = "todos" | Item["aba"];

const ABAS: [Aba, string][] = [["todos", "Todos"], ["novos", "Sem resposta"], ["parados", "Pararam"], ["errados", "Texto errado"]];

export function Lista({ itens, dia, proxima }: { itens: Item[]; dia: string; proxima: string | null }) {
  const [aba, setAba] = useState<Aba>("todos");
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  const [ultimo, setUltimo] = useState<{ id: string; aviso: string } | null>(null);
  // O clique vale na hora; o servidor confirma na próxima versão da tela.
  const [mudados, setMudados] = useState<Record<string, Item["estado"]>>({});

  const todos = itens.map((i) => ({ ...i, estado: mudados[i.id] ?? i.estado }));
  const pendentes = todos.filter((i) => i.estado === "aberto");
  const feitos = todos.filter((i) => i.estado !== "aberto");
  const naAba = aba === "todos" ? pendentes : pendentes.filter((i) => i.aba === aba);
  const atual = naAba.find((i) => i.id === escolhido) ?? naAba[0];
  const texto = atual ? (textos[atual.id] ?? atual.mensagem) : "";
  const zerada = !pendentes.length;
  const mandados = feitos.filter((i) => i.estado === "mandado").length;

  const fechar = (como: "mandado" | "fora") => {
    const i = naAba.indexOf(atual);
    setEscolhido((naAba[i + 1] ?? naAba[i - 1])?.id ?? null);
    setMudados({ ...mudados, [atual.id]: como });
    setUltimo({ id: atual.id, aviso: `${como === "mandado" ? "Retomado" : "Fora da lista"}: ${atual.nome}` });
    void resolver(atual.id, como, texto);
  };
  const desfazer = (id: string) => {
    setMudados({ ...mudados, [id]: "aberto" });
    setEscolhido(id);
    setAba("todos");
    setUltimo(null);
    void devolver(id);
  };
  const link = atual && `https://web.whatsapp.com/send?${new URLSearchParams({ ...(atual.telefone ? { phone: atual.telefone } : {}), text: texto })}`;

  return (
    <main className="miolo col alto" style={{ position: "relative" }}>
      <Topo
        titulo={zerada ? "Recepção" : pendentes.length === 1 ? "1 paciente para retomar hoje" : `${pendentes.length} pacientes para retomar hoje`}
        sub={dia}
        lado={
          !zerada && (
            <div className="tabs" role="tablist">
              {ABAS.map(([chave, nome]) => (
                <button key={chave} type="button" role="tab" aria-selected={aba === chave} className={aba === chave ? "on" : ""} onClick={() => (setAba(chave), setEscolhido(null), setUltimo(null))}>
                  {nome}
                  <span className="n">{chave === "todos" ? pendentes.length : pendentes.filter((i) => i.aba === chave).length}</span>
                </button>
              ))}
            </div>
          )
        }
      />
      <div className="row" style={{ flex: 1, minHeight: 0, alignItems: "stretch", gap: 16 }}>
        {(!zerada || feitos.length > 0) && (
          <div className="list">
            {naAba.map((i) => (
              <button key={i.id} type="button" className={i === atual ? "it on" : "it"} aria-current={i === atual || undefined} onClick={() => (setEscolhido(i.id), setUltimo(null))}>
                <span className="top">
                  <span style={{ fontSize: 16, fontWeight: 500 }}>{i.nome}</span>
                  <span style={{ fontSize: 13, color: i.aba === "novos" ? "#A0560E" : "#6B6F77", whiteSpace: "nowrap" }}>{i.espera}</span>
                </span>
                <span style={{ fontSize: 14, lineHeight: 1.4, color: "#55595F" }}>{i.motivo}</span>
              </button>
            ))}
            {zerada &&
              feitos.map((i) => (
                <div key={i.id} className="row" style={{ gap: 12, padding: "12px 16px", minHeight: 64 }}>
                  <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 16, fontWeight: 500 }}>{i.nome}</span>
                    <span className="mut" style={{ fontSize: 14 }}>{i.estado === "mandado" ? "Retomado" : "Fora da lista de hoje"}</span>
                  </div>
                  <button type="button" className="act" onClick={() => desfazer(i.id)}>Desfazer</button>
                </div>
              ))}
          </div>
        )}
        <div className="det" style={{ overflowY: "auto" }}>
          {atual && (
            <>
              <div className="row" style={{ gap: 16, alignItems: "flex-start" }}>
                <div className="col" style={{ gap: 10, flex: 1 }}>
                  <div className="row" style={{ gap: 12 }}>
                    <h2 className="h2">{atual.nome}</h2>
                    <span className="mut" style={{ fontSize: 15 }}>{atual.contato}</span>
                    <span className="chip warn">{atual.espera}</span>
                  </div>
                  <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>{atual.motivo}</span>
                </div>
                <button type="button" className="btn3" onClick={() => fechar("fora")} style={{ color: "#55595F" }}>Não retomar</button>
              </div>
              <div className="col" style={{ gap: 10 }}>
                <span className="lbl">Última mensagem</span>
                <div className="col" style={{ gap: 4, alignSelf: "flex-start", maxWidth: 660, padding: "12px 18px", borderRadius: 18, background: "#F2F2EF" }}>
                  <span className="mut" style={{ fontSize: 13 }}>{atual.ultimaDe} · {atual.ultimaEm}</span>
                  <span style={{ fontSize: 16, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{atual.ultima}</span>
                </div>
              </div>
              <label className="col" style={{ gap: 10 }}>
                <span className="lbl">Mensagem pronta, edite se quiser</span>
                <textarea className="edit" value={texto} onChange={(e) => setTextos({ ...textos, [atual.id]: e.target.value })} />
              </label>
              <span style={{ flex: 1 }} />
              {abertos[atual.id] ? (
                <div className="row" style={{ gap: 10 }}>
                  <button type="button" className="btn" onClick={() => fechar("mandado")}><Icone nome="check" tam={18} />Já mandei</button>
                  <a className="btn2" href={link} target="_blank" rel="noopener">Abrir de novo</a>
                  <span className="mut" style={{ fontSize: 15, marginLeft: 6 }}>A conversa abriu em outra aba</span>
                </div>
              ) : (
                <div className="row" style={{ gap: 10 }}>
                  <a className="btn wa" href={link} target="_blank" rel="noopener" onClick={() => (setAbertos({ ...abertos, [atual.id]: true }), setUltimo(null))}><Icone nome="whatsapp" />Abrir no WhatsApp Web</a>
                  <Copiar key={atual.id} texto={texto} icone feito="Copiada">Copiar mensagem</Copiar>
                  <button type="button" className="btn2" onClick={() => fechar("mandado")}><Icone nome="check" tam={18} />Já mandei</button>
                </div>
              )}
            </>
          )}
          {!atual && !zerada && (
            <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 18, textAlign: "center" }}>
              <Ilustra nome="vazio" altura={120} centro />
              <h2 className="h2">Nada pendente aqui</h2>
              <button type="button" className="btn2" onClick={() => setAba("todos")}>Ver todos</button>
            </div>
          )}
          {zerada && (
            <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 28, textAlign: "center" }}>
              <Ilustra nome="zerada" altura={150} centro />
              <div className="col" style={{ gap: 10, alignItems: "center" }}>
                <h2 className="h1" style={{ fontSize: 40 }}>{feitos.length ? "Lista zerada" : "Ninguém esperando"}</h2>
                <span className="sub" style={{ fontSize: 17 }}>
                  {mandados === 1 ? "1 paciente retomado hoje. " : mandados ? `${mandados} pacientes retomados hoje. ` : ""}
                  {proxima && `A próxima lista sai ${proxima}.`}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
      {ultimo && !zerada && (
        <div className="snack" role="status" style={{ left: 28 }}>
          <span>{ultimo.aviso}</span>
          <button type="button" onClick={() => desfazer(ultimo.id)}>Desfazer</button>
        </div>
      )}
    </main>
  );
}
