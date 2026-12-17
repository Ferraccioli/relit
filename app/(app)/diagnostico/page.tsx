import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Enviar } from "@/components/Enviar";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Filtros } from "@/components/Filtros";
import { Barra, MapaDeChegada, Selo } from "@/components/Partes";
import { TabelaRetomar } from "@/components/Retomar";
import { Tela } from "@/components/Tela";
import { tentarLeitura } from "@/acoes/clinica";
import { sql } from "@/lib/banco.ts";
import { temMesGratis } from "@/lib/cobranca.ts";
import { faixa, preco, valorCurto } from "@/lib/dinheiro.ts";
import { MINIMO_COMERCIAIS } from "@/lib/motor.ts";
import { nomeDoNumero } from "@/lib/nomes.ts";
import { acoes, filtrar, filtroDa, lerDiagnostico, quemRetomar, resumir, type Diagnostico, type Filtro } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { lerNumeros, lerServicos } from "@/lib/sincronia.ts";
import { dataCurta, diaDoMes, duracao, saudacao } from "@/lib/tempo.ts";
import { type Clinica, PRECO } from "@/lib/tipos.ts";
import { ComecarAcompanhamento } from "./Fim";

export const metadata: Metadata = { title: "Diagnóstico" };
export const maxDuration = 300;

const mil = (n: number) => n.toLocaleString("pt-BR");
const pacientes = (n: number) => (n === 1 ? "1 paciente parou perto de marcar" : `${mil(n)} pacientes pararam perto de marcar`);

export default async function PaginaDiagnostico({ searchParams }: PageProps<"/diagnostico">) {
  const { clinica: c, agora } = await prepararGestao();
  const completo = await lerDiagnostico(c.id, "completo");
  if (completo) return completo.retrato ? <Completo c={c} d={completo} agora={agora} /> : <Lendo d={completo} />;
  const gratis = await lerDiagnostico(c.id, "gratis");
  if (!gratis?.retrato) redirect("/inicio");
  const { origem, numero } = await searchParams;
  return <Gratis c={c} d={gratis} filtro={filtroDa(new URLSearchParams({ origem: String(origem ?? ""), numero: String(numero ?? "") }))} />;
}

type ComRetrato = NonNullable<Awaited<ReturnType<typeof lerDiagnostico>>>;

async function Lendo({ d }: { d: Diagnostico }) {
  const [l] = await sql<{ feitas: number; total: number }[]>`
    select count(*) filter (where e.analisadas >= e.mensagens)::int as feitas, count(*)::int as total
    from diagnosticos d join episodios e on e.id = any(d.episodios) where d.id = ${d.id}`;
  return (
    <Tela titulo="Diagnóstico completo" sub={`${diaDoMes(d.de)} a ${diaDoMes(d.ate)}`} lado={<span className="chip ok"><Icone nome="ok" tam={14} />Pago</span>}>
      <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <div className="panel col" style={{ width: 520, padding: 40, gap: 24 }}>
          <Ilustra nome="lista" altura={120} />
          {d.erro ? (
            <>
              <div className="col" style={{ gap: 8 }}>
                <h2 className="h2">A leitura parou</h2>
                <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>{d.erro === "sem-ia" ? "Falta ligar a chave da IA para ler conversas enviadas por arquivo." : d.erro === "apagadas" ? "As mensagens foram apagadas depois de 14 dias. Envie o arquivo de novo em Configurações, WhatsApp." : "Seu pagamento está guardado. Tente de novo em alguns minutos."}</span>
              </div>
              <Enviar acao={tentarLeitura} feito="Tentando de novo" className="btn" estilo={{ alignSelf: "flex-start" }}>Tentar de novo</Enviar>
            </>
          ) : (
            <>
              <div className="col" style={{ gap: 8 }}>
                <h2 className="h2">Lendo as conversas</h2>
                <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>Esta página abre sozinha quando terminar.</span>
              </div>
              <Barra nome="Conversas lidas" valor={l.total ? `${mil(l.feitas)} de ${mil(l.total)}` : "Separando"} parte={l.total ? l.feitas / l.total : 0} />
            </>
          )}
        </div>
      </div>
    </Tela>
  );
}

