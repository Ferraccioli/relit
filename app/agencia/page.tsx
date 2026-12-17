import type { Metadata } from "next";
import Link from "next/link";
import { sair } from "@/acoes/conta";
import { Avatar } from "@/components/Avatar";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Tela } from "@/components/Tela";
import { acessoDaAgencia } from "@/lib/agencia.ts";
import { faixa } from "@/lib/dinheiro.ts";
import { clinicasDaAgencia } from "@/lib/painel.ts";
import { duracao, inicioDoMes, nomeDoMes, ultimaVez } from "@/lib/tempo.ts";

export const metadata: Metadata = { title: "Clínicas" };

const mil = (n: number) => n.toLocaleString("pt-BR");
const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);
const media = (valores: (number | null)[]) => {
  const ha = valores.filter((v) => v !== null);
  return ha.length ? Math.round(ha.reduce((s, v) => s + v, 0) / ha.length) : null;
};
const emDez = (n: number | null) => (n === null ? "-" : `${n} em 10`);

export default async function PaginaAgencia({ searchParams }: PageProps<"/agencia">) {
  const { usuario, agencia } = await acessoDaAgencia();
  const agora = new Date();
  const anterior = (await searchParams).mes === "anterior";
  const mes = inicioDoMes(agora, anterior ? -1 : 0);
  const linhas = await clinicasDaAgencia(agencia.id, mes, agora);
  const soma = (f: (r: (typeof linhas)[number]["r"]) => number) => linhas.reduce((s, l) => s + f(l.r), 0);
  const total: [number, number] = [soma((r) => r.valor.total[0]), soma((r) => r.valor.total[1])];
  const marcam = media(linhas.map((l) => l.r.emDez));
  const marcavam = media(linhas.map((l) => l.r.emDezAntes));
  const resposta = media(linhas.map((l) => l.r.resposta.dentro));
  const marcaram = soma((r) => r.desfechos.agendou);
  const cartoes = [
    ["Pode voltar com quem quase marcou", total[1] ? faixa(total) : "R$ 0", linhas.length === 1 ? "em 1 clínica" : `somando as ${linhas.length} clínicas`],
    ["Conversas retomadas", mil(soma((r) => r.desfechos.total)), marcaram === 1 ? "1 marcou" : `${mil(marcaram)} marcaram`],
    ["Viraram agendamento", emDez(marcam), `média das clínicas${marcavam === null ? "" : `. Era ${emDez(marcavam)} em ${nomeDoMes(inicioDoMes(mes, -1))}`}`],
    ["Resposta no horário", resposta === null ? "-" : duracao(resposta), "média das clínicas"],
  ];
  return (
    <div className="r">
      <div className="casca">
        <aside className="col" style={{ width: 256, flex: "none", padding: "24px 16px", gap: 6 }}>
          <div style={{ padding: "0 12px 20px" }}><span style={{ fontSize: 22, fontWeight: 500, letterSpacing: -0.6 }}>relit</span></div>
          <div className="row" style={{ gap: 12, padding: "0 12px 22px" }}>
            <Avatar nome={agencia.nome} de="clinica" tam={36} />
            <div className="col" style={{ gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{agencia.nome}</span>
              <span className="mut" style={{ fontSize: 12 }}>Acesso de agência</span>
            </div>
          </div>
          <Link href="/agencia" className="nav on" aria-current="page"><Icone nome="relatoriosCheio" /><span>Clínicas</span></Link>
          <span style={{ flex: 1 }} />
          {usuario.admin && <Link href="/teste" className="nav"><Icone nome="escudo" /><span>Painel de teste</span></Link>}
          <div className="row" style={{ gap: 12, padding: "14px 12px 0", marginTop: 8, borderTop: "1px solid #E2E1DC" }}>
            <Avatar nome={usuario.nome} foto={usuario.foto} de="gestao" tam={34} />
            <div className="col" style={{ gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.nome}</span>
              <span className="mut" style={{ fontSize: 12 }}>Só números</span>
            </div>
            <form action={sair} style={{ marginLeft: "auto" }}>
              <button aria-label="Sair" title="Sair" style={{ color: "#6B6F77", display: "flex", width: 36, height: 36, alignItems: "center", justifyContent: "center", border: "none", background: "none", borderRadius: 10 }}><Icone nome="sair" tam={18} /></button>
            </form>
          </div>
        </aside>
        <Tela
          titulo={`Suas clínicas em ${nomeDoMes(mes)}`}
          sub={linhas.length === 1 ? `1 clínica compartilha os números com a ${agencia.nome}` : `${linhas.length} clínicas compartilham os números com a ${agencia.nome}`}
          lado={
            <nav className="origem" aria-label="Período">
              {[false, true].map((antes) => (
                <Link key={String(antes)} href={antes ? "/agencia?mes=anterior" : "/agencia"} className={antes === anterior ? "on" : ""} aria-current={antes === anterior || undefined}>{maiuscula(nomeDoMes(inicioDoMes(agora, antes ? -1 : 0)))}</Link>
              ))}
            </nav>
          }
        >
          {linhas.length ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 1fr", gap: 16 }}>
                {cartoes.map(([nome, valor, texto], i) => (
                  <div key={nome} className={i ? "panel col" : "quente col"} style={{ gap: 16, justifyContent: "space-between" }}>
                    <span className={i ? "sub" : undefined} style={{ fontSize: 15, color: i ? undefined : "#6A4210" }}>{nome}</span>
                    <div className="col" style={{ gap: 6 }}>
                      <span style={{ fontSize: 44, lineHeight: 1, fontWeight: 300, letterSpacing: -1.6, whiteSpace: "nowrap" }}>{valor}</span>
                      <span className={i ? "mut" : undefined} style={{ fontSize: 14, lineHeight: 1.4, color: i ? undefined : "#6A4210" }}>{texto}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="panel col" style={{ gap: 8 }}>
                <div className="row" style={{ justifyContent: "space-between", paddingBottom: 12 }}>
                  <span className="h3">Por clínica</span>
                  <span className="mut" style={{ fontSize: 14 }}>Ordem: quem tem mais a recuperar</span>
                </div>
                <div className="ag hd">
                  {["Clínica", "Pode voltar", "Retomadas", "Marcaram", "Viraram agendamento", "Resposta no horário", "Última análise"].map((x) => <span key={x}>{x}</span>)}
                </div>
                {linhas.map(({ c, r }) => (
                  <div key={c.id} className="ag">
                    <div className="row" style={{ gap: 12, minWidth: 0 }}>
                      <Avatar nome={c.nome} foto={c.logo} de="neutro" tam={36} />
                      <div className="col" style={{ gap: 2, minWidth: 0 }}>
                        <span style={{ fontWeight: 500 }}>{c.nome}</span>
                        <span className="mut" style={{ fontSize: 13 }}>{c.cidade}</span>
                      </div>
                    </div>
                    <span style={{ color: "#A0560E" }}>{r.valor.total[1] ? faixa(r.valor.total) : "R$ 0"}</span>
                    <span>{mil(r.desfechos.total)}</span>
                    <span>{mil(r.desfechos.agendou)}</span>
                    <span className="row" style={{ gap: 8 }}>{emDez(r.emDez)}<Tendencia agora={r.emDez} antes={r.emDezAntes} /></span>
                    <span>{r.resposta.dentro === null ? "-" : duracao(r.resposta.dentro)}</span>
                    <span className="mut">{c.analisada_em ? ultimaVez(c.analisada_em, agora) : "nenhuma ainda"}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="panel col" style={{ flex: 1, gap: 24, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
              <Ilustra nome="vazio" altura={160} centro />
              <div className="col" style={{ gap: 10, alignItems: "center", maxWidth: 520 }}>
                <h2 className="h2">Nenhuma clínica compartilha os números</h2>
                <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>A clínica liga o acesso da agência em Configurações, Equipe.</span>
              </div>
            </div>
          )}
          <span className="mut" style={{ fontSize: 14 }}>A agência vê só números. Conversas, nomes e telefones dos pacientes ficam com a clínica.</span>
        </Tela>
      </div>
    </div>
  );
}

function Tendencia({ agora, antes }: { agora: number | null; antes: number | null }) {
  if (agora === null || antes === null) return null;
  const [texto, color, background] = agora > antes ? ["subiu", "#1E6B3E", "#E6F2EA"] : agora < antes ? ["caiu", "#8A4B0C", "#FDEBD3"] : ["igual", "#3A3D44", "#F2F2EF"];
  return <span style={{ display: "inline-flex", alignItems: "center", height: 24, padding: "0 8px", borderRadius: 999, fontSize: 12, color, background }}>{texto}</span>;
}
