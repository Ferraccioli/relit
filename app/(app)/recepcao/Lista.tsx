"use client";
import { useEffect, useState } from "react";
import { darRetorno, devolver, marcarLido, resolver } from "@/acoes/lista";
import { type Analise, BotaoAnalisar, UltimaAnalise } from "@/components/Analisar";
import { BotaoGerar, useGerar } from "@/components/Gerar";
import { FiltroNumero } from "@/components/FiltroNumero";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Selo } from "@/components/Partes";
import type { Nivel } from "@/lib/motor.ts";
import { Topo } from "@/components/Topo";
import type { ItemDaLista } from "@/lib/painel.ts";

type Item = Pick<ItemDaLista, "id" | "chance" | "estado" | "nome" | "telefone" | "motivo" | "ultima" | "mensagem" | "nota"> & { episodio: string; nivel: Nivel; valor: string; conta?: string; lido: boolean; numero: string; contato: string; prazo: string; vencido: boolean; ultimaDe: string; ultimaEm: string };
type Aba = "todos" | Nivel;
type Props = { itens: Item[]; dia: string; diaSo: string; numeros: { id: string; nome: string }[]; analise: Analise; primeiro: string | null; faixa?: React.ReactNode };

const ABAS: [Aba, string][] = [["todos", "Todos"], ["alto", "Alto potencial"], ["medio", "Médio"], ["baixo", "Baixo"]];

