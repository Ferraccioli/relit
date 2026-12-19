import type { Metadata } from "next";
import Link from "next/link";
import { manterPlano } from "@/acoes/pagamento";
import { Icone, type NomeIcone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Barra } from "@/components/Partes";
import { Pausada } from "@/components/Pausada";
import { Enviar } from "@/components/Enviar";
import { Tela } from "@/components/Tela";
import { type Pagamento, faturas, temMesGratis } from "@/lib/cobranca.ts";
import { BotaoAnalisar } from "@/components/Analisar";
import { precoCheio } from "@/lib/dinheiro.ts";
import { lerDiagnostico, quemRetomar, resumir } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { analiseDe, lerNumeros, lerServicos, usoDoMes } from "@/lib/sincronia.ts";
import { dataCurta, diaDoMes, inicioDoMes, nomeDoMes } from "@/lib/tempo.ts";
import { type Clinica, LIMITE, PRECO } from "@/lib/tipos.ts";
import { ComecarAcompanhamento } from "../diagnostico/Fim";
import { TrocarCartao } from "./Janelas";

export const metadata: Metadata = { title: "Plano e cobrança" };
export const maxDuration = 300;

const mil = (n: number) => n.toLocaleString("pt-BR");

export default async function Plano() {
  const { clinica: c, usuario, agora } = await prepararGestao();
  if (c.assinatura === "pausada") {
    const dia = c.recusada_em ?? agora;
    return <Pausada dia={diaDoMes(dia)} mes={nomeDoMes(dia)} gestao email={usuario.email} />;
  }
  const [contas, gratis] = await Promise.all([faturas(c.id), lerDiagnostico(c.id, "gratis")]);
  return (
    <Tela titulo="Plano e cobrança">
      {c.plano === "acompanhamento" ? <Acompanhamento c={c} email={usuario.email} agora={agora} /> : c.plano === "diagnostico" ? <DiagnosticoPago c={c} email={usuario.email} contas={contas} /> : <Gratis feito={gratis?.pronto_em ?? null} />}
      <Faturas contas={contas} gratis={gratis?.pronto_em ?? null} />
    </Tela>
  );
}

function SeuPlano({ nome, chip }: { nome: string; chip: React.ReactNode }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
      <div className="col" style={{ gap: 6 }}>
        <span className="mut" style={{ fontSize: 14 }}>Seu plano</span>
        <span style={{ fontSize: 28, letterSpacing: -0.8 }}>{nome}</span>
      </div>
      {chip}
    </div>
  );
}

function Preco({ valor, por, lado, sob }: { valor: string; por: string; lado: string; sob: string }) {
  return (
    <div className="row" style={{ gap: 40 }}>
      <div className="col" style={{ gap: 4 }}>
        <span style={{ fontSize: 40, fontWeight: 300, letterSpacing: -1.5 }}>{valor}</span>
        <span className="mut" style={{ fontSize: 14 }}>{por}</span>
      </div>
      <div className="col" style={{ gap: 4 }}>
        <span style={{ fontSize: 18 }}>{lado}</span>
        <span className="mut" style={{ fontSize: 14 }}>{sob}</span>
      </div>
    </div>
  );
}

function Linha({ icone, nome, sob, children }: { icone: NomeIcone; nome: string; sob: string; children: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 14 }}>
      <div className="avatar" style={{ width: 40, height: 40, background: "#F2F2EF" }}><Icone nome={icone} /></div>
      <div className="col" style={{ gap: 2, flex: 1 }}>
        <span style={{ fontSize: 15 }}>{nome}</span>
        <span className="mut" style={{ fontSize: 13 }}>{sob}</span>
      </div>
      {children}
    </div>
  );
}

const CartaoSalvo = ({ c, email }: { c: Clinica; email: string }) => (
  <div className="col" style={{ gap: 14, paddingTop: 20, borderTop: "1px solid #ECECE8" }}>
    <span className="h3">Pagamento</span>
    <Linha icone="cartao" nome={c.cartao ? `${c.cartao.bandeira} final ${c.cartao.final}` : "Nenhum cartão salvo"} sob={c.cartao ? `Vence em ${c.cartao.validade}` : "Pix e boleto também valem"}>
      <TrocarCartao tem={!!c.cartao} email={email} />
    </Linha>
  </div>
);

