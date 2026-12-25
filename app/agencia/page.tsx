import type { Metadata } from "next";
import Link from "next/link";
import { sair } from "@/acoes/conta";
import { TabelaDeAnuncios } from "@/components/Anuncios";
import { Avatar } from "@/components/Avatar";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Tela } from "@/components/Tela";
import { TrocarMes } from "@/components/TrocarMes";
import { acessoDaAgencia } from "@/lib/agencia.ts";
import { type Anuncios, repartir } from "@/lib/anuncios.ts";
import { contasDeAnuncio } from "@/lib/anuncios-contas.ts";
import { faixa, preco } from "@/lib/dinheiro.ts";
import { assuntosDaAgencia, clinicasDaAgencia, mesesDaAgencia, porcentagem } from "@/lib/painel.ts";
import { diasUteisDepois } from "@/lib/motor.ts";
import { expediente } from "@/lib/sincronia.ts";
import { Convidar } from "./Convidar";
import { chaveDia, duracao, inicioDoMes, nomeDoMes, ultimaVez } from "@/lib/tempo.ts";
import type { Clinica } from "@/lib/tipos.ts";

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
  const [q, datas] = await Promise.all([searchParams, mesesDaAgencia(agencia.id, agora)]);
  const meses = datas.map((data) => ({ data, chave: chaveDia(data).slice(0, 7), nome: maiuscula(nomeDoMes(data)) }));
  const { data: mes, chave } = meses.find((m) => m.chave === q.mes) ?? meses[0];
  const linhas = (await clinicasDaAgencia(agencia.id, mes, agora)).map((l) => {
    const o = l.r.origem;
    return {
      ...l,
      alerta: {
        anuncio: o.anuncio.taxa !== null && o.direto.taxa !== null && o.anuncio.taxa < o.direto.taxa / 2,
        resposta: l.r.resposta.dentro !== null && l.r.resposta.dentro > 2 * l.c.janela_min,
        analise: !l.c.analisada_em || diasUteisDepois(l.c.analisada_em, agora, expediente(l.c)) > l.c.lembrete.dias,
      },
    };
  });
  const anuncios = await Promise.all(linhas.map(async ({ c, r }) => ({ c, a: repartir(r.origem.anuncio, (await contasDeAnuncio(c.id)).contas) })));
  const assuntos = assuntosDaAgencia(linhas, agora);
  const vermelho = (sim: boolean, senao?: React.CSSProperties) => (sim ? { color: "#B3261E", fontWeight: 500 } : senao);
  const soma = (f: (r: (typeof linhas)[number]["r"]) => number) => linhas.reduce((s, l) => s + f(l.r), 0);
  const total: [number, number] = [soma((r) => r.valor.total[0]), soma((r) => r.valor.total[1])];
  const marcam = media(linhas.map((l) => l.r.emDez));
  const marcavam = media(linhas.map((l) => l.r.emDezAntes));
  const resposta = media(linhas.map((l) => l.r.resposta.dentro));
  const marcaram = soma((r) => r.desfechos.agendou);
  const cartoes = [
    ["Receita a recuperar", total[1] ? faixa(total) : "R$ 0", linhas.length === 1 ? "em 1 clínica" : `somando as ${linhas.length} clínicas`],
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
          junto={meses.length > 1 && <TrocarMes atual={chave} meses={meses.map((m) => ({ chave: m.chave, nome: m.nome }))} />}
          sub={linhas.length === 1 ? `1 clínica compartilha os números com a ${agencia.nome}` : `${linhas.length} clínicas compartilham os números com a ${agencia.nome}`}
          lado={<Convidar caminho={`/convite-agencia/${agencia.id}`} />}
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
                  {["Clínica", "Receita a recuperar", "Retomadas", "Conversão do anúncio", "Conversão direta", "Resposta no horário", "Última análise"].map((x) => <span key={x}>{x}</span>)}
                </div>
                {linhas.map(({ c, r, alerta }) => (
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
                    <span style={vermelho(alerta.anuncio)}>{porcentagem(r.origem.anuncio.taxa)}</span>
                    <span>{porcentagem(r.origem.direto.taxa)}</span>
                    <span style={vermelho(alerta.resposta)}>{r.resposta.dentro === null ? "-" : duracao(r.resposta.dentro)}</span>
                    <span style={vermelho(alerta.analise, { color: "#6B6F77" })}>{c.analisada_em ? ultimaVez(c.analisada_em, agora) : "nenhuma ainda"}</span>
                  </div>
                ))}
              </div>
              <AnunciosPorClinica linhas={anuncios} />
              <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 16 }}>
                <div className="panel col" style={{ gap: 4 }}>
                  <span className="h3" style={{ paddingBottom: 10 }}>Assuntos para as próximas reuniões</span>
                  {assuntos.map((a) => (
                    <div key={a.titulo} className="col" style={{ gap: 4, padding: "16px 0", borderTop: "1px solid #ECECE8" }}>
                      <span style={{ fontSize: 16, fontWeight: 500 }}>{a.titulo}</span>
                      <span className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>{a.texto}</span>
                    </div>
                  ))}
                  {!assuntos.length && <span className="mut" style={{ fontSize: 15, padding: "16px 0", borderTop: "1px solid #ECECE8" }}>Nenhuma clínica pede atenção neste mês.</span>}
                </div>
                <Privacidade />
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
        </Tela>
      </div>
    </div>
  );
}

