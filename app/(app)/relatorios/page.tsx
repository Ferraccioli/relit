import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { enviarRelatorio } from "@/acoes/relatorio";
import { FaixaDeConexao, PainelDeAnuncios } from "@/components/Anuncios";
import { Enviar } from "@/components/Enviar";
import { Filtros } from "@/components/Filtros";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Barra, Colunas, Legenda } from "@/components/Partes";
import { ehCirurgia } from "@/lib/motor.ts";
import { Conta, Responsavel, Roteiros } from "./Partes";
import { Pausada } from "@/components/Pausada";
import { Tela } from "@/components/Tela";
import { agenciaDa } from "@/lib/agencia.ts";
import { contasDeAnuncio } from "@/lib/anuncios-contas.ts";
import { type Plataforma, repartir } from "@/lib/anuncios.ts";
import { faixa, preco, valorCurto } from "@/lib/dinheiro.ts";
import { nomeDoNumero } from "@/lib/nomes.ts";
import { type Relatorio, filtroDa, mesesComRelatorio, planoMedido, porcentagem, relatorioDoMes, responsaveisDo, roteiros } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { lerNumeros, lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, diaDoMes, duracao, inicioDoMes, nomeDoMes } from "@/lib/tempo.ts";
import { TrocarMes } from "@/components/TrocarMes";

export const metadata: Metadata = { title: "Relatórios" };
export const maxDuration = 300;

const mil = (n: number) => n.toLocaleString("pt-BR");
const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