export function Lista({ itens, dia, diaSo, numeros, analise, primeiro, faixa }: Props) {
  const [aba, setAba] = useState<Aba>("todos");
  const [numero, setNumero] = useState("");
  const [escolhido, setEscolhido] = useState<string | null>(primeiro);
  const [lidos, setLidos] = useState<Record<string, boolean>>({});
  const [textos, setTextos] = useState<Record<string, string>>({});
  const { geradas, estado, gerar } = useGerar();
  const [ultimo, setUltimo] = useState<{ id: string; aviso: string } | null>(null);
  // O clique vale na hora; o servidor confirma na próxima versão da tela.
  const [mudados, setMudados] = useState<Record<string, Item["estado"]>>({});

  const todos = itens.filter((i) => !numero || i.numero === numero).map((i) => ({ ...i, estado: mudados[i.id] ?? i.estado }));
  const pendentes = todos.filter((i) => i.estado === "aberto");
  const feitos = todos.filter((i) => i.estado !== "aberto");
  const daAba = (l: Item[]) => (aba === "todos" ? l : l.filter((i) => i.nivel === aba));
  const naAba = daAba(pendentes);
  const feitosNaAba = daAba(feitos);
  const atual: Item | undefined = [...naAba, ...feitosNaAba].find((i) => i.id === escolhido) ?? naAba[0];
  const pronta = atual ? (geradas[atual.episodio] ?? atual.mensagem) : "";
  const texto = atual ? (textos[atual.id] ?? pronta) : "";
  const pendente = atual?.estado === "aberto";
  const zerada = !pendentes.length;
  const aberto = atual?.id;
  const falta = !!atual && !atual.lido && !lidos[atual.id];
  useEffect(() => {
    if (aberto && falta) void marcarLido(aberto);
  }, [aberto, falta]);
  const abrir = (id: string) => {
    setLidos({ ...lidos, ...(aberto && { [aberto]: true }), [id]: true });
    setEscolhido(id);
    setUltimo(null);
  };
  const mandados = feitos.filter((i) => i.estado === "mandado").length;

  const fechar = (como: "mandado" | "fora") => {
    if (!atual) return;
    const i = naAba.indexOf(atual);
    setEscolhido((naAba[i + 1] ?? naAba[i - 1])?.id ?? null);
    setMudados({ ...mudados, [atual.id]: como });
    setUltimo({ id: atual.id, aviso: `${como === "mandado" ? "Retomado" : "Fora da lista"}: ${atual.nome}` });
    void resolver(atual.id, como, texto);
  };
  // A mensagem gerada troca o que estava escrito. Se não sair, o texto da recepção continua.
  const escrever = async (i: Item) => {
    if (await gerar(i.episodio)) setTextos((t) => Object.fromEntries(Object.entries(t).filter(([id]) => id !== i.id)));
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
        sub={zerada ? diaSo : dia}
        lado={<><UltimaAnalise {...analise} /><BotaoAnalisar {...analise} className="btn2" estilo={{ height: 44, fontSize: 14 }} /></>}
      />
      {faixa}
      {!zerada && (
        <div className="row" style={{ justifyContent: "space-between", gap: 16 }}>
          <div className="tabs" role="tablist">
            {ABAS.map(([chave, nome]) => (
              <button key={chave} type="button" role="tab" aria-selected={aba === chave} className={aba === chave ? "on" : ""} onClick={() => (setAba(chave), setEscolhido(null), setUltimo(null))}>
                {nome}
                <span className="n">{chave === "todos" ? pendentes.length : pendentes.filter((i) => i.nivel === chave).length}</span>
              </button>
            ))}
          </div>
          <FiltroNumero numeros={numeros} valor={numero} mudar={(id) => (setNumero(id), setEscolhido(null), setUltimo(null))} />
        </div>
      )}
      <div className="row" style={{ flex: 1, minHeight: 0, alignItems: "stretch", gap: 16 }}>
        {(!zerada || feitos.length > 0) && (
          <div className="list">
            {naAba.map((i) => {
              const novo = i !== atual && !i.lido && !lidos[i.id];
              return (
                <button key={i.id} type="button" className={i === atual ? "it on" : "it"} aria-current={i === atual || undefined} onClick={() => abrir(i.id)}>
                  <span className="top" style={{ alignItems: "center" }}>
                    <span className="row" style={{ gap: 8, minWidth: 0 }}>
                      <span role={novo ? "img" : undefined} aria-label={novo ? "Não lido" : undefined} style={{ flex: "none", width: 8, height: 8, borderRadius: "50%", background: novo ? "#E8962E" : "transparent" }} />
                      <span style={{ fontSize: 16, fontWeight: novo ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.nome}</span>
                    </span>
                    <Selo chance={i.chance}>{i.valor && ` · ${i.valor}`}</Selo>
                  </span>
                  <span className="top" style={{ alignItems: "flex-start" }}>
                    <span style={{ fontSize: 14, lineHeight: 1.4, color: "#55595F" }}>{i.motivo}</span>
                    <Prazo {...i} />
                  </span>
                </button>
              );
            })}
            {feitosNaAba.length > 0 && <h2 className="lbl" style={{ padding: naAba.length ? "20px 16px 6px" : "12px 16px 6px", fontWeight: 400 }}>Feitos hoje</h2>}
            {feitosNaAba.map((i) => (
              <div key={i.id} className={i === atual ? "it on" : "it"} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 0, paddingRight: 16 }}>
                <button type="button" className="col" aria-current={i === atual || undefined} onClick={() => abrir(i.id)} style={{ gap: 3, flex: 1, minWidth: 0, padding: "12px 0 12px 16px", border: "none", background: "none", textAlign: "left", color: "#15171B" }}>
                  <span style={{ fontSize: 16, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.nome}</span>
                  <span className="mut" style={{ fontSize: 14 }}>{i.estado === "mandado" ? "Retomado" : "Fora da lista de hoje"}</span>
                </button>
                <button type="button" className="act" aria-label={`Desfazer: ${i.nome}`} onClick={() => desfazer(i.id)}>Desfazer</button>
              </div>
            ))}
          </div>
        )}
        <div className="det" style={{ overflowY: "auto" }}>
          {atual && (
            <>
              <div className="row" style={{ gap: 16, alignItems: "flex-start" }}>
                <div className="col" style={{ gap: 10, flex: 1 }}>
                  <div className="row" style={{ gap: 12, alignItems: "baseline" }}>
                    <h2 className="h2">{atual.nome}</h2>
                    <span className="mut" style={{ fontSize: 15 }}>{atual.contato}</span>
                  </div>
                  <div className="row" style={{ gap: 10 }}>
                    <Selo chance={atual.chance} conta={atual.conta}>{atual.valor && ` · pode render ${atual.valor}`}</Selo>
                    {pendente && <span className="mut" style={{ fontSize: 14 }}>Prazo de retorno: <Prazo {...atual} tam={14} /></span>}
                  </div>
                  <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>{atual.motivo}</span>
                </div>
                {pendente && <button type="button" className="btn3" onClick={() => fechar("fora")} style={{ color: "#55595F" }}>Não retomar</button>}
              </div>
              {/* Retomado e já enviado: a última da conversa é a própria mensagem. */}
              {(pendente || atual.ultima.trim() !== texto.trim()) && <div className="col" style={{ gap: 10 }}>
                <span className="lbl">Última mensagem</span>
                <div className="col" style={{ gap: 4, alignSelf: "flex-start", maxWidth: 660, padding: "12px 18px", borderRadius: 18, background: "#F2F2EF" }}>
                  <span className="mut" style={{ fontSize: 13 }}>{atual.ultimaDe} · {atual.ultimaEm}</span>
                  <span style={{ fontSize: 16, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{atual.ultima}</span>
                </div>
              </div>}
              {!pendente && texto.trim() && <Feita key={atual.id} texto={texto} link={atual.estado === "mandado" ? link : undefined} />}
              {pendente && <><label className="col" style={{ gap: 10, flex: "0 1 198px", minHeight: 128 }}>
                <span className="lbl">{pronta ? "Mensagem pronta, edite se quiser" : "Mensagem"}</span>
                <textarea className="edit" value={texto} readOnly={estado[atual.episodio] === "gerando"} placeholder="Gere uma mensagem pronta ou escreva a sua." onChange={(e) => setTextos({ ...textos, [atual.id]: e.target.value })} />
              </label>
              {pronta ? <Serve key={atual.id} id={atual.id} nota={atual.nota} /> : <BotaoGerar principal estado={estado[atual.episodio]} gerar={() => void escrever(atual)} />}
              <span style={{ flex: 1 }} />
              <div className="row" style={{ gap: 10 }}>
                <a className={texto.trim() ? "btn wa" : "btn2"} href={link} target="_blank" rel="noopener" onClick={() => fechar("mandado")}><Icone nome="whatsapp" />Abrir no WhatsApp Web</a>
                <button type="button" className="btn2" disabled={!texto.trim()} onClick={() => void navigator.clipboard.writeText(texto).then(() => fechar("mandado"))}><Icone nome="copiar" tam={18} />Copiar mensagem</button>
              </div></>}
            </>
          )}
          {!atual && !zerada && (
            <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 18, textAlign: "center" }}>
              <Ilustra nome="vazio" altura={120} centro />
              <h2 className="h2">Nada pendente aqui</h2>
              <button type="button" className="btn2" onClick={() => setAba("todos")}>Ver todos</button>
            </div>
          )}
          {!atual && zerada && (
            <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 28, textAlign: "center" }}>
              <Ilustra nome="zerada" altura={150} centro />
              <div className="col" style={{ gap: 10, alignItems: "center" }}>
                <h2 className="h1" style={{ fontSize: 40 }}>{feitos.length ? "Lista zerada" : "Ninguém esperando"}</h2>
                <span className="sub" style={{ fontSize: 17 }}>
                  {mandados === 1 ? "1 paciente retomado hoje. " : mandados ? `${mandados} pacientes retomados hoje. ` : ""}
                  Peça uma nova análise quando quiser.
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

const Prazo = ({ prazo, vencido, tam = 13 }: { prazo: string; vencido: boolean; tam?: number }) => <span style={{ fontSize: tam, whiteSpace: "nowrap", color: vencido ? "#B3261E" : "#6B6F77" }}>{prazo}</span>;

/** A mensagem de quem já saiu da lista, para reler ou usar de novo. Copiar aqui não conta outra retomada. */
function Feita({ texto, link }: { texto: string; link?: string }) {
  const [copiada, setCopiada] = useState(false);
  return (
    <>
      <div className="col" style={{ gap: 10 }}>
        <span className="lbl">Sua mensagem</span>
        <span style={{ maxWidth: 660, padding: "12px 18px", borderRadius: 18, border: "1px solid #E2E1DC", fontSize: 16, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{texto}</span>
      </div>
      <span style={{ flex: 1 }} />
      <div className="row" style={{ gap: 10 }}>
        {link && <a className="btn2" href={link} target="_blank" rel="noopener"><Icone nome="whatsapp" />Abrir no WhatsApp Web</a>}
        <button type="button" className="btn2" onClick={() => void navigator.clipboard.writeText(texto).then(() => setCopiada(true))}><Icone nome={copiada ? "check" : "copiar"} tam={18} />{copiada ? "Mensagem copiada" : "Copiar mensagem"}</button>
      </div>
    </>
  );
}

/** Nota da mensagem pronta. O que a recepção escreve ensina as próximas. */
function Serve({ id, nota: inicial }: { id: string; nota: Item["nota"] }) {
  const [nota, setNota] = useState(inicial);
  const [escrevendo, setEscrevendo] = useState(false);
  const [texto, setTexto] = useState("");
  const avaliar = (n: "boa" | "ruim") => {
    const nova = nota === n ? null : n;
    setNota(nova);
    setEscrevendo(nova === "ruim");
    void darRetorno(id, nova, texto);
  };
  const guardar = () => {
    if (!texto.trim()) return;
    // Quem só escreve está pedindo mudança.
    setNota(nota ?? "ruim");
    void darRetorno(id, nota ?? "ruim", texto);
  };
  return (
    <div className="col" style={{ gap: 12, maxWidth: 660 }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="mut" style={{ fontSize: 14 }}>A mensagem serve?</span>
        {([["boa", "Serve", "joinha"], ["ruim", "Não serve", "joinhaBaixo"]] as const).map(([n, rotulo, icone]) => (
          <button key={n} type="button" className={nota === n ? "redondo on" : "redondo"} aria-label={rotulo} title={rotulo} aria-pressed={nota === n} onClick={() => avaliar(n)}><Icone nome={icone} tam={18} /></button>
        ))}
        <button type="button" className="act" aria-expanded={escrevendo} onClick={() => setEscrevendo(!escrevendo)}>Escrever</button>
        <span className="mut" role="status" style={{ fontSize: 13 }}>{nota && "Obrigado, isso ensina as próximas mensagens"}</span>
      </div>
      {escrevendo && <input className="opina" type="text" maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={guardar} onKeyDown={(e) => e.key === "Enter" && guardar()} aria-label="O que mudaria na mensagem" placeholder="O que faltou ou o que você mudaria?" />}
    </div>
  );
}