/** Custo e resultado dos anúncios de cada clínica, com as campanhas dentro. Só aparece quando alguma conectou a conta. */
function AnunciosPorClinica({ linhas }: { linhas: { c: Clinica; a: Anuncios | null }[] }) {
  const com = linhas.flatMap(({ c, a }) => (a ? [{ c, a }] : [])).sort((x, y) => y.a.total.investimento - x.a.total.investimento);
  if (!com.length) return null;
  const custo = (v: number | null) => (v === null ? "-" : preco(v));
  return (
    <div className="panel col" style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: "space-between", paddingBottom: 12 }}>
        <span className="h3">Anúncios</span>
        <span className="mut" style={{ fontSize: 14 }}>Ordem: quem mais investe</span>
      </div>
      <div className="an hd">
        {["Clínica", "Investimento", "Conversas", "Custo por conversa", "Agendaram", "Custo por agendamento", ""].map((x) => <span key={x}>{x}</span>)}
      </div>
      {com.map(({ c, a }, i) => (
        <details key={c.id} open={i === 0}>
          <summary className="an">
            <span className="row" style={{ gap: 12, fontWeight: 500 }}><Avatar nome={c.nome} foto={c.logo} de="neutro" tam={36} />{c.nome}</span>
            <span>{preco(a.total.investimento)}</span>
            <span>{mil(a.total.conversas)}</span>
            <span>{custo(a.total.porConversa)}</span>
            <span>{mil(a.total.agendaram)}<span className="mut"> · {porcentagem(a.total.taxa)}</span></span>
            <span style={{ fontWeight: 500 }}>{custo(a.total.porAgendamento)}</span>
            <Icone nome="abaixo" />
          </summary>
          <div style={{ padding: "20px 24px 8px", marginBottom: 16, borderRadius: 20, background: "#F7F7F5" }}><TabelaDeAnuncios titulo="Campanha" linhas={a.campanhas} /></div>
        </details>
      ))}
    </div>
  );
}

const Privacidade = () => (
  <div className="col" style={{ borderRadius: 24, padding: 28, gap: 14, background: "#15171B", color: "#FFFFFF" }}>
    <span style={{ color: "#FFC67A" }}><Icone nome="escudo" tam={28} /></span>
    <span style={{ fontSize: 22, letterSpacing: -0.5 }}>A agência vê só números</span>
    <span style={{ fontSize: 15, lineHeight: 1.5, color: "#C9C8C2" }}>Conversas, nomes e telefones dos pacientes ficam com a clínica, que pode desligar este acesso quando quiser.</span>
    <span style={{ fontSize: 15, lineHeight: 1.5, color: "#C9C8C2" }}>Quem conecta o WhatsApp é sempre a clínica. Você envia o convite do diagnóstico grátis.</span>
  </div>
);
