import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icone } from "@/components/Icone";
import { ComoFunciona, Perguntas } from "@/components/Site";
import { precoCheio } from "@/lib/dinheiro.ts";
import { PRECO } from "@/lib/tipos.ts";
import "./site.css";

export const metadata: Metadata = { title: { absolute: "Relit: quanto dinheiro ficou parado no WhatsApp da sua clínica" } };

const PLANOS = [
  { nome: "Diagnóstico grátis", preco: "R$ 0", quando: "uma vez", botao: "Fazer grátis", tem: ["As 100 conversas mais recentes", "Potencial de retorno estimado", "Três ações para a semana"] },
  { nome: "Diagnóstico completo", preco: precoCheio(PRECO.diagnostico), quando: "uma vez", botao: "Comprar diagnóstico", tem: ["Últimos 30 dias, até 1.000 conversas", "Quem retomar, com valor e mensagem", "Motivos e plano de 30 dias", "1º mês de acompanhamento grátis"] },
  { nome: "Acompanhamento", preco: precoCheio(PRECO.acompanhamento), quando: "por mês", botao: "Assinar", tem: ["Análise sempre que a recepção pedir", "Lembrete quando a lista fica parada", "Resumo da semana e relatório do mês", "1 número e 1.500 conversas por mês"], destaque: true },
];
const PAPEIS = [
  ["grafico", "Gestão", "Potencial de retorno, motivos e o plano do mês. Para decidir se é hora de contratar, ajustar o horário ou investir mais em anúncio."],
  ["balao", "Recepção", "A lista do dia, com a mensagem a um clique. Feita para ajudar quem atende: menos tempo procurando conversa, mais tempo retomando paciente."],
  ["cadeado", "Agência", "Só os números que a clínica autorizar. Para planejar junto com a clínica. Sem conversas, nomes ou telefones, e a clínica liga e desliga o acesso quando quiser."],
] as const;
const PAPEIS_TRES = [
  ["A agência", "Traz o paciente até o WhatsApp", "Cuida dos anúncios, do público e da campanha. Continua igual."],
  ["A recepção", "Conversa com o paciente e marca", "O atendimento segue com pessoas, pelo WhatsApp da clínica. Continua igual."],
] as const;
const VE = [
  ["Quem ainda dá para retomar.", "Com a temperatura e o potencial de retorno de cada um. A recepção começa por quem vale mais."],
  ["Por que o paciente parou.", "Preço sem retorno, pergunta no ar, texto do serviço errado. Cada motivo com o trecho da conversa."],
  ["Em que etapa o paciente desiste.", "Do anúncio até a agenda, você vê onde cada conversa parou. Clínica e agência ajustam juntas o que vem depois do clique."],
  ["O que mudar, e se mudou.", "Três ações por mês, medidas nas próprias conversas. Você vê o antes e o depois."],
];
const EXEMPLO = [["Conversa 39", "Quente", "R$ 2,6 mil"], ["Conversa 14", "Quente", "R$ 2,1 mil"], ["Conversa 52", "Morna", "R$ 1,7 mil"]];
const CARTEIRA = [["CL", "Clínica Lumi", "R$ 38 a 51 mil"], ["VN", "Visão Norte", "R$ 22 a 30 mil"], ["OS", "Olhar Saúde", "R$ 12 a 16 mil"]];
const AGENCIA = ["A clínica contrata e decide o que você vê", "Números do anúncio até a agenda, sem conversas nem nomes", "Pauta pronta para a reunião, com plano de ação conjunto", "[Comissão recorrente para quem indica]"];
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
            <a href="#agencias">Para agências</a>
            <a href="#perguntas">Perguntas</a>
          </nav>
          <div className="navr">
            <Link href="/entrar" className="in">Entrar</Link>
            <a href="#precos" className="btn sm">Diagnóstico grátis</a>
          </div>
        </header>
        <main>
          <section className="hero3">
            <div>
              <h1 className="d2">Quanto dinheiro ficou <span className="hl">parado no WhatsApp</span> da sua clínica?</h1>
              <p className="lead" style={{ fontSize: 20, maxWidth: 600, marginTop: 28 }}>O Relit encontra os pacientes que quase marcaram e ficaram esquecidos no WhatsApp, estima o potencial de retorno de cada um e entrega à recepção a lista de quem retomar primeiro, com a mensagem a um clique.</p>
              <div className="ctas" style={{ marginTop: 36 }}>
                <Link href="/criar-conta" className="btn">Fazer o diagnóstico grátis</Link>
                <a href="#como" className="btn2">Ver como funciona</a>
              </div>
              <div className="gar">
                {["Mesmo número e mesmo aplicativo", "Conexão oficial da Meta", "Não enviamos mensagem a pacientes"].map((x) => <span key={x}><Icone nome="check" tam={18} />{x}</span>)}
              </div>
            </div>
            <div className="excard">
              <span className="mut" style={{ fontSize: 14 }}>Exemplo ilustrativo: clínica de olhos, últimos 30 dias</span>
              <div>
                <div className="hl" style={{ fontSize: 56, lineHeight: 1, fontWeight: 300, letterSpacing: "-0.04em", whiteSpace: "nowrap" }}>R$ 118 a 158 mil</div>
                <p style={{ margin: "12px 0 0", fontSize: 15, lineHeight: 1.5, color: "#55595F" }}>de potencial de retorno em 271 conversas que quase marcaram. 34 ainda estão quentes.</p>
              </div>
              <div>
                <span style={{ fontSize: 14, fontWeight: 500 }}>Quem retomar primeiro</span>
                {EXEMPLO.map(([n, t, v], i) => (
                  <div key={n} className="li" style={i === 0 ? { marginTop: 8 } : undefined}>
                    <span style={{ flex: 1 }}>{n}</span>
                    <span className={t === "Quente" ? "chip warn" : "chip neu"}>{t}</span>
                    <span style={{ width: 76, textAlign: "right" }}>{v}</span>
                  </div>
                ))}
              </div>
              <span className="mut" style={{ fontSize: 13, lineHeight: 1.5 }}>Dados fictícios. Estimativa em faixa, sem garantia de receita. <a href="#conta" style={{ textDecoration: "underline" }}>Veja como a conta é feita</a></span>
            </div>
          </section>
          <section className="cena dark">
            <div className="chat">
              <div className="b in">Oi! Quanto fica a avaliação de catarata?</div>
              <div className="b out">A consulta fica R$ 170, e o médico já avalia a cirurgia.</div>
              <div className="b in">Ótimo! Pode ser sexta de manhã?</div>
              <div className="b out">Vou verificar a agenda e já te aviso.</div>
              <div className="gap">5 dias sem nenhuma mensagem</div>
            </div>
            <div className="col2">
              <h2 className="h2">Ela quase marcou. <span className="hl">Ninguém voltou a falar com ela.</span></h2>
              <p className="lead" style={{ color: "#A9ABB1" }}>Pediu o preço, escolheu o dia e ficou esperando uma confirmação que não veio. O anúncio fez a parte dele. A conversa esfriou no WhatsApp, onde nenhum relatório olha.</p>
              <div className="faixa">
                <div><b>Anúncio</b><span>Medido: cliques, leads, custo</span></div>
                <div className="off"><b>WhatsApp</b><span>Ninguém mede</span></div>
                <div><b>Agenda</b><span>Medida: consultas e cirurgias</span></div>
              </div>
              <p className="dado"><b>67%</b> das clínicas e hospitais do Brasil nunca mapearam a jornada do paciente.<span>Fonte: Panorama das Clínicas e Hospitais 2026, Doctoralia e Feegow.</span></p>
            </div>
          </section>
          <section className="sec">
            <div className="split2">
              <h2 className="h2">O que é <span className="hl">o Relit</span></h2>
              <p className="lead" style={{ margin: 0, maxWidth: 620 }}>O Relit é uma plataforma de inteligência comercial para clínicas que atendem pelo WhatsApp. Ele lê as conversas da clínica, encontra os pacientes que quase marcaram e mostra o potencial de retorno de cada um, para a recepção saber quem retomar primeiro.</p>
            </div>
            <div className="three">
              {PAPEIS_TRES.map(([quem, t, d]) => (
                <div key={quem} className="card"><span className="mut" style={{ fontSize: 14 }}>{quem}</span><h3>{t}</h3><p>{d}</p></div>
              ))}
              <div className="card warmc"><span style={{ fontSize: 14, color: "#8A4B0C" }}>O Relit</span><h3>Mostra o que acontece entre o clique e a agenda</h3><p style={{ color: "#6A4210" }}>Aponta quem quase marcou, por que parou e o que fazer. Clínica e agência olham os mesmos números e ajustam juntas.</p></div>
            </div>
            <p className="mut" style={{ margin: "20px 0 0", fontSize: 15 }}>O Relit não faz anúncio, não conversa com pacientes e não substitui seu sistema de agenda ou CRM.</p>
          </section>
          <section className="sec">
            <div className="vgrid">
              <div>
                <h2 className="h2" style={menor}>Cada conversa parada é <span className="hl">um lead que você já pagou</span></h2>
                <p className="lead">O Relit mostra o que aconteceu entre o anúncio e a agenda, e o que fazer com isso.</p>
                <ol className="nums">
                  {VE.map(([t, d], i) => <li key={t}><span className="k">{i + 1}</span><span><b>{t}</b> {d}</span></li>)}
                </ol>
              </div>
              <div className="view" style={{ minHeight: 0 }}>
                <Image className="shot" src="/img/tela-diagnostico.webp" alt="Diagnóstico no Relit: conversas, espera fora do horário e quem parou na última mensagem da clínica" width={1440} height={1120} sizes="(max-width: 1280px) 90vw, 640px" style={{ aspectRatio: "1440/1120" }} />
              </div>
            </div>
          </section>
          <section className="sec" id="como">
            <h2 className="h2">Três passos, <span className="hl">sem trocar de número</span></h2>
            <ComoFunciona />
          </section>
          <section className="sec">
            <div className="split">
              <div>
                <h2 className="h2" style={menor}>Cada pessoa vê <span className="hl">o que precisa para agir</span></h2>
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
            <h2 className="h2">Comece <span className="hl">sem pagar nada</span></h2>
            <p className="lead">O diagnóstico grátis mostra o tamanho do problema. Você decide o próximo passo depois.</p>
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
            <p className="mut" style={{ margin: "20px 0 0", fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}><Icone nome="escudo" tam={16} />Pagamento no cartão e Pix. Cancele quando quiser.</p>
          </section>
          <section className="sec ag" id="agencias">
            <div>
              <h2 className="h2" style={menor}>Mostre ao seu cliente <span className="hl">o que acontece depois do clique</span></h2>
              <p className="lead">Sua campanha entrega o paciente no WhatsApp. O Relit mostra o resto do caminho até a agenda, para você e a clínica decidirem juntos o que ajustar: campanha, horário ou atendimento.</p>
              <ul className="feat" style={{ marginTop: 28 }}>
                {AGENCIA.map((x) => <li key={x}><Icone nome="check" tam={18} /><span>{x}</span></li>)}
              </ul>
              <p className="mut" style={{ margin: "24px 0 0", fontSize: 15, lineHeight: 1.5, maxWidth: 520 }}>O Relit não faz gestão de tráfego e não disputa clientes com agências. A gente cresce com vocês.</p>
              <a href="#agencias" className="btn" style={{ marginTop: 28 }}>Quero ser parceira</a>
            </div>
            <div className="cart">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><span style={{ fontSize: 18, fontWeight: 500 }}>Clínicas parceiras</span><span className="mut" style={{ fontSize: 14 }}>Novembro</span></div>
              <div className="crows">
                {CARTEIRA.map(([av, nome, fx]) => (
                  <div key={nome} className="crow"><span className="av">{av}</span><span style={{ flex: 1 }}><b>{nome}</b><span className="mut">Oftalmologia</span></span><span className="fx">{fx}</span></div>
                ))}
              </div>
              <span className="mut" style={{ fontSize: 13, lineHeight: 1.5 }}>Potencial de retorno em faixa, por clínica. Exemplo ilustrativo. A agência não vê conversas, nomes nem telefones.</span>
            </div>
          </section>
          <section className="faq" id="perguntas">
            <div>
              <h2 className="h2" style={menor}>Antes <span className="hl">de conectar</span></h2>
              <p className="lead" style={{ fontSize: 17 }}>O que gestores e agências mais perguntam antes de conectar o WhatsApp.</p>
            </div>
            <Perguntas />
          </section>
          <section className="sec conta" id="conta">
            <div>
              <h2 className="h2" style={{ fontSize: "clamp(30px,3vw,40px)" }}>Uma estimativa <span className="hl">com os números da sua clínica</span></h2>
              <p className="lead" style={{ fontSize: 17 }}>Você ajusta preços e taxas a qualquer momento, e a conta é refeita. É uma estimativa, sem garantia de receita.</p>
            </div>
            <div className="form">
              <div className="fr"><span><b>Pacientes sem agendamento</b></span><span className="x">×</span><span><b>Quantos costumam marcar</b></span><span className="x">×</span><span><b>Valor do serviço</b></span></div>
              <div className="fr"><span className="x">=</span><span className="r"><b>Potencial de retorno</b>em faixa</span></div>
            </div>
          </section>
          <section className="end dark">
            <div className="endt">
              <div>
                <h2 className="h2">Quantos pacientes quase marcaram e <span className="hl">ficaram esquecidos no seu WhatsApp?</span></h2>
                <p className="lead" style={{ color: "#A9ABB1", marginTop: 16 }}>Descubra no diagnóstico grátis. Sem cartão, sem trocar de número.</p>
              </div>
              <Link href="/criar-conta" className="btn light">Fazer o diagnóstico grátis</Link>
            </div>
            <div className="endp"><Image src="/img/rede.jpg" alt="Paciente deitado na rede da varanda no fim do domingo, olhando o celular sem resposta" width={2000} height={1500} sizes="(max-width: 1280px) 40vw, 450px" /></div>
          </section>
        </main>
        <footer className="foot">
          <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 20, fontWeight: 500, letterSpacing: -0.6, color: "#15171B" }}>relit</span>
            <span>Inteligência comercial para clínicas que atendem pelo WhatsApp. 2026.</span>
          </span>
          <nav aria-label="Rodapé">
            <a href="#como">Como funciona</a>
            <a href="#agencias">Para agências</a>
            <a href="#perguntas">Perguntas</a>
            <a href="#perguntas">Segurança e LGPD</a>
          </nav>
          <span>[RAZÃO SOCIAL] · CNPJ [00.000.000/0001-00] · [contato@dominio]</span>
        </footer>
      </div>
    </div>
  );
}