async function Gratis({ c, d, filtro }: { c: Clinica; d: ComRetrato; filtro: Filtro }) {
  const numerosDaClinica = await lerNumeros(c.id);
  const deAnuncio = d.retrato!.filter((ep) => ep.anuncio).length;
  const r = resumir(filtrar(d.retrato!, filtro), c, await lerServicos(c.id), d.ate);
  const n = r.parados.length;
  const numeros: [string, string, string?][] = [
    [mil(r.conversas), "conversas"],
    [mil(r.maisChance), "com mais chance de marcar", "#A0560E"],
    [duracao(r.resposta.fora), "de espera fora do horário, na mediana"],
    [mil(n), "pararam perto de marcar"],
  ];
  const acoesDaSemana = acoes(r, c.janela_min).slice(0, 3);
  return (
    <Tela titulo="Diagnóstico grátis" lado={
        <>
          <span className="chip neu">Feito em {dataCurta(d.ate)} · {mil(d.retrato!.length)} conversas</span>
          {(deAnuncio > 0 || numerosDaClinica.length > 1) && <Filtros numeros={numerosDaClinica.map((x) => ({ id: x.id, nome: nomeDoNumero(x) }))} contagem={[d.retrato!.length, deAnuncio]} />}
        </>
      }>
      <div className="panel" style={{ display: "grid", gridTemplateColumns: "1.3fr repeat(4, 1fr)", gap: 24 }}>
        <div className="col" style={{ gap: 6 }}>
          <span style={{ fontSize: 36, fontWeight: 300, letterSpacing: -1.2, color: "#A0560E", whiteSpace: "nowrap" }}>{n ? faixa(r.valor.total) : "R$ 0"}</span>
          <span className="mut" style={{ fontSize: 14, lineHeight: 1.4 }}>podem voltar com quem quase marcou</span>
        </div>
        {numeros.map(([valor, texto, color]) => (
          <div key={texto} className="col" style={{ gap: 6 }}>
            <span style={{ fontSize: 36, fontWeight: 300, letterSpacing: -1.2, color }}>{valor}</span>
            <span className="mut" style={{ fontSize: 14, lineHeight: 1.4 }}>{texto}</span>
          </div>
        ))}
      </div>
      <BasePequena comerciais={r.comerciais} />
      <div className="panel col" style={{ gap: 18 }}>
        <span className="h3">{acoesDaSemana.length === 3 ? "Três ações para esta semana" : "O que fazer esta semana"}</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {acoesDaSemana.map((a) => (
            <div key={a.titulo} className="col" style={{ gap: 8, padding: "22px 24px", borderRadius: 20, background: "#F7F7F5" }}>
              <span style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.35 }}>{a.titulo}</span>
              <span className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>{a.texto}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 500, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div className="panel col" style={{ position: "absolute", inset: 0, gap: 12, filter: "blur(6px)", opacity: 0.7, pointerEvents: "none", overflow: "hidden" }} aria-hidden="true">
          <span className="h3">Quem retomar primeiro</span>
          <table className="tbl">
            <thead><tr><th>Paciente</th><th>Chance</th><th>Pedido</th><th>Pode render</th></tr></thead>
            <tbody>
              {EXEMPLO.map(([quem, chance, pedido, valor]) => (
                <tr key={quem}><td style={{ fontWeight: 500 }}>{quem}</td><td><Selo chance={chance} /></td><td>{pedido}</td><td>{valorCurto(valor)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="col" style={{ position: "relative", width: 520, background: "#FFFFFF", borderRadius: 28, padding: 36, gap: 22, boxShadow: "0 24px 60px rgba(8,10,14,0.16)" }}>
          <Ilustra nome="lista" altura={110} />
          <span style={{ fontSize: 15, color: "#A0560E" }}>No diagnóstico completo</span>
          <h2 className="h2">{n > 1 ? `Veja os ${mil(n)} pacientes com mais chance de trazer receita` : "Veja os pacientes com mais chance de trazer receita"}</h2>
          <div className="col" style={{ gap: 10, fontSize: 15 }}>
            {["Últimos 30 dias, até 1.000 conversas", "Lista por chance de marcar, com a mensagem pronta", "Primeiro mês de acompanhamento grátis"].map((x) => (
              <span key={x} className="row" style={{ gap: 10 }}><Icone nome="check" tam={18} cor="#1E6B3E" />{x}</span>
            ))}
          </div>
          <div className="row" style={{ gap: 12 }}>
            <Link href="/pagamento?produto=diagnostico" className="btn" style={{ flex: 1 }}>Liberar por {preco(PRECO.diagnostico)}</Link>
            <Link href="/planos" className="btn2">Ver planos</Link>
          </div>
        </div>
      </div>
    </Tela>
  );
}

/** Linhas inventadas atrás do desfoque. Os dados de verdade não chegam ao navegador antes da compra. */
const EXEMPLO = [
  ["Conversa 14", "alta", "Pterígio avançado", 2670],
  ["Conversa 39", "alta", "Preço da consulta e da cirurgia", 4170],
  ["Conversa 10", "alta", "Avaliação de pterígio", 2670],
  ["Conversa 06", "media", "Consulta", 170],
  ["Conversa 12", "media", "Pterígio", 2670],
] as const;

function BasePequena({ comerciais }: { comerciais: number }) {
  if (comerciais >= MINIMO_COMERCIAIS) return null;
  return (
    <div className="faixa teste">
      <Icone nome="info" />
      <span>{comerciais === 1 ? "Só 1 conversa é" : `Só ${comerciais} conversas são`} de quem quer marcar. Com menos de {MINIMO_COMERCIAIS}, os números ainda mudam bastante.</span>
    </div>
  );
}

async function Completo({ c, d, agora }: { c: Clinica; d: ComRetrato; agora: Date }) {
  const servicos = await lerServicos(c.id);
  const r = resumir(d.retrato!, c, servicos, d.ate);
  const [pessoas, mesGratis, [pago]] = await Promise.all([
    quemRetomar(r.parados, servicos, d.ate),
    temMesGratis(c.id),
    sql<{ pago_em: Date }[]>`select pago_em from pagamentos where clinica_id = ${c.id} and produto = 'diagnostico' and estado = 'pago' order by pago_em limit 1`,
  ]);
  const oi = saudacao(agora);
  const n = r.parados.length;
  const maiorPedido = Math.max(1, ...r.pedidos.map((p) => p.n));
  const maiorMotivo = Math.max(1, ...r.motivos.map((m) => m.n));
  const maiorPergunta = Math.max(1, ...r.perguntas.map((p) => p.n));
  return (
    <Tela
      titulo="Diagnóstico completo"
      sub={`${diaDoMes(d.de)} a ${diaDoMes(d.ate)}`}
      lado={
        <>
          <span className="chip ok"><Icone nome="ok" tam={14} />{pago ? `Pago em ${dataCurta(pago.pago_em)}` : "Incluído no acompanhamento"}</span>
          <a className="btn2" href="/api/baixar/diagnostico" download style={{ height: 44, fontSize: 14 }}><Icone nome="baixar" tam={16} />Baixar PDF</a>
        </>
      }
    >
      <div className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24 }}>
        {([[mil(r.conversas), "conversas"], [mil(r.fechada), "chegaram com a clínica fechada"], [duracao(r.resposta.fora), "de espera fora do horário, na mediana"], [mil(r.naClinica), "pararam na última mensagem da clínica"]] as const).map(([valor, texto]) => (
          <div key={texto} className="col" style={{ gap: 8 }}>
            <span className="big">{valor}</span>
            <span className="mut" style={{ fontSize: 14, lineHeight: 1.4 }}>{texto}</span>
          </div>
        ))}
      </div>
      <BasePequena comerciais={r.comerciais} />
      <div className="panel" style={{ display: "grid", gridTemplateColumns: "400px 1fr", gap: 48, alignItems: "center" }}>
        <div className="col" style={{ gap: 10 }}>
          <span className="h3">Pode voltar com quem quase marcou</span>
          <span style={{ fontSize: 48, lineHeight: 1, fontWeight: 300, letterSpacing: -1.8, color: "#A0560E", whiteSpace: "nowrap" }}>{n ? faixa(r.valor.total) : "R$ 0"}</span>
          <span className="mut" style={{ fontSize: 14, lineHeight: 1.45 }}>{pacientes(n)}{r.maisChance > 0 && `, ${mil(r.maisChance)} com mais chance`}. A conta usa o preço de cada serviço e quantos costumam marcar.</span>
          <Link href="/config/horario" className="btn3" style={{ height: 32, fontSize: 14, alignSelf: "flex-start", marginLeft: -4 }}>Ajustar preços</Link>
        </div>
        <div className="col">
          <div className="rv hd"><span>Serviço</span><span>Pararam</span><span>Costumam marcar</span><span style={{ textAlign: "right" }}>Pode entrar</span></div>
          {r.valor.linhas.map((l) => (
            <div key={l.servico.id} className="rv">
              <span>{l.servico.nome}</span>
              <span>{mil(l.parados)}</span>
              <span className="mut">{l.taxa.de} a {l.taxa.ate} em 10</span>
              <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>{l.parados ? faixa(l.valor, true) : "R$ 0"}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1.7fr 1fr", gap: 16 }}>
        <div className="panel col" style={{ gap: 20 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="h3">Quando chegam</span>
            <div className="row" style={{ gap: 16 }}>
              <span className="leg"><i style={{ background: "rgba(21,23,27,0.45)" }} />Clínica aberta</span>
              <span className="leg"><i style={{ background: "#E8962E" }} />Clínica fechada</span>
            </div>
          </div>
          <MapaDeChegada mapa={r.mapa} horario={c.horario} />
          <span className="sub" style={{ fontSize: 14 }}>Mais cor, mais conversas naquela hora.</span>
        </div>
        <div className="panel col" style={{ gap: 18 }}>
          <span className="h3">O que pedem</span>
          {r.pedidos.map((p) => <Barra key={p.nome} nome={p.nome} valor={mil(p.n)} parte={p.n / maiorPedido} cor="#15171B" />)}
          {!r.pedidos.length && <span className="mut" style={{ fontSize: 15 }}>Ninguém pediu um serviço no período.</span>}
          {r.perguntas.length > 0 && <span className="h3" style={{ paddingTop: 10 }}>O que perguntam antes</span>}
          {r.perguntas.slice(0, 3).map((p) => <Barra key={p.chave} nome={p.nome} valor={mil(p.n)} parte={p.n / maiorPergunta} cor="#E8962E" />)}
        </div>
      </div>
      <div className="panel col" style={{ gap: 20 }}>
        <span className="h3">Onde perde e o que fazer</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
          {acoes(r, c.janela_min).map((a) => (
            <div key={a.titulo} className="cause">
              <span style={{ fontSize: 32, fontWeight: 300, letterSpacing: -1, color: "#A0560E" }}>{a.numero}</span>
              <span style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.35 }}>{a.titulo}</span>
              <span className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>{a.texto}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="panel col" style={{ gap: 8 }}>
        <div className="row" style={{ justifyContent: "space-between", paddingBottom: 16 }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="h3">Quem retomar primeiro</span>
            <span className="mut" style={{ fontSize: 14 }}>{pessoas.length === 1 ? "1 conversa" : `${mil(pessoas.length)} conversas`} dos últimos 14 dias</span>
          </div>
          {pessoas.length > 0 && <a className="btn2" href="/api/baixar/retomar" download style={{ height: 44, fontSize: 14 }}><Icone nome="baixar" tam={16} />Baixar {pessoas.length === 1 ? "a lista" : `as ${mil(pessoas.length)}`}</a>}
        </div>
        {pessoas.length ? (
          <TabelaRetomar pessoas={pessoas.map((p) => ({ ...p, mensagem: p.mensagem.replace("{oi}", oi) }))} />
        ) : (
          <div className="col" style={{ alignItems: "center", gap: 14, padding: "28px 0" }}>
            <Ilustra nome="vazio" altura={96} centro />
            <span style={{ fontSize: 16 }}>Ninguém parou nos últimos 14 dias</span>
          </div>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div className="panel col" style={{ gap: 20 }}>
          <div className="col" style={{ gap: 6 }}>
            <span className="h3">Por que não marcaram</span>
            <span className="mut" style={{ fontSize: 14 }}>{n === 1 ? "1 paciente, lido nas conversas." : `${mil(n)} pacientes, lido nas conversas. Um paciente pode ter mais de um motivo.`}</span>
          </div>
          {r.motivos.map((m) => <Barra key={m.nome} nome={m.nome} valor={mil(m.n)} parte={m.n / maiorMotivo} cor="#D9634A" />)}
          {!r.motivos.length && <span className="mut" style={{ fontSize: 15 }}>Ninguém parou sem marcar no período.</span>}
        </div>
        {c.plano === "acompanhamento" ? (
          <div className="quente col" style={{ gap: 20, justifyContent: "space-between" }}>
            <div className="col" style={{ gap: 6 }}>
              <span style={{ fontSize: 22, letterSpacing: -0.5 }}>A lista já está na Recepção</span>
              <span style={{ fontSize: 15, lineHeight: 1.5, color: "#6A4210" }}>A recepção pede a análise quando quiser e recebe a lista por chance de marcar.</span>
            </div>
            <Link href="/recepcao" className="btn" style={{ alignSelf: "flex-start", background: "#FFFFFF", color: "#15171B" }}>Abrir a Recepção</Link>
          </div>
        ) : (
          <div className="quente col" style={{ gap: 20, justifyContent: "space-between" }}>
            <div className="col" style={{ gap: 6 }}>
              <span style={{ fontSize: 22, letterSpacing: -0.5 }}>{mesGratis ? "Primeiro mês de acompanhamento grátis" : "Receba a lista sempre que pedir"}</span>
              <span style={{ fontSize: 15, lineHeight: 1.5, color: "#6A4210" }}>A recepção pede a análise quando quiser e recebe a lista por chance de marcar.</span>
            </div>
            <ComecarAcompanhamento mesGratis={mesGratis} cartao={c.cartao && `${c.cartao.bandeira} final ${c.cartao.final}`} claro />
          </div>
        )}
      </div>
    </Tela>
  );
}
