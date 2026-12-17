import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { enviarRelatorio } from "@/acoes/relatorio";
import { Enviar } from "@/components/Enviar";
import { Filtros } from "@/components/Filtros";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Barra, Colunas, Legenda, contaDoValor } from "@/components/Partes";
import { Pausada } from "@/components/Pausada";
import { Tela } from "@/components/Tela";
import { agenciaDa } from "@/lib/agencia.ts";
import { faixa, valorCurto } from "@/lib/dinheiro.ts";
import { nomeDoNumero } from "@/lib/nomes.ts";
import { filtroDa, mesesComRelatorio, proximosPassos, relatorioDoMes } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { lerNumeros, lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, diaDoMes, duracao, inicioDoMes, nomeDoMes } from "@/lib/tempo.ts";
import { TrocarMes } from "./TrocarMes";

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
  const [r, numeros, agencia] = await Promise.all([relatorioDoMes(c, await lerServicos(c.id), mes, agora, filtroDa(q)), lerNumeros(c.id), agenciaDa(c)]);
  const chave = chaveDia(mes).slice(0, 7);
  const noPdf = new URLSearchParams([...q].filter(([k]) => k !== "mes"));
  const agendaram = r.desfechos.agendou;
  const maiorRazao = r.razoes[0]?.n ?? 1;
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
      <div style={{ display: "grid", gridTemplateColumns: "1.7fr 1fr 1fr 1fr", gap: 16 }}>
        <div className="quente col" style={{ gap: 28, justifyContent: "space-between" }}>
          <span style={{ fontSize: 15, color: "#6A4210" }}>Pode voltar com quem quase marcou</span>
          <div className="col" style={{ gap: 8 }}>
            <span style={{ fontSize: 56, lineHeight: 1, fontWeight: 300, letterSpacing: -2, whiteSpace: "nowrap" }} title={contaDoValor(r.valor.linhas)}>{r.parados ? faixa(r.valor.total) : "R$ 0"}</span>
            <span style={{ fontSize: 14, color: "#6A4210" }}>{r.parados === 1 ? "1 paciente parou e ainda não marcou" : `${mil(r.parados)} pacientes pararam e ainda não marcaram`}</span>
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
      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16 }}>
        <div className="panel col" style={{ gap: 20 }}>
          <div className="col" style={{ gap: 12 }}>
            <span className="h3">Retomados por semana</span>
            <Legenda {...r.desfechos} />
          </div>
          <Colunas semana altura={250} fatias={r.semanas.map((s) => ({ ...s, titulo: `Dias ${s.rotulo}` }))} />
        </div>
        <div className="panel col" style={{ gap: 18 }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="h3">Por que não marcaram</span>
            {r.desfechos.nao > 0 && <span className="mut" style={{ fontSize: 14 }}>{r.desfechos.nao === 1 ? "1 paciente, lido" : `${mil(r.desfechos.nao)} pacientes, lido`} nas conversas</span>}
          </div>
          {r.razoes.map((x) => <Barra key={x.nome} nome={x.nome} valor={mil(x.n)} parte={x.n / maiorRazao} cor="#D9634A" />)}
          {!r.razoes.length && <Sem texto="Ninguém deixou de marcar no mês" />}
        </div>
      </div>
      <div className="panel col" style={{ gap: 18 }}>
        <div className="col" style={{ gap: 4 }}>
          <span className="h3">Plano de ação</span>
          <span className="mut" style={{ fontSize: 14 }}>O que as conversas de {nomeDoMes(mes)} pedem, em ordem de impacto</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {proximosPassos(r, c.janela_min).map((a) => (
            <div key={a.titulo} className="col" style={{ gap: 8, padding: "22px 24px", borderRadius: 20, background: "#F7F7F5" }}>
              <span style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.35 }}>{a.titulo}</span>
              <span className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>{a.texto}</span>
            </div>
          ))}
        </div>
      </div>
    </Tela>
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
