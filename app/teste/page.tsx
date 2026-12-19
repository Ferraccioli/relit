import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icone } from "@/components/Icone";
import { Copiar } from "@/components/Pecas";
import { sql } from "@/lib/banco.ts";
import { asaasLigado } from "@/lib/cobranca.ts";
import { usuarioAtual } from "@/lib/sessao.ts";
import { ha } from "@/lib/tempo.ts";
import { iaLigada } from "@/lib/ia.ts";
import { lerNumeros } from "@/lib/sincronia.ts";
import { Autorizar, Clinicas, Endereco, Estados, Tirar } from "./Painel";

export const metadata: Metadata = { title: "Painel de teste" };
export const maxDuration = 300;

const PLANO = { gratis: "Grátis", diagnostico: "Diagnóstico completo", acompanhamento: "Acompanhamento" } as const;

export default async function Teste() {
  const u = await usuarioAtual();
  if (!u?.admin) notFound();
  const agora = new Date();
  const [autorizados, emails, clinicas] = await Promise.all([
    sql<{ email: string; admin: boolean; tem: boolean }[]>`select a.email, a.admin, u.id is not null as tem from autorizados a left join usuarios u on u.email = a.email order by a.criado_em`,
    sql<{ id: string; para: string; assunto: string; corpo: string; link: string | null; enviado: boolean; criado_em: Date }[]>`select * from emails order by id desc limit 20`,
    sql<{ id: string; nome: string; plano: keyof typeof PLANO; papel: string; passo: number }[]>`select c.id, c.nome, c.plano, c.passo, m.papel from membros m join clinicas c on c.id = m.clinica_id where m.usuario_id = ${u.id} order by m.criado_em desc`,
  ]);
  const numeros = clinicas[0] ? await lerNumeros(clinicas[0].id) : [];
  const oficial = numeros.find((n) => n.origem === "oficial");
  const ocupada = !oficial && numeros.length > 0;
  const nomeDaAtual = clinicas[0]?.nome || "clínica sem nome";
  const ligadas: [string, boolean, string][] = [
    ["Mensagem pronta com IA", iaLigada(), "Sem a chave, vale o modelo de cada situação."],
    ["Asaas de teste", asaasLigado(), "Sem a chave, o pagamento é encenado."],
    ["Envio de e-mail", !!process.env.RESEND_API_KEY, "Sem domínio, as mensagens ficam só aqui embaixo."],
  ];
  return (
    <div className="r" style={{ minHeight: "100vh", background: "#F3F3F1" }}>
      <main className="col" style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 40px 80px", gap: 24 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h1 className="h2" style={{ fontSize: 32 }}>Painel de teste</h1>
          <Link href="/inicio" className="btn2"><Icone nome="voltar" tam={18} />Voltar ao Relit</Link>
        </div>
        <div className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }}>
          {ligadas.map(([nome, on, sem]) => (
            <div key={nome} className="col" style={{ gap: 8, alignItems: "flex-start" }}>
              <div className="row" style={{ gap: 10 }}><span style={{ fontSize: 16, fontWeight: 500 }}>{nome}</span><span className={on ? "chip ok" : "chip neu"}>{on ? "Ligado" : "Desligado"}</span></div>
              {!on && <span className="mut" style={{ fontSize: 14 }}>{sem}</span>}
            </div>
          ))}
        </div>
        <div className="panel col" style={{ gap: 20 }}>
          <span className="h3">Clínicas</span>
          <Clinicas clinicas={clinicas.map((c) => ({ id: c.id, nome: c.nome || "Clínica sem nome", plano: c.passo < 5 ? "Primeiro acesso" : PLANO[c.plano] }))} papel={clinicas[0]?.papel === "recepcao" ? "recepcao" : "gestao"} />
        </div>
        {clinicas[0] && (
          <div className="panel col" style={{ gap: 20 }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div className="col" style={{ gap: 4 }}>
                <span className="h3">WhatsApp pela Dualhook</span>
                <span className="mut" style={{ fontSize: 14 }}>{oficial?.telefone_id ? `${oficial.telefone}, na ${nomeDaAtual}.` : ocupada ? `A ${nomeDaAtual} já tem um número. Use Começar do zero e volte aqui.` : `As conversas entram na ${nomeDaAtual}. Cole os dois na Dualhook antes de conectar o celular.`}</span>
              </div>
              {oficial && (oficial.telefone_id ? <span className={oficial.conectado ? "chip ok" : "chip bad"}>{oficial.conectado ? "Conectado" : "Desconectado"}</span> : oficial.verificado_em ? <span className="chip ok">Endereço conferido pela Meta</span> : <span className="chip neu">Esperando a Dualhook</span>)}
            </div>
            {oficial?.telefone_id ? <span style={{ fontSize: 15 }}>Último evento {ha(oficial.ultimo_evento_em ?? oficial.conectado_em, agora)}</span> : !ocupada && <Endereco jaTem={!!oficial} />}
          </div>
        )}
        {clinicas[0]?.passo === 5 && !oficial && (
          <div className="panel col" style={{ gap: 20 }}>
            <div className="col" style={{ gap: 4 }}>
              <span className="h3">Ver um estado</span>
              <span className="mut" style={{ fontSize: 14 }}>Muda a {clinicas[0].nome || "clínica atual"} na hora.</span>
            </div>
            <Estados />
          </div>
        )}
        <div className="panel col" style={{ gap: 8 }}>
          <span className="h3" style={{ paddingBottom: 8 }}>Quem pode entrar</span>
          {autorizados.map((a) => (
            <div key={a.email} className="row" style={{ gap: 12, padding: "10px 0", borderTop: "1px solid #ECECE8" }}>
              <span style={{ flex: 1, fontSize: 15 }}>{a.email}</span>
              {a.admin && <span className="chip neu">Vê este painel</span>}
              <span className={a.tem ? "chip ok" : "chip warn"}>{a.tem ? "Conta criada" : "Ainda sem conta"}</span>
              {a.email !== u.email ? <Tirar email={a.email} rotulo={`Tirar ${a.email}`} /> : <span style={{ width: 40 }} />}
            </div>
          ))}
          <Autorizar />
        </div>
        <div className="panel col" style={{ gap: 8 }}>
          <span className="h3" style={{ paddingBottom: 8 }}>E-mails</span>
          {!emails.length && <span className="mut" style={{ fontSize: 15 }}>Nenhum e-mail ainda.</span>}
          {emails.map((e) => (
            <div key={e.id} className="row" style={{ gap: 20, padding: "14px 0", borderTop: "1px solid #ECECE8", alignItems: "flex-start" }}>
              <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>{e.assunto}</span>
                <span className="mut" style={{ fontSize: 13 }}>Para {e.para}, {ha(e.criado_em, agora)}{e.enviado ? "" : ". Não saiu daqui"}</span>
                <span className="sub" style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-line" }}>{e.corpo}</span>
              </div>
              {e.link && <Copiar texto={e.link} estilo={{ height: 40, fontSize: 14 }} icone>Copiar link</Copiar>}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
