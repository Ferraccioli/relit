import { type Chance, type Horario, TEMPERATURA } from "@/lib/motor.ts";

/** Barra de proporção com rótulo e valor em cima. */
export function Barra({ nome, valor, parte, cor, apoio, forte }: { nome: string; valor: string; parte: number; cor?: string; apoio?: string; forte?: boolean }) {
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 15 }}>
        <span>{nome}</span>
        <span className={forte ? undefined : "mut"}>{valor}</span>
      </div>
      <div className="bar">
        <div style={{ width: `${Math.min(100, parte > 0 ? Math.max(1.2, parte * 100) : 0)}%`, background: cor }} />
      </div>
      {apoio && <span className="mut" style={{ fontSize: 13 }}>{apoio}</span>}
    </div>
  );
}

type Fatia = { rotulo: string; titulo: string; total: number; agendou: number; nao: number; fechado?: boolean; hoje?: boolean };

/** Colunas de retomados: marcaram embaixo, não marcaram no meio, ainda conversando em cima. */
export function Colunas({ fatias, semana, altura }: { fatias: Fatia[]; semana?: boolean; altura?: number }) {
  const maior = Math.max(5, ...fatias.map((f) => f.total));
  const parte = (n: number, total: number) => `${Math.round((n / total) * 100)}%`;
  return (
    <div className={semana ? "chart wk" : "chart"} style={{ gridTemplateColumns: `repeat(${fatias.length}, 1fr)`, height: altura }}>
      {fatias.map((f) => (
        <div key={f.rotulo} className="day">
          <div className="slot">
            {f.fechado && !f.total && (
              <span className="dl" style={{ paddingBottom: 6, fontSize: 11 }}>fechado</span>
            )}
            {f.total > 0 && (
              <div className="stk" style={{ height: `${Math.max(6, (f.total / maior) * 92)}%` }} title={`${f.titulo}: ${f.total} ${f.total === 1 ? "retomado" : "retomados"}, ${f.agendou} marcaram, ${f.nao} não marcaram`}>
                <span className="sd" style={{ flex: 1 }} />
                <span className="p" style={{ height: parte(f.nao, f.total) }} />
                <span className="a" style={{ height: parte(f.agendou, f.total) }} />
              </div>
            )}
          </div>
          <span className={f.hoje ? "dl hj" : "dl"}>{f.rotulo}</span>
        </div>
      ))}
    </div>
  );
}

export function Legenda({ agendou, nao, conversando }: { agendou: number; nao: number; conversando: number }) {
  return (
    <div className="row" style={{ gap: 16 }}>
      {([["#15171B", "Marcaram", agendou], ["#D9634A", "Não marcaram", nao], ["#F5C98E", "Ainda conversando", conversando]] as const).map(([cor, nome, n]) => (
        <span key={nome} className="leg">
          <i style={{ background: cor }} />
          {nome} {n}
        </span>
      ))}
    </div>
  );
}

/** Selo da temperatura do paciente, com o valor ao lado quando couber. `conta` vira a dica. */
export const Selo = ({ chance, conta, children }: { chance: Chance; conta?: string; children?: React.ReactNode }) => <span className={`selo ${chance}`} title={conta}>{TEMPERATURA[chance]}{children}</span>;

/** Conta por trás da faixa de valor, para a dica do número. */
export const contaDoValor = (linhas: { servico: { nome: string; preco: number }; parados: number; taxa: { de: number; ate: number }; vale: number }[]) =>
  linhas.map((l) => `${l.parados} de ${l.servico.nome.toLowerCase()}: marcam ${l.taxa.de} a ${l.taxa.ate} em 10, ${l.vale === l.servico.preco ? "a" : "valem"} R$ ${Math.round(l.vale).toLocaleString("pt-BR")}`).join(". ");

const DIAS = [[1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"], [0, "Dom"]] as const;
const HORAS = Array.from({ length: 16 }, (_, i) => i + 7);

/** Conversas por dia da semana e hora, das 7h às 22h. A cor separa clínica aberta de fechada. */
export function MapaDeChegada({ mapa, horario }: { mapa: Map<string, number>; horario: Horario }) {
  const maior = Math.max(1, ...mapa.values());
  return (
    <div className="heat">
      <span />
      {HORAS.map((h) => <span key={h} className="hl">{h % 3 === 1 ? `${h}h` : ""}</span>)}
      {DIAS.flatMap(([dia, nome]) => {
        const turno = horario[dia];
        return [<span key={nome} className="dl">{nome}</span>, ...HORAS.map((h) => {
          const n = mapa.get(`${dia}-${h}`) ?? 0;
          const aberta = turno.ligado && h >= Number(turno.abre.slice(0, 2)) && h < Number(turno.fecha.slice(0, 2));
          const forca = (0.06 + 0.94 * (n / maior)).toFixed(2);
          return <span key={`${dia}-${h}`} className="c" style={{ background: aberta ? `rgba(21,23,27,${Number(forca) * 0.6})` : `rgba(232,150,46,${forca})` }} title={`${nome}, ${h}h: ${n === 1 ? "1 conversa" : `${n} conversas`}`} />;
        })];
      })}
    </div>
  );
}
