import type { Metadata } from "next";
import Link from "next/link";
import { registrarInteresse } from "@/acoes/clinica";
import { Enviar } from "@/components/Enviar";
import { Icone } from "@/components/Icone";
import { Barra } from "@/components/Partes";
import { Tela } from "@/components/Tela";
import { sql } from "@/lib/banco.ts";
import { temMesGratis } from "@/lib/cobranca.ts";
import { precoCheio } from "@/lib/dinheiro.ts";
import { lerDiagnostico, resumir } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { lerNumeros, lerServicos, usoDoMes } from "@/lib/sincronia.ts";
import { dataCurta, diaDoMes, nomeDoMes } from "@/lib/tempo.ts";
import { LIMITE, PRECO } from "@/lib/tipos.ts";
import { ComecarAcompanhamento } from "../diagnostico/Fim";
import { CancelarAssinatura } from "../plano/Janelas";

export const metadata: Metadata = { title: "Planos" };
export const maxDuration = 300;

const mil = (n: number) => n.toLocaleString("pt-BR");
const ACOMPANHAMENTO = ["Análise quando a recepção pedir, com lembrete", "Resumo toda segunda", "Relatório do mês para você e a agência", "1 número, 1.500 conversas por mês, últimos 30 dias"];

export default async function Planos() {
  const { clinica: c, usuario, agora } = await prepararGestao();
  const pedidos = new Set((await sql<{ tipo: string }[]>`select distinct tipo from interesses where clinica_id = ${c.id}`).map((x) => x.tipo));
  const voltar = <Link href="/plano" className="btn2"><Icone nome="voltar" tam={16} />Voltar</Link>;
  const assistente = (
    <div className="panel row" style={{ gap: 20, padding: "20px 28px" }}>
      <Icone nome="brilho" tam={22} cor="#A0560E" />
      <div className="col" style={{ gap: 3, flex: 1 }}>
        <div className="row" style={{ gap: 10 }}><span style={{ fontSize: 16, fontWeight: 500 }}>Assistente do gestor</span><span className="chip neu">Extra</span></div>
        <span className="mut" style={{ fontSize: 14 }}>Pergunte sobre a sua operação e receba a resposta com os números.</span>
      </div>
      <Pedir tipo="assistente" feito="Interesse anotado" ja={pedidos.has("assistente")} estilo={{ height: 40, fontSize: 14 }}>Quero saber mais</Pedir>
    </div>
  );

  if (c.plano === "acompanhamento") {
    const [uso, numeros] = await Promise.all([usoDoMes(c.id, agora), lerNumeros(c.id)]);
    const ligados = numeros.filter((n) => n.conectado).length;
    return (
      <Tela titulo="Planos" lado={voltar}>
        <div className="panel row" style={{ gap: 32, padding: "20px 28px" }}>
          <div style={{ flex: 1 }}><Barra forte nome={`Conversas em ${nomeDoMes(agora)}`} valor={`${mil(uso)} de ${mil(LIMITE.mes)}`} parte={uso / LIMITE.mes} /></div>
          <div style={{ flex: 1 }}><Barra forte nome="Números conectados" valor={`${ligados} de ${numeros.length}`} parte={ligados / Math.max(1, numeros.length)} /></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <Cartao escuro nome="Acompanhamento" chip="Seu plano" valor={precoCheio(PRECO.acompanhamento)} por="por mês" antes="Incluído no seu plano:" itens={ACOMPANHAMENTO}>
            <Link href="/plano" className="btn" style={{ width: "100%", background: "#FFFFFF", color: "#15171B" }}>Gerenciar assinatura</Link>
            {c.assinatura !== "cancelada" && <CancelarAssinatura ate={c.vale_ate ? diaDoMes(c.vale_ate) : ""} />}
          </Cartao>
          <Cartao nome="Sob medida" valor="Sob consulta" por="" antes="Tudo do acompanhamento, mais:" itens={["Mais de 1 número de WhatsApp", "Mais de 1.500 conversas por mês"]}>
            <div className="col" style={{ gap: 10 }}>
              <Pedir tipo="sob-medida" feito="Pedido enviado" ja={pedidos.has("sob-medida")} estilo={{ width: "100%" }}>Falar com a gente</Pedir>
              <span className="mut" style={{ fontSize: 14, textAlign: "center" }}>{pedidos.has("sob-medida") ? `A resposta chega em ${usuario.email}` : "A gente monta com você"}</span>
            </div>
          </Cartao>
        </div>
        {assistente}
      </Tela>
    );
  }

  const [d, mesGratis] = await Promise.all([lerDiagnostico(c.id, c.plano === "diagnostico" ? "completo" : "gratis"), temMesGratis(c.id)]);
  const r = d?.retrato ? resumir(d.retrato, c, await lerServicos(c.id), d.ate) : null;
  const parados = r?.parados.length ?? 0;
  const comprou = c.plano === "diagnostico";
  return (
    <Tela titulo="Planos" lado={voltar}>
      {r && parados > 0 && (
        <div className="row" style={{ gap: 18, padding: "20px 28px", borderRadius: 24, background: "#FBF3E7" }}>
          <span style={{ fontSize: 36, fontWeight: 300, letterSpacing: -1.2, color: "#A0560E" }}>{mil(parados)}</span>
          <div className="col" style={{ gap: 2, flex: 1 }}>
            <span style={{ fontSize: 16 }}>{parados === 1 ? "paciente parou" : "pacientes pararam"} perto de marcar{r.quentes > 0 && `, ${mil(r.quentes)} ${r.quentes === 1 ? "quente" : "quentes"}`}</span>
            <span className="mut" style={{ fontSize: 14 }}>No seu diagnóstico {comprou ? "completo" : "grátis"} de {dataCurta(d!.ate)}, em {mil(r.conversas)} conversas</span>
          </div>
          <Link href="/diagnostico" className="btn2" style={{ height: 40, fontSize: 14, background: "#FFFFFF" }}>Abrir {comprou ? "diagnóstico" : "relatório"}</Link>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Cartao
          nome="Diagnóstico completo"
          chip={comprou ? "Seu plano" : undefined}
          valor={precoCheio(PRECO.diagnostico)}
          por="uma vez"
          antes="Tudo do grátis, mais:"
          itens={["Últimos 30 dias, até 1.000 conversas", !comprou && parados > 1 ? `Os ${mil(parados)} com chance de marcar, com a mensagem a um clique` : "Quem tem chance de marcar, com a mensagem a um clique", "Motivos de perda e objeções lidos nas conversas", "Primeiro mês de acompanhamento grátis"]}
        >
          {comprou ? <Link href="/diagnostico" className="btn2" style={{ width: "100%" }}>Abrir diagnóstico</Link> : <Link href="/pagamento?produto=diagnostico" className="btn2" style={{ width: "100%" }}>Comprar diagnóstico</Link>}
        </Cartao>
        <Cartao escuro nome="Acompanhamento" chip="Recomendado" valor={precoCheio(PRECO.acompanhamento)} por="por mês" antes="Tudo do diagnóstico completo, mais:" itens={ACOMPANHAMENTO}>
          {mesGratis ? <ComecarAcompanhamento mesGratis cartao={c.cartao && `${c.cartao.bandeira} final ${c.cartao.final}`} claro largo /> : <Link href="/pagamento?produto=acompanhamento" className="btn" style={{ width: "100%", background: "#FFFFFF", color: "#15171B" }}>Assinar</Link>}
        </Cartao>
      </div>
      {!comprou && (
        <div className="panel row" style={{ gap: 20, padding: "20px 28px" }}>
          <div className="col" style={{ gap: 3, flex: 1 }}>
            <div className="row" style={{ gap: 10 }}><span style={{ fontSize: 16, fontWeight: 500 }}>Diagnóstico grátis</span><span className="chip neu">Seu plano</span></div>
            <span className="mut" style={{ fontSize: 14 }}>Até 100 conversas recentes, relatório de uma página e três ações para a semana</span>
          </div>
          <span className="mut" style={{ fontSize: 15 }}>Grátis, uma vez</span>
        </div>
      )}
      {assistente}
    </Tela>
  );
}

function Pedir({ tipo, feito, ja, estilo, children }: { tipo: "assistente" | "sob-medida"; feito: string; ja: boolean; estilo: React.CSSProperties; children: React.ReactNode }) {
  if (ja) return <button type="button" className="btn2" disabled style={estilo}>{feito}</button>;
  return <Enviar acao={registrarInteresse.bind(null, tipo)} feito={feito} className="btn2" estilo={estilo}>{children}</Enviar>;
}

type Props = { nome: string; chip?: string; valor: string; por: string; antes: string; itens: string[]; escuro?: boolean; children: React.ReactNode };

function Cartao({ nome, chip, valor, por, antes, itens, escuro, children }: Props) {
  const apoio = escuro ? "#B9BBC0" : "#6B6F77";
  return (
    <div className="col" style={{ background: escuro ? "#15171B" : "#FFFFFF", color: escuro ? "#FFFFFF" : undefined, borderRadius: 28, padding: 32, gap: 24 }}>
      <div className="row" style={{ justifyContent: "space-between", minHeight: 28 }}>
        <span style={{ fontSize: 20, fontWeight: 500 }}>{nome}</span>
        {chip && <span className={escuro ? "chip" : "chip neu"} style={escuro ? { background: "rgba(255,255,255,.14)", color: "#FFFFFF" } : undefined}>{chip}</span>}
      </div>
      <div className="row" style={{ gap: 10, alignItems: "baseline" }}>
        <span style={{ fontSize: 44, fontWeight: 300, letterSpacing: -1.6 }}>{valor}</span>
        <span style={{ fontSize: 15, color: apoio }}>{por}</span>
      </div>
      {children}
      <div className="col" style={{ gap: 12, paddingTop: 22, borderTop: `1px solid ${escuro ? "rgba(255,255,255,.14)" : "#ECECE8"}` }}>
        <span style={{ fontSize: 14, color: apoio }}>{antes}</span>
        {itens.map((i) => (
          <span key={i} className="row" style={{ gap: 10, fontSize: 15, lineHeight: 1.4, alignItems: "flex-start" }}><Icone nome="check" tam={18} cor={escuro ? "#FFC67A" : "#1E6B3E"} /><span>{i}</span></span>
        ))}
      </div>
    </div>
  );
}