async function Acompanhamento({ c, email, agora }: { c: Clinica; email: string; agora: Date }) {
  const [uso, numeros] = await Promise.all([usoDoMes(c.id, agora), lerNumeros(c.id)]);
  const ligados = numeros.filter((n) => n.conectado).length;
  const ate = c.vale_ate ? diaDoMes(c.vale_ate) : "";
  const chip = c.assinatura === "cancelada" ? <span className="chip warn">Cancelada</span> : c.assinatura === "recusada" ? <span className="chip bad">Pagamento recusado</span> : <span className="chip ok">Ativo</span>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16 }}>
      <div className="panel col" style={{ gap: 28 }}>
        <SeuPlano nome="Acompanhamento" chip={chip} />
        <Preco valor={precoCheio(PRECO.acompanhamento)} por="por mês" lado={ate} sob={c.assinatura === "cancelada" ? "último dia de acesso" : c.assinatura === "recusada" ? "cobrança que não passou" : "próxima cobrança"} />
        {c.assinatura === "cancelada" ? (
          <div className="row"><Enviar acao={manterPlano} feito="Plano mantido" className="btn">Manter o plano</Enviar></div>
        ) : (
          <div className="row" style={{ gap: 10 }}>
            {c.assinatura === "recusada" ? <Link href="/pagamento?produto=acompanhamento" className="btn">Atualizar pagamento</Link> : <Link href="/planos" className="btn">Mudar plano</Link>}
            <BotaoAnalisar {...analiseDe(c, agora)} className="btn2" />
          </div>
        )}
      </div>
      <div className="panel col" style={{ gap: 22 }}>
        <span className="h3">Uso deste mês</span>
        <div className="col" style={{ gap: 8 }}>
          <Barra forte nome="Conversas analisadas" valor={`${mil(uso)} de ${mil(LIMITE.mes)}`} parte={uso / LIMITE.mes} />
          <span className="mut" style={{ fontSize: 13 }}>Cada análise lê as conversas dos últimos 30 dias. O limite volta a {mil(LIMITE.mes)} em {diaDoMes(inicioDoMes(agora, 1))}.</span>
        </div>
        <Barra forte nome="Números conectados" valor={`${ligados} de ${numeros.length}`} parte={ligados / Math.max(1, numeros.length)} />
        <CartaoSalvo c={c} email={email} />
      </div>
    </div>
  );
}

async function DiagnosticoPago({ c, email, contas }: { c: Clinica; email: string; contas: Pagamento[] }) {
  const [d, mesGratis, servicos] = await Promise.all([lerDiagnostico(c.id, "completo"), temMesGratis(c.id), lerServicos(c.id)]);
  const retomar = d?.retrato ? (await quemRetomar(resumir(d.retrato, c, servicos, d.ate).parados, servicos, d.ate)).length : null;
  const pago = contas.find((x) => x.produto === "diagnostico" && x.pago_em);
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16 }}>
        <div className="panel col" style={{ gap: 24, justifyContent: "space-between" }}>
          <SeuPlano nome="Diagnóstico completo" chip={<span className="chip ok">Pago{pago?.pago_em ? ` em ${dataCurta(pago.pago_em)}` : ""}</span>} />
          <Preco valor={precoCheio(PRECO.diagnostico)} por="pagamento único" lado={d?.retrato ? `${mil(d.retrato.length)} conversas` : "Lendo as conversas"} sob={d ? `de ${diaDoMes(d.de)} a ${diaDoMes(d.ate)}` : ""} />
          <div className="row"><Link href="/diagnostico" className="btn2">Abrir diagnóstico</Link></div>
        </div>
        <div className="panel col" style={{ gap: 20 }}>
          <span className="h3">Incluído</span>
          <Linha icone="balao" nome="Motivos de perda e objeções" sob={d?.retrato ? `Lidos nas ${mil(d.retrato.length)} conversas` : "Lendo as conversas"}><Link href="/diagnostico" className="btn2" style={{ height: 40, fontSize: 14 }}>Abrir</Link></Linha>
          <Linha icone="lista" nome="Lista de quem retomar" sob={retomar === null ? "Com a mensagem a um clique" : `${mil(retomar)} ${retomar === 1 ? "conversa" : "conversas"}, com a mensagem a um clique`}><Link href="/diagnostico" className="btn2" style={{ height: 40, fontSize: 14 }}>Abrir</Link></Linha>
          <CartaoSalvo c={c} email={email} />
        </div>
      </div>
      {mesGratis && (
        <div className="quente row" style={{ gap: 24, padding: "24px 28px", background: "radial-gradient(90% 160% at 92% 10%, #FFC67A 0%, #FBE3C2 42%, #F7EFE4 100%)" }}>
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span style={{ fontSize: 20, letterSpacing: -0.4 }}>Seu primeiro mês de acompanhamento é grátis</span>
            <span style={{ fontSize: 15, color: "#6A4210" }}>A recepção pede a análise quando quiser e recebe a lista em ordem de potencial.</span>
          </div>
          <ComecarAcompanhamento mesGratis cartao={c.cartao && `${c.cartao.bandeira} final ${c.cartao.final}`} />
        </div>
      )}
    </>
  );
}

