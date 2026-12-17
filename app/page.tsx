import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icone } from "@/components/Icone";
import { ComoFunciona, Perguntas } from "@/components/Site";
import { preco } from "@/lib/dinheiro.ts";
import { PRECO } from "@/lib/tipos.ts";
import "./site.css";

export const metadata: Metadata = { title: { absolute: "Relit: quem parou de ser atendido no WhatsApp da clínica" } };

const PLANOS = [
  { nome: "Diagnóstico grátis", preco: "R$ 0", quando: "uma vez", botao: "Fazer grátis", tem: ["As 100 conversas mais recentes", "Relatório de uma página", "Três ações para a semana"] },
  { nome: "Diagnóstico completo", preco: preco(PRECO.diagnostico), quando: "uma vez", botao: "Comprar diagnóstico", tem: ["Últimos 30 dias, até 1.000 conversas", "Quem retomar primeiro, com a mensagem", "Primeiro mês de acompanhamento grátis"] },
  { nome: "Acompanhamento", preco: preco(PRECO.acompanhamento), quando: "por mês", botao: "Assinar", tem: ["Análise quando a recepção pedir, com lembrete", "Resumo toda segunda", "Relatório do mês para você e a agência"], destaque: true },
];
const PAPEIS = [["balao", "Recepção", "A lista do dia"], ["grafico", "Gestão", "Tudo, e o plano"], ["cadeado", "Agência", "Só os números"]] as const;
const menor = { fontSize: "clamp(34px,3.6vw,48px)" };