export default async function Relatorios({ searchParams }: PageProps<"/relatorios">) {
  const { clinica: c, usuario, agora } = await prepararGestao();
  if (c.plano !== "acompanhamento") redirect("/diagnostico");
  if (c.assinatura === "pausada") {
    const dia = c.recusada_em ?? agora;
    return <Pausada dia={diaDoMes(dia)} mes={nomeDoMes(dia)} gestao email={usuario.email} />;
  }
  const meses = mesesComRelatorio(c, agora);
  if (!meses.length) return <Vazio sai={diaDoMes(inicioDoMes(agora, 1))} />;

  const q = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const mes = meses.find((m) => chaveDia(m).slice(0, 7) === q.get("mes")) ?? meses[0];
  const servicos = await lerServicos(c.id);
  const filtro = filtroDa(q);
  const [r, numeros, agencia, quem, deAnuncio] = await Promise.all([relatorioDoMes(c, servicos, mes, agora, filtro), lerNumeros(c.id), agenciaDa(c), responsaveisDo(c.id), contasDeAnuncio(c.id)]);
  const anuncios = repartir(r.origem.anuncio, deAnuncio.contas);
  const faltam: Plataforma[] = !deAnuncio.disponivel ? [] : anuncios ? anuncios.faltam : ["meta", "google"];
  const chave = chaveDia(mes).slice(0, 7);
  const noPdf = new URLSearchParams([...q].filter(([k]) => k !== "mes"));
  const agendaram = r.desfechos.agendou;
  const naoMarcaram = r.causas.reduce((t, x) => t + x.n, 0);
  const maiorCausa = r.causas[0]?.n ?? 1;
  const plano = planoMedido(r);
  const cartoes = [
    ["Conversas retomadas", mil(r.desfechos.total), `${agendaram === 1 ? "1 marcou" : `${mil(agendaram)} marcaram`}${r.voltou ? `, ${valorCurto(r.voltou)} na agenda` : ""}`, "Conta quando a recepção copia a mensagem ou abre no WhatsApp"],
    ["Viraram agendamento", r.emDez === null ? "-" : `${r.emDez} em 10`, `das ${mil(r.conversas)} conversas novas${r.emDezAntes === null ? "" : `. ${r.emDezAntes === 1 ? "Era" : "Eram"} ${r.emDezAntes} em 10 em ${nomeDoMes(inicioDoMes(mes, -1))}`}`, `${mil(r.agendaram)} de ${mil(r.conversas)} conversas`],
    ["Resposta no horário", duracao(r.resposta.dentro), `${r.respostaAntes === null ? "" : `era ${duracao(r.respostaAntes)}. `}Fora do horário, ${duracao(r.resposta.fora)}`, ""],
  ];
  return (
    <Tela
      titulo={`Relatório de ${nomeDoMes(mes)}`}
      junto={meses.length > 1 && <TrocarMes atual={chave} meses={meses.map((m) => ({ chave: chaveDia(m).slice(0, 7), nome: maiuscula(nomeDoMes(m)) }))} />}
      lado={
        <>
          <Filtros numeros={numeros.map((n) => ({ id: n.id, nome: nomeDoNumero(n) }))} />
          {agencia ? (
            <Enviar key={chave} acao={enviarRelatorio.bind(null, chave)} feito={`Enviado para ${agencia.nome}`} className="btn2" estilo={{ height: 44, fontSize: 14 }}><Icone nome="email" tam={16} />Enviar para a agência</Enviar>
          ) : (
            <Link href="/config/equipe" className="btn2" style={{ height: 44, fontSize: 14 }}><Icone nome="email" tam={16} />Enviar para a agência</Link>
          )}
          <a className="btn2" href={`/api/baixar/relatorio?mes=${chave}&${noPdf}`} download style={{ height: 44, fontSize: 14 }}><Icone nome="baixar" tam={16} />Baixar PDF</a>
        </>
      }
    >
      {faltam.length > 0 && <FaixaDeConexao faltam={faltam} semCusto={anuncios ? anuncios.semCampanha : r.origem.anuncio.conversas} />}
      <div style={{ display: "grid", gridTemplateColumns: "1.7fr 1fr 1fr 1fr", gap: 16 }}>
        <div className="quente col" style={{ gap: 28, justifyContent: "space-between" }}>
          <span style={{ fontSize: 15, color: "#6A4210" }}>Receita a recuperar</span>
          <div className="col" style={{ gap: 8 }}>
            <span style={{ fontSize: 56, lineHeight: 1, fontWeight: 300, letterSpacing: -2, whiteSpace: "nowrap" }}>{r.parados ? faixa(r.valor.total) : "R$ 0"}</span>
            <span style={{ fontSize: 14, color: "#6A4210" }}>
              {r.parados === 1 ? "1 paciente parou e ainda não marcou" : `${mil(r.parados)} pacientes pararam e ainda não marcaram`}
              {r.valor.linhas.length > 0 && <>. <Conta linhas={r.valor.linhas.map((l) => ({ nome: l.servico.nome, parados: mil(l.parados), taxa: `${l.taxa.de} a ${l.taxa.ate} em 10`, cirurgia: ehCirurgia(l.servico.nome) && l.servico.cirurgia ? `${l.servico.cirurgia} em 10` : "Não se aplica", vale: preco(Math.round(l.vale)), valor: faixa(l.valor) }))} /></>}
            </span>
          </div>
        </div>
        {cartoes.map(([nome, valor, texto, dica]) => (
          <div key={nome} className="panel col" style={{ gap: 16, justifyContent: "space-between" }}>
            <span className="sub" style={{ fontSize: 15 }}>{nome}</span>
            <div className="col" style={{ gap: 6 }}>
              <span className="big" style={{ whiteSpace: "nowrap" }} title={dica || undefined}>{valor}</span>
              <span className="mut" style={{ fontSize: 14, lineHeight: 1.4 }}>{texto}</span>
            </div>
          </div>
        ))}
      </div>
      {anuncios && (
        <PainelDeAnuncios a={anuncios} verCampanhas={filtro.anuncio ? undefined : `/relatorios?${new URLSearchParams([...q, ["origem", "anuncio"]])}`} />
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16 }}>
        <div className="panel col" style={{ gap: 20 }}>
          <div className="col" style={{ gap: 12 }}>
            <span className="h3">Retomados por semana</span>
            <Legenda {...r.desfechos} />
          </div>
          <Colunas semana altura={250} fatias={r.semanas.map((s) => ({ ...s, titulo: `Dias ${s.rotulo}` }))} />
        </div>
        <div className="panel col" style={{ gap: 16 }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="h3">Por que ficaram sem agendamento</span>
            {naoMarcaram > 0 && <span className="mut" style={{ fontSize: 14 }}>{naoMarcaram === 1 ? "1 paciente, lido" : `${mil(naoMarcaram)} pacientes, lido`} nas conversas</span>}
          </div>
          {r.causas.map((x) => <Barra key={x.nome} nome={x.nome} valor={mil(x.n)} parte={x.n / maiorCausa} cor="#D9634A" />)}
          {!r.causas.length && <Sem texto="Ninguém deixou de marcar no mês" />}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 16 }}>
        <Funil linhas={r.funil} />
        <Origem o={r.origem} />
      </div>
      <div className="panel col" style={{ gap: 6 }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", paddingBottom: 8 }}>
          <span className="h3">Plano de ação</span>
          <span className="mut" style={{ fontSize: 14 }}>Medido nas próprias conversas</span>
        </div>
        {plano.map((a) => (
          <div key={a.chave} className="row" style={{ gap: 32, padding: "20px 0", borderTop: "1px solid #ECECE8", alignItems: "flex-start" }}>
            <div className="col" style={{ gap: 4, flex: 1.2 }}>
              <span style={{ fontSize: 16, fontWeight: 500 }}>{a.titulo}</span>
              <span className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>{a.texto}</span>
              <span className="mut" style={{ fontSize: 13 }}>
                {naoMarcaram > 0 ? `Ataca ${mil(a.casos)} dos ${mil(naoMarcaram)} casos. ` : ""}
                <Responsavel acao={a.chave} equipe={quem.equipe} atual={quem.escolhidos[a.chave] ?? null} />
              </span>
            </div>
            <div className="mt" style={{ flex: 1 }}>
              <span className="mut" style={{ fontSize: 13 }}>{a.medida}</span>
              <div className="tr"><i style={{ width: `${Math.round((a.agora ?? 0) * 100)}%` }} /><b style={{ left: `${a.meta * 100}%` }} /></div>
              <div className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                <span className="mut">Antes <b style={{ fontWeight: 500, color: "#15171B" }}>{porcentagem(a.antes)}</b></span>
                <span className="mut">Agora <b style={{ fontWeight: 500, color: "#15171B" }}>{porcentagem(a.agora)}</b></span>
                <span style={{ color: "#A0560E" }}>Meta <b style={{ fontWeight: 500 }}>{porcentagem(a.meta)}</b></span>
              </div>
            </div>
          </div>
        ))}
        <Roteiros lista={roteiros(c, servicos)} />
      </div>
      <Espera celulas={r.espera} dentro={r.resposta.dentro} />
    </Tela>
  );
}

