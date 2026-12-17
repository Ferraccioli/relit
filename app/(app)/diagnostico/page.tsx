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
import { MINIMO_COMERCIAIS, ehCirurgia, porPotencial, valorDoPaciente } from "@/lib/motor.ts";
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
  const servicos = await lerServicos(c.id);
  const r = resumir(filtrar(d.retrato!, filtro), c, servicos, d.ate);
  const n = r.parados.length;
  const ordem = new Map(d.retrato!.map((ep, i) => [ep.id, i + 1]));
  // Só o pedido, a temperatura e o valor saem antes da compra; nome, telefone e mensagem ficam no completo.
  const abertos = r.parados
    .map((ep) => ({ id: ep.id, chance: ep.analise!.chance, valor: valorDoPaciente(ep.servico_id, servicos), ultima_em: ep.ultima_em, pedido: ep.analise!.pedido }))
    .sort(porPotencial)
    .slice(0, 3);
  const numeros: [string, string, string?][] = [
    [mil(r.conversas), "conversas"],
    [mil(r.quentes), "quentes, comece por eles", "#A0560E"],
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
          <span className="mut" style={{ fontSize: 14, lineHeight: 1.4 }}>receita a recuperar</span>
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
      <div style={{ display: "grid", gridTemplateColumns: "1.45fr 1fr", gap: 16 }}>
        <div className="panel col" style={{ gap: 12 }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="h3">Quem retomar primeiro</span>
            <span className="mut" style={{ fontSize: 14 }}>{abertos.length} {n > abertos.length ? `dos ${mil(n)}` : ""}, em ordem de potencial</span>
          </div>
          <table className="tbl">
            <thead><tr><th>Paciente</th><th>Chance</th><th>Pedido</th><th style={{ textAlign: "right" }}>Pode render</th></tr></thead>
            <tbody>
              {abertos.map((p) => (
                <tr key={p.id}><td style={{ fontWeight: 500 }}>Conversa {String(ordem.get(p.id)).padStart(2, "0")}</td><td><Selo chance={p.chance} /></td><td>{p.pedido}</td><td style={{ textAlign: "right" }}>{p.valor ? valorCurto(p.valor) : "-"}</td></tr>
              ))}
              {n > abertos.length &&
                [46, 38, 42].map((w) => (
                  <tr key={w} aria-hidden="true">
                    <td colSpan={3}><div className="col" style={{ gap: 8 }}><span style={{ display: "block", height: 10, width: `${w}%`, borderRadius: 5, background: "#ECECE8" }} /><span style={{ display: "block", height: 10, width: `${w + 22}%`, borderRadius: 5, background: "#F2F2EF" }} /></div></td>
                    <td style={{ textAlign: "right", color: "#A9AAA6" }}><Icone nome="cadeado" tam={16} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
          <span className="mut" style={{ fontSize: 14, paddingTop: 4 }}>Nome, telefone e mensagem pronta de cada um ficam no diagnóstico completo.</span>
        </div>
        <div className="quente col" style={{ gap: 20, padding: 32 }}>
          <Ilustra nome="lista" altura={110} />
          <h2 className="h2">{n > 1 ? `Libere os ${mil(n)}${r.quentes > 1 ? `, começando pelos ${mil(r.quentes)} mais quentes` : ""}` : "Libere a lista completa"}</h2>
          <div className="col" style={{ gap: 10, fontSize: 15 }}>
            {["Últimos 30 dias, até 1.000 conversas", "Nome, telefone e mensagem pronta de cada paciente", "Primeiro mês de acompanhamento grátis"].map((x) => (
              <span key={x} className="row" style={{ gap: 10 }}><Icone nome="check" tam={18} cor="#1E6B3E" />{x}</span>
            ))}
          </div>
          <span style={{ flex: 1 }} />
          <div className="row" style={{ gap: 8, alignItems: "baseline" }}>
            <span style={{ fontSize: 44, fontWeight: 300, letterSpacing: -1.6 }}>{preco(PRECO.diagnostico)}</span>
            <span className="mut" style={{ fontSize: 15 }}>uma vez</span>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <Link href="/pagamento?produto=diagnostico" className="btn" style={{ flex: 1 }}>Liberar o completo</Link>
            <Link href="/planos" className="btn2" style={{ background: "#FFFFFF" }}>Ver planos</Link>
          </div>
        </div>
      </div>
    </Tela>
  );
}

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
          <span className="h3">Receita a recuperar</span>
          <span style={{ fontSize: 48, lineHeight: 1, fontWeight: 300, letterSpacing: -1.8, color: "#A0560E", whiteSpace: "nowrap" }}>{n ? faixa(r.valor.total) : "R$ 0"}</span>
          <span className="mut" style={{ fontSize: 14, lineHeight: 1.45 }}>{pacientes(n)}{r.quentes > 0 && `, ${mil(r.quentes)} ${r.quentes === 1 ? "quente" : "quentes"}`}. A conta usa o preço, quantos costumam marcar e quantas avaliações viram cirurgia.</span>
          <Link href="/config/horario" className="btn3" style={{ height: 32, fontSize: 14, alignSelf: "flex-start", marginLeft: -4 }}>Ajustar preços e taxas</Link>
        </div>
        <div className="col">
          <div className="rv hd"><span>Serviço</span><span>Pararam</span><span>Costumam marcar</span><span>Vira cirurgia</span><span style={{ textAlign: "right" }}>Pode entrar</span></div>
          {r.valor.linhas.map((l) => (
            <div key={l.servico.id} className="rv">
              <span>{l.servico.nome}</span>
              <span>{mil(l.parados)}</span>
              <span className="mut">{l.taxa.de} a {l.taxa.ate} em 10</span>
              <span className="mut">{ehCirurgia(l.servico.nome) && l.servico.cirurgia ? `${l.servico.cirurgia} em 10` : "Não se aplica"}</span>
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
            <span className="h3">Por que ficaram sem agendamento</span>
            <span className="mut" style={{ fontSize: 14 }}>{n === 1 ? "1 paciente, lido nas conversas." : `${mil(n)} pacientes, lido nas conversas. Um paciente pode ter mais de um motivo.`}</span>
          </div>
          {r.motivos.map((m) => <Barra key={m.nome} nome={m.nome} valor={mil(m.n)} parte={m.n / maiorMotivo} cor="#D9634A" />)}
          {!r.motivos.length && <span className="mut" style={{ fontSize: 15 }}>Ninguém parou sem marcar no período.</span>}
        </div>
        {c.plano === "acompanhamento" ? (
          <div className="quente col" style={{ gap: 20, justifyContent: "space-between" }}>
            <div className="col" style={{ gap: 6 }}>
              <span style={{ fontSize: 22, letterSpacing: -0.5 }}>A lista já está na Recepção</span>
              <span style={{ fontSize: 15, lineHeight: 1.5, color: "#6A4210" }}>A recepção pede a análise quando quiser e recebe a lista em ordem de potencial.</span>
            </div>
            <Link href="/recepcao" className="btn" style={{ alignSelf: "flex-start", background: "#FFFFFF", color: "#15171B" }}>Abrir a Recepção</Link>
          </div>
        ) : (
          <div className="quente col" style={{ gap: 20, justifyContent: "space-between" }}>
            <div className="col" style={{ gap: 6 }}>
              <span style={{ fontSize: 22, letterSpacing: -0.5 }}>{mesGratis ? "Primeiro mês de acompanhamento grátis" : "Receba a lista sempre que pedir"}</span>
              <span style={{ fontSize: 15, lineHeight: 1.5, color: "#6A4210" }}>A recepção pede a análise quando quiser e recebe a lista em ordem de potencial.</span>
            </div>
            <ComecarAcompanhamento mesGratis={mesGratis} cartao={c.cartao && `${c.cartao.bandeira} final ${c.cartao.final}`} claro />
          </div>
        )}
      </div>
    </Tela>
  );
}
