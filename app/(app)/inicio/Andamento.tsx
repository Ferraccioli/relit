import { conectarOutraVez, seguirSemHistorico, tentarHistorico, tentarLeitura } from "@/acoes/clinica";
import { Enviar } from "@/components/Enviar";
import { Icone } from "@/components/Icone";
import type { Previa } from "@/lib/painel.ts";
import type { Numero } from "@/lib/tipos.ts";
import { duracao, ha } from "@/lib/tempo.ts";

type Estado = "feito" | "agora" | "falhou" | "espera";

function Passo({ nome, estado, children }: { nome: string; estado: Estado; children?: React.ReactNode }) {
  const [fundo, cor] = { feito: ["#E6F2EA", "#1E6B3E"], agora: ["#15171B", "#FFFFFF"], falhou: ["#FBEAE8", "#B3261E"], espera: ["#F2F2EF", "#8B8E95"] }[estado];
  return (
    <div className="row" style={{ gap: 14, padding: "14px 0", alignItems: "flex-start", borderTop: "1px solid #ECECE8" }}>
      <span className="avatar" style={{ width: 28, height: 28, background: fundo, color: cor }}>
        {estado === "feito" && <Icone nome="check" tam={16} />}
        {estado === "falhou" && <Icone nome="fechar" tam={16} />}
        {estado === "agora" && <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#FFFFFF" }} />}
      </span>
      <div className="col" style={{ gap: 8, flex: 1, paddingTop: 2 }}>
        <span style={{ fontSize: 16, color: estado === "espera" ? "#8B8E95" : "#15171B" }}>{nome}</span>
        {children}
      </div>
    </div>
  );
}

const Barra = ({ parte, texto }: { parte: number; texto: string }) => (
  <div className="col" style={{ gap: 8, padding: "6px 0" }}>
    <div className="bar">
      <div style={{ width: `${Math.round(parte * 100)}%`, transition: "width .6s" }} />
    </div>
    <span className="mut" style={{ fontSize: 14 }}>{texto}</span>
  </div>
);

const miudo = { height: 40, padding: "0 16px", fontSize: 14 } as const;
const texto = { fontSize: 14, lineHeight: 1.5 } as const;
const mil = (n: number) => n.toLocaleString("pt-BR");

type Props = { numero: Numero; leitura: { feitas: number; total: number } | null; erro: string | null; pronto: boolean; agora: Date };

export function Andamento({ numero: n, leitura, erro, pronto, agora }: Props) {
  const parte = n.total ? n.recebidas / n.total : 0;
  const esperando = !!n.sem_historico_em && !leitura && !pronto;
  const recebido = n.historico === "completo" || !!n.sem_historico_em;
  return (
    <div className="panel col" style={{ gap: 6 }}>
      <span className="h3" style={{ paddingBottom: 12 }}>Andamento</span>
      <Passo nome={n.origem === "arquivo" ? "Arquivo enviado" : "WhatsApp conectado"} estado="feito" />
      <Passo nome={n.origem === "arquivo" ? "Recebendo as conversas" : "Recebendo o histórico"} estado={recebido ? "feito" : n.historico === "recebendo" ? "agora" : "falhou"}>
        {n.historico === "recebendo" && (
          <>
            <Barra parte={parte} texto={n.total ? `${Math.round(parte * 100)}% · ${mil(n.recebidas)} de ${mil(n.total)} conversas` : "Pedindo o histórico ao celular"} />
            <span className="sub" style={texto}>Avisamos por e-mail quando terminar.</span>
          </>
        )}
        {n.historico === "parado" && (
          <>
            <span className="sub" style={texto}>Parou em {Math.round(parte * 100)}% {n.ate ? ha(n.ate, agora) : ""}. Costuma voltar com o WhatsApp aberto no celular.</span>
            <form action={tentarHistorico}>
              <button className="btn" style={miudo}><Icone nome="recarregar" tam={16} />Tentar de novo</button>
            </form>
          </>
        )}
        {n.historico === "recusado" && !n.sem_historico_em && (
          <>
            <span className="sub" style={texto}>O histórico foi recusado no celular. O WhatsApp só envia o histórico uma vez: para tentar de novo, conecte outra vez.</span>
            <form action={conectarOutraVez}>
              <button className="btn" style={miudo}>Conectar de novo</button>
            </form>
          </>
        )}
        {esperando && <span className="sub" style={texto}>Seguindo sem o histórico. O primeiro diagnóstico sai 7 dias depois da conexão.</span>}
      </Passo>
      <Passo nome="Analisando as conversas" estado={pronto ? "feito" : erro ? "falhou" : recebido && !esperando ? "agora" : "espera"}>
        {erro ? (
          <>
            <span className="sub" style={texto}>{erro === "sem-ia" ? "A leitura de conversas reais ainda não foi ligada neste ambiente." : "Parte das conversas não pôde ser lida agora."}</span>
            <form action={tentarLeitura}>
              <button className="btn" style={miudo}><Icone nome="recarregar" tam={16} />Tentar de novo</button>
            </form>
          </>
        ) : (
          !pronto && leitura && leitura.total > 0 && <Barra parte={leitura.feitas / leitura.total} texto={`${mil(leitura.feitas)} de ${mil(leitura.total)} conversas`} />
        )}
      </Passo>
      <Passo nome="Diagnóstico pronto" estado={pronto ? "feito" : "espera"} />
    </div>
  );
}

const Numerao = ({ valor, texto: t }: { valor: string; texto: string }) => (
  <div className="col" style={{ gap: 6 }}>
    <span style={{ fontSize: 40, fontWeight: 300, letterSpacing: -1.4 }}>{valor}</span>
    <span className="mut" style={{ fontSize: 14 }}>{t}</span>
  </div>
);

export function PreviaDoDiagnostico({ p, numero: n }: { p: Previa; numero: Numero }) {
  const parte = n.total ? Math.round((n.recebidas / n.total) * 100) : 0;
  const parada = n.historico === "parado";
  const maior = Math.max(1, ...p.porHora.map((h) => h.n));
  return (
    <div className="panel col" style={{ gap: 26, opacity: parada ? 0.55 : 1 }}>
      <div className="row" style={{ gap: 10 }}>
        <span className="h3">Prévia do diagnóstico</span>
        {parte < 100 && <span className="chip warn">{parada ? `Parada em ${parte}%` : `Parcial · ${parte}% das conversas`}</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }}>
        <Numerao valor={p.n ? `${p.fechada}%` : "–"} texto="chegaram com a clínica fechada" />
        <Numerao valor={p.foraMin === null ? "–" : duracao(p.foraMin)} texto="de espera fora do horário" />
        <Numerao valor={p.n ? mil(p.pararam) : "–"} texto="pararam na última mensagem da clínica" />
      </div>
      <div className="col" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span style={{ fontSize: 15 }}>Conversas por hora do dia</span>
          <span className="row mut" style={{ gap: 8, fontSize: 13 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: "#E8962E" }} />
            clínica fechada
          </span>
        </div>
        <div className="row" style={{ gap: 6, alignItems: "flex-end" }}>
          {p.porHora.map((h) => (
            <div key={h.hora} className="col" style={{ flex: 1, gap: 6, alignItems: "center" }} title={`${h.hora}h: ${h.n} conversas`}>
              <div style={{ width: "100%", height: 120, display: "flex", alignItems: "flex-end" }}>
                <span style={{ width: "100%", height: `${Math.max(2, (h.n / maior) * 100)}%`, borderRadius: "6px 6px 2px 2px", background: h.n && h.fechada ? "#E8962E" : "#D9D8D3", transition: "height .6s" }} />
              </div>
              <span className="mut" style={{ fontSize: 11 }}>{h.hora}h</span>
            </div>
          ))}
        </div>
      </div>
      <div className="col">
        <div className="row" style={{ justifyContent: "space-between", paddingBottom: 6 }}>
          <span style={{ fontSize: 15 }}>Quem retomar primeiro</span>
          <span className="row mut" style={{ gap: 6, fontSize: 13 }}><Icone nome="cadeado" tam={14} />No diagnóstico completo</span>
        </div>
        {[[30, 62], [38, 54], [26, 70]].map(([a, b]) => (
          <div key={a} className="row" style={{ gap: 14, padding: "14px 0", borderTop: "1px solid #ECECE8" }}>
            <span style={{ width: 32, height: 32, borderRadius: "50%", background: "#F2F2EF", flex: "none" }} />
            <div className="col" style={{ gap: 7, flex: 1 }}>
              <span style={{ height: 10, width: `${a}%`, borderRadius: 5, background: "#ECECE8" }} />
              <span style={{ height: 10, width: `${b}%`, borderRadius: 5, background: "#F2F2EF" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SemHistorico({ seguiu }: { seguiu: boolean }) {
  return (
    <div className="panel col" style={{ gap: 16, alignItems: "flex-start" }}>
      <span className="h3">Sem o histórico</span>
      <span className="sub" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 440 }}>O Relit analisa as conversas novas a partir de hoje. O primeiro diagnóstico sai em 7 dias.</span>
      {seguiu ? (
        <span className="chip ok" style={{ height: 36, padding: "0 14px", fontSize: 14 }}><Icone nome="ok" tam={16} />Combinado. Avisamos por e-mail quando sair.</span>
      ) : (
        <Enviar acao={seguirSemHistorico} className="btn2" feito="Combinado">Seguir sem histórico</Enviar>
      )}
    </div>
  );
}
