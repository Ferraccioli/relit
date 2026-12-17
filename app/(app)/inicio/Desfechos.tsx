"use client";
import { startTransition, useOptimistic, useState } from "react";
import { marcarDesfecho } from "@/acoes/lista";
import { Icone } from "@/components/Icone";
import { Janela } from "@/components/Pecas";
import type { SemDesfecho } from "@/lib/painel.ts";

const RAZOES = ["Achou caro", "Parou de responder", "Marcou em outro lugar", "Horário não serviu", "Outro motivo"];
const ROTULO = { agendou: "Agendou", nao: "Não marcou", andamento: "Em andamento" };
const COR = { agendou: "ok", nao: "bad", andamento: "neu" };

type Linha = SemDesfecho & { retomado: string };

const contar = (n: number) => (n === 0 ? "Tudo marcado" : n === 1 ? "1 conversa sem desfecho" : `${n} conversas sem desfecho`);

function useDesfechos(itens: Linha[]) {
  const [linhas, aplicar] = useOptimistic(itens, (l: Linha[], x: Partial<Linha> & { id: string }) => l.map((i) => (i.id === x.id ? { ...i, ...x } : i)));
  const marcar = (id: string, desfecho: Linha["desfecho"], razao: string | null = null) =>
    startTransition(async () => {
      aplicar({ id, desfecho, razao });
      await marcarDesfecho(id, desfecho, razao);
    });
  return { linhas, marcar, faltam: linhas.filter((l) => !l.desfecho).length };
}

function Linhas({ linhas, marcar }: Pick<ReturnType<typeof useDesfechos>, "linhas" | "marcar">) {
  const [perguntando, setPerguntando] = useState<string | null>(null);
  return linhas.map((d) => {
    const ask = perguntando === d.id && !d.desfecho;
    return (
      <div key={d.id} className="col" style={{ gap: 12, padding: "14px 0", borderTop: "1px solid #ECECE8", minHeight: 72, justifyContent: "center" }}>
        <div className="row" style={{ gap: 8 }}>
          <div className="col" style={{ gap: 2, flex: 1 }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>{/^final/i.test(d.nome) || !d.final ? d.nome : `${d.nome} · final ${d.final}`}</span>
            <span className="mut" style={{ fontSize: 14 }}>{[d.pedido, d.retomado].filter(Boolean).join(", ")}</span>
          </div>
          {d.desfecho ? (
            <div className="row" style={{ gap: 14 }}>
              <span className={`chip ${COR[d.desfecho]}`}>{ROTULO[d.desfecho]}{d.razao ? `: ${d.razao.toLowerCase()}` : ""}</span>
              <button type="button" className="btn3" style={{ height: 36, fontSize: 14 }} onClick={() => marcar(d.id, null)}>Desfazer</button>
            </div>
          ) : ask ? (
            <button type="button" className="btn3" style={{ height: 36, fontSize: 14 }} onClick={() => setPerguntando(null)}>Voltar</button>
          ) : (
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="act" onClick={() => marcar(d.id, "agendou")}>Agendou</button>
              <button type="button" className="act" onClick={() => setPerguntando(d.id)}>Não marcou</button>
              <button type="button" className="act" onClick={() => marcar(d.id, "andamento")}>Em andamento</button>
            </div>
          )}
        </div>
        {ask && (
          <div className="col" style={{ gap: 10, paddingBottom: 4 }}>
            <span className="mut" style={{ fontSize: 14 }}>Por que não marcou?</span>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {RAZOES.map((r) => (
                <button type="button" key={r} className="act" onClick={() => (setPerguntando(null), marcar(d.id, "nao", r))}>{r}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  });
}

export function ComoTerminou({ itens }: { itens: Linha[] }) {
  const { linhas, marcar, faltam } = useDesfechos(itens);
  return (
    <div className="panel col" style={{ gap: 6 }}>
      <div className="row" style={{ justifyContent: "space-between", paddingBottom: 10 }}>
        <span className="h3">Como terminou?</span>
        {linhas.length > 0 && <span className="mut" style={{ fontSize: 14 }}>{contar(faltam)}</span>}
      </div>
      {linhas.length ? (
        <Linhas linhas={linhas} marcar={marcar} />
      ) : (
        <div className="row" style={{ gap: 16, padding: "28px 0 8px", borderTop: "1px solid #ECECE8" }}>
          <Icone nome="ok" tam={22} cor="#1E6B3E" />
          <div className="col" style={{ gap: 3 }}>
            <span style={{ fontSize: 16 }}>Tudo marcado</span>
            <span className="mut" style={{ fontSize: 14 }}>Quem a recepção retomar hoje aparece aqui amanhã</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function PendenciaDesfechos({ itens, periodo }: { itens: Linha[]; periodo: string }) {
  const [aberta, setAberta] = useState(false);
  const { linhas, marcar, faltam } = useDesfechos(itens);
  return (
    <div className="pend">
      <span className="pico w"><Icone nome="balao" tam={18} /></span>
      <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 500 }}>{contar(faltam)}</span>
        <span className="mut" style={{ fontSize: 13 }}>{periodo}</span>
      </div>
      <button type="button" className="act" onClick={() => setAberta(true)}>{faltam ? "Marcar" : "Ver"}</button>
      {aberta && (
        <Janela titulo="Como terminou?" largura={720} gap={20} fechar={() => setAberta(false)}>
          <div className="col"><Linhas linhas={linhas} marcar={marcar} /></div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="mut" style={{ fontSize: 15 }}>{contar(faltam)}</span>
            <button type="button" className="btn" onClick={() => setAberta(false)}>Pronto</button>
          </div>
        </Janela>
      )}
    </div>
  );
}