function Funil({ linhas }: { linhas: Relatorio["funil"] }) {
  const topo = linhas[0][1] || 1;
  const cores = ["#C9C8C2", "#A9AAA6", "#6B6F77", "#15171B"];
  return (
    <div className="panel col" style={{ gap: 16, justifyContent: "space-between" }}>
      <span className="h3">Da primeira mensagem ao agendamento</span>
      {linhas.map(([nome, n], i) => (
        <div key={nome} className="fn"><span>{nome}</span><div className="b" style={{ width: `${Math.max(2, Math.round((n / topo) * 100))}%`, background: cores[i] }} /><span style={{ textAlign: "right" }}>{mil(n)}</span></div>
      ))}
      <span className="mut" style={{ fontSize: 13 }}>Agendamento combinado por telefone não aparece aqui.</span>
    </div>
  );
}

function Origem({ o }: { o: Relatorio["origem"] }) {
  const { anuncio: a, direto: d } = o;
  const frase =
    a.taxa !== null && d.taxa !== null && a.taxa < d.taxa
      ? a.resposta !== null && d.resposta !== null && a.resposta > d.resposta * 1.5
        ? `Quem vem de anúncio espera ${a.resposta >= d.resposta * 1.8 ? "quase o dobro" : "mais"}. Vale corrigir a resposta antes de mexer na campanha.`
        : "Quem vem de anúncio agenda menos. Vale olhar o que a campanha promete e o que a recepção responde."
      : a.conversas
        ? "Anúncio e contato direto agendam parecido."
        : "Nenhuma conversa de anúncio no mês.";
  return (
    <div className="panel col" style={{ gap: 18 }}>
      <span className="h3">Anúncio e contato direto</span>
      <table className="tbl2">
        <thead><tr><th></th><th>Anúncio</th><th>Direto</th></tr></thead>
        <tbody>
          <tr><td>Conversas comerciais</td><td>{mil(a.conversas)}</td><td>{mil(d.conversas)}</td></tr>
          <tr><td>Viraram agendamento</td><td>{mil(a.agendaram)}</td><td>{mil(d.agendaram)}</td></tr>
          <tr><td>Taxa</td><td><b style={{ fontWeight: 500 }}>{porcentagem(a.taxa)}</b></td><td><b style={{ fontWeight: 500 }}>{porcentagem(d.taxa)}</b></td></tr>
          <tr><td>Primeira resposta</td><td>{duracao(a.resposta)}</td><td>{duracao(d.resposta)}</td></tr>
        </tbody>
      </table>
      <span style={{ flex: 1 }} />
      <span className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>{frase}</span>
    </div>
  );
}

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const DIA_LONGO = ["na segunda", "na terça", "na quarta", "na quinta", "na sexta", "no sábado", "no domingo"];
const FAIXA_LONGA: Record<string, string> = { "8h às 12h": "de manhã", "12h às 14h": "no almoço", "14h às 17h": "à tarde", "17h às 22h": "à noite", "22h às 8h": "de madrugada" };
/** Cor da célula pela espera em minutos: claro até 30 min, escuro a partir de 12 h. */
const tom = (m: number) => (m < 30 ? ["#FBF1E2", "#3A3D44"] : m < 120 ? ["#F5C98E", "#3A3D44"] : m < 720 ? ["#E0893A", "#FFFFFF"] : ["#8A4B0C", "#FFFFFF"]);