export default function Site() {
  return (
    <div className="s">
      <div className="wrap">
        <header className="nav">
          <span style={{ fontSize: 24, fontWeight: 500, letterSpacing: -0.6 }}>relit</span>
          <nav className="navl" aria-label="Seções">
            <a href="#como">Como funciona</a>
            <a href="#precos">Preços</a>
            <a href="#perguntas">Perguntas</a>
          </nav>
          <div className="navr">
            <Link href="/entrar" className="in">Entrar</Link>
            <a href="#precos" className="btn sm">Diagnóstico grátis</a>
          </div>
        </header>
        <main>
          <section className="hero">
            <h1 className="d1">
              Quem escreve depois das 17h
              <br />{" "}
              <span className="hl">ainda quer marcar.</span>
            </h1>
            <div className="herorow2">
              <p>O Relit mostra quem tem mais chance de marcar entre quem parou no WhatsApp, com a mensagem pronta.</p>
              <div className="ctaw">
                <div className="ctas">
                  <a href="#como" className="btn2">Ver como funciona</a>
                  <a href="#precos" className="btn">Fazer o diagnóstico grátis</a>
                </div>
                <div className="brinde"><Icone nome="presente" tam={18} /><span><b>Primeiro mês grátis</b> · com acesso a relatórios semanais da sua operação</span></div>
              </div>
            </div>
          </section>
          <div className="stage">
            <Image className="bg" src="/img/onibus.jpg" alt="" width={2400} height={1350} sizes="100vw" />
            <div className="main">
              <Image className="shot" src="/img/tela-recepcao.webp" alt="Recepção no Relit: 8 pacientes para retomar hoje, com a mensagem pronta e o botão para abrir no WhatsApp Web" width={1440} height={900} sizes="(max-width: 1280px) 90vw, 1100px" priority />
            </div>
          </div>
          <section className="case2 dark" id="caso">
            <div className="chead">
              <div>
                <h2 className="h2">Fora do horário, a resposta <span className="hl">levou 12 horas.</span></h2>
                <p className="lead">Diagnóstico grátis de uma clínica de oftalmologia no Maranhão, com 40 conversas de anúncio.</p>
              </div>
              <div className="cmp2">
                <div>
                  <div className="lab"><span>Clínica aberta</span><span className="mid" style={{ color: "#FFFFFF" }}>24 min</span></div>
                  <div className="track"><div style={{ width: "4%", background: "#8C9097" }} /></div>
                </div>
                <div>
                  <div className="lab"><span>Clínica fechada</span><span className="mid amb">12 h</span></div>
                  <div className="track"><div style={{ width: "100%", background: "#FFC67A" }} /></div>
                </div>
              </div>
            </div>
            <Image className="shot" src="/img/tela-diagnostico.webp" alt="Diagnóstico grátis no Relit: 40 conversas de anúncio, 22 pacientes pararam perto de marcar, 8 com mais chance, e 12 horas de espera fora do horário" width={1440} height={1120} sizes="(max-width: 1280px) 90vw, 1150px" style={{ aspectRatio: "1440/1120" }} />
          </section>
          <section className="sec" id="como">
            <h2 className="h2">Três passos até <span className="hl">a lista da recepção</span></h2>
            <ComoFunciona />
          </section>
          <section className="sec">
            <div className="split">
              <div>
                <h2 className="h2" style={menor}>Cada pessoa vê <span className="hl">só o que vai usar</span></h2>
                <div className="roles" style={{ marginTop: 40 }}>
                  {PAPEIS.map(([icone, nome, ve]) => (
                    <div key={nome} className="role">
                      <span className="i"><Icone nome={icone} /></span>
                      <span><b>{nome}</b><span className="d">{ve}</span></span>
                    </div>
                  ))}
                </div>
              </div>
              <Image className="shot" src="/img/tela-equipe.webp" alt="Equipe nas configurações do Relit: gestão, duas pessoas da recepção e a agência com acesso só aos números" width={1440} height={900} sizes="(max-width: 1280px) 65vw, 840px" />
            </div>
          </section>
          <section className="sec" id="precos">
            <h2 className="h2">Comece pelo diagnóstico, <span className="hl">sem pagar nada</span></h2>
            <div className="plans">
              {PLANOS.map((p) => (
                <div key={p.nome} className={p.destaque ? "plan rec" : "plan"}>
                  <h3>{p.nome}{p.destaque && <span className="chip" style={{ background: "#FFC67A", color: "#4A2E08" }}>Recomendado</span>}</h3>
                  <div className="price"><b>{p.preco}</b><span className="mut">{p.quando}</span></div>
                  <Link href="/criar-conta" className={p.destaque ? "btn light" : "btn2"} style={p.destaque ? undefined : { background: "#F2F2EF" }}>{p.botao}</Link>
                  <ul className="feat">
                    {p.tem.map((x) => <li key={x}><Icone nome="check" tam={18} cor={p.destaque ? "#FFC67A" : undefined} /><span>{x}</span></li>)}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mut" style={{ margin: "20px 0 0", fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}><Icone nome="escudo" tam={16} />Pagamento pelo Asaas, no cartão, Pix ou boleto. Cancele quando quiser.</p>
          </section>
          <section className="faq" id="perguntas">
            <h2 className="h2" style={menor}>Perguntas <span className="hl">antes de conectar</span></h2>
            <Perguntas />
          </section>
          <section className="end dark">
            <div className="endt">
              <h2 className="h2">Quantos pacientes <span className="hl">esperaram até segunda?</span></h2>
              <Link href="/criar-conta" className="btn light">Fazer o diagnóstico grátis</Link>
            </div>
            <div className="endp"><Image src="/img/rede.jpg" alt="Paciente deitado na rede da varanda no fim do domingo, olhando o celular sem resposta" width={2000} height={1500} sizes="(max-width: 1280px) 40vw, 450px" /></div>
          </section>
        </main>
        <footer className="foot">
          <span style={{ fontSize: 20, fontWeight: 500, letterSpacing: -0.6 }}>relit</span>
          <nav aria-label="Rodapé">
            <a href="#como">Como funciona</a>
            <a href="#precos">Preços</a>
            <a href="#perguntas">Perguntas</a>
            <Link href="/entrar">Entrar</Link>
          </nav>
          <span>Relit, 2026</span>
        </footer>
      </div>
    </div>
  );
}