function Gratis({ feito }: { feito: Date | null }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16 }}>
      <div className="panel col" style={{ gap: 24 }}>
        <SeuPlano nome="Diagnóstico grátis" chip={<span className="chip neu">{feito ? `Feito em ${dataCurta(feito)}` : "Em andamento"}</span>} />
        <span className="sub" style={{ fontSize: 16, lineHeight: 1.5, maxWidth: 460 }}>No diagnóstico completo, a lista de quem retomar em ordem de potencial, com o primeiro mês de acompanhamento grátis.</span>
        <div className="row" style={{ gap: 10 }}>
          <Link href="/pagamento?produto=diagnostico" className="btn">Gerar diagnóstico completo</Link>
          <Link href="/planos" className="btn2">Ver planos</Link>
          <Link href={feito ? "/diagnostico" : "/inicio"} className="btn2">{feito ? "Abrir meu relatório" : "Ver andamento"}</Link>
        </div>
      </div>
      <div className="panel col" style={{ gap: 18 }}>
        <span className="h3">Pagamento</span>
        <div className="row" style={{ gap: 16, padding: 20, borderRadius: 18, background: "#F7F7F5" }}>
          <div className="avatar" style={{ width: 44, height: 44, background: "#FFFFFF", color: "#8B8E95" }}><Icone nome="cartao" /></div>
          <div className="col" style={{ gap: 2, flex: 1 }}>
            <span style={{ fontSize: 15 }}>Nenhum cartão salvo</span>
            <span className="mut" style={{ fontSize: 13 }}>Pix e boleto também valem</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const ITEM = { gratis: "Diagnóstico grátis", diagnostico: "Diagnóstico completo", acompanhamento: "Acompanhamento" } as const;

function Faturas({ contas, gratis }: { contas: Pagamento[]; gratis: Date | null }) {
  return (
    <div className="panel col" style={{ gap: 8 }}>
      <span className="h3" style={{ paddingBottom: 12 }}>Faturas</span>
      <table className="tbl">
        <thead><tr><th>Data</th><th>Item</th><th>Valor</th><th>Situação</th><th /></tr></thead>
        <tbody>
          {contas.map((f) => (
            <tr key={f.id}>
              <td>{diaDoMes(f.pago_em ?? f.criado_em)}</td>
              <td className="mut">{ITEM[f.produto]}{f.metodo === "credito" ? ", mês grátis com o diagnóstico" : ""}</td>
              <td>{precoCheio(Number(f.valor))}</td>
              <td><span className={`chip ${f.metodo === "credito" ? "neu" : f.estado === "pago" ? "ok" : f.estado === "recusado" ? "bad" : "warn"}`}>{f.metodo === "credito" ? "Sem cobrança" : f.estado === "pago" ? "Paga" : f.estado === "recusado" ? "Recusada" : "Esperando o pagamento"}</span></td>
              <td style={{ textAlign: "right", paddingRight: 0 }}>
                {f.metodo === "boleto" && f.estado === "pendente" && <a href={f.boleto?.url ?? `/api/baixar/boleto?id=${f.id}`} target="_blank" rel="noopener" className="btn3" style={{ height: 32, fontSize: 14 }}><Icone nome="baixar" tam={16} />Boleto</a>}
                {f.estado === "pago" && f.metodo !== "credito" && <a href={`/api/baixar/recibo?id=${f.id}`} download className="btn3" style={{ height: 32, fontSize: 14 }}><Icone nome="baixar" tam={16} />Recibo</a>}
              </td>
            </tr>
          ))}
          {contas.length > 0 && gratis && (
            <tr><td>{diaDoMes(gratis)}</td><td className="mut">Diagnóstico grátis</td><td>R$ 0,00</td><td><span className="chip neu">Sem cobrança</span></td><td /></tr>
          )}
          {!contas.length && (
            <tr>
              <td colSpan={5} style={{ padding: "44px 0 28px" }}>
                <div className="col" style={{ alignItems: "center", gap: 10, textAlign: "center" }}>
                  <Ilustra nome="faturas" altura={96} centro />
                  <span style={{ fontSize: 16 }}>Sem faturas por enquanto</span>
                  <span className="mut" style={{ fontSize: 14 }}>O diagnóstico grátis não gera cobrança.</span>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