function Espera({ celulas, dentro }: { celulas: Relatorio["espera"]; dentro: number | null }) {
  let pior: { m: number; dia: number; faixa: string } | null = null;
  for (const f of celulas) f.dias.forEach((m, dia) => { if (m !== null && (!pior || m > pior.m)) pior = { m, dia, faixa: f.nome }; });
  const p = pior as { m: number; dia: number; faixa: string } | null;
  return (
    <div className="panel col" style={{ gap: 18 }}>
      <div className="col" style={{ gap: 4 }}>
        <span className="h3">{p ? `Quem escreve ${DIA_LONGO[p.dia]} ${FAIXA_LONGA[p.faixa]} espera ${duracao(p.m)}` : "Tempo até a primeira resposta"}</span>
        <span className="mut" style={{ fontSize: 14 }}>Tempo até a primeira resposta, na mediana</span>
      </div>
      <div className="hm">
        <span />
        {DIAS.map((d) => <span key={d} className="h">{d}</span>)}
        {celulas.map((f) => (
          <Fragment key={f.nome}>
            <span className="rl">{f.nome}</span>
            {f.dias.map((m, i) => {
              if (m === null) return <span key={i} className="c" style={{ background: "#F7F7F5", color: "#A9AAA6" }}>-</span>;
              const [fundo, cor] = tom(m);
              return <span key={i} className="c" style={{ background: fundo, color: cor }}>{duracao(m)}</span>;
            })}
          </Fragment>
        ))}
      </div>
      <span className="mut" style={{ fontSize: 13 }}>Quanto mais escuro, maior a espera.{dentro !== null && ` No horário de atendimento, a mediana foi de ${duracao(dentro)}.`}</span>
    </div>
  );
}

const Sem = ({ texto }: { texto: string }) => (
  <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center" }}>
    <Ilustra nome="vazio" altura={84} centro />
    <span style={{ fontSize: 15 }}>{texto}</span>
  </div>
);

const Osso = ({ w, h = 10, claro }: { w: string; h?: number; claro?: boolean }) => <span style={{ height: h, width: w, borderRadius: h > 20 ? 8 : 5, background: claro ? "#F2F2EF" : "#ECECE8" }} />;

function Vazio({ sai }: { sai: string }) {
  return (
    <Tela titulo="Relatórios">
      <div style={{ position: "relative", flex: 1, minHeight: 620 }}>
        <div className="col" style={{ gap: 24, opacity: 0.6 }} aria-hidden="true">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="panel col" style={{ gap: 12, padding: 24 }}><Osso w="46%" h={30} /><Osso w="72%" claro /></div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
            <div className="panel col" style={{ gap: 20 }}>
              <Osso w="30%" h={12} />
              <div className="row" style={{ gap: 10, alignItems: "flex-end", height: 380 }}>
                {[35, 52, 44, 70, 58, 80, 64, 48, 72, 60, 86, 54].map((h) => <span key={h} style={{ flex: 1, height: `${h}%`, borderRadius: "8px 8px 0 0", background: "#ECECE8" }} />)}
              </div>
            </div>
            <div className="panel col">
              <Osso w="50%" h={12} />
              {[30, 54, 42, 34].map((w) => (
                <div key={w} className="row" style={{ gap: 14, padding: "16px 0", borderTop: "1px solid #ECECE8" }}>
                  <span style={{ width: 36, height: 36, borderRadius: "50%", background: "#F2F2EF", flex: "none" }} />
                  <div className="col" style={{ gap: 8, flex: 1 }}><Osso w={`${w}%`} /><Osso w={`${w + 16}%`} claro /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="col" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 520, background: "#FFFFFF", borderRadius: 28, padding: 36, gap: 20, boxShadow: "0 24px 60px rgba(8,10,14,0.14)" }}>
          <Ilustra nome="relatorio" altura={120} />
          <div className="col" style={{ gap: 10 }}>
            <h2 className="h2">O primeiro relatório sai em {sai.replaceAll(" ", "\u00a0")}</h2>
            <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>Até lá, o resumo da semana chega toda segunda às 8h.</span>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <Link href="/recepcao" className="btn">Abrir a Recepção</Link>
            <Link href="/config/avisos" className="btn2">Avisos</Link>
          </div>
        </div>
      </div>
    </Tela>
  );
}
