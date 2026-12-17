"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { conectarSimulado, salvarPasso } from "@/acoes/clinica";
import { sair } from "@/acoes/conta";
import { Codigo } from "@/components/Codigo";
import { EnviarArquivo } from "@/components/EnviarArquivo";
import { Horarios, type LinhaServico, Meta, Servicos, servicosPreenchidos } from "@/components/Horarios";
import { Icone } from "@/components/Icone";
import { Anel, Botao, Campo, Erro } from "@/components/Pecas";
import { ESPECIALIDADES } from "@/lib/especialidades.ts";
import type { Horario } from "@/lib/motor.ts";
import { mascaraCnpj } from "@/lib/nomes.ts";

const NOMES = ["Clínica", "Horário", "Serviços", "Antes de conectar", "Conectar"];
const MUDA = ["Listas de transmissão viram só leitura", "Mensagens temporárias e de visualização única desligam", "Aparelhos conectados saem e precisam entrar de novo", "O WhatsApp para Windows para de funcionar: use o WhatsApp Web", "O WhatsApp precisa ser aberto no celular pelo menos a cada 13 dias"];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Props = { passo: number; sobre: { nome: string; cnpj: string; endereco: string; especialidade: string }; horario: Horario; janela: number; servicos: { nome: string; preco: number }[]; iaLigada: boolean };

export function Passos(p: Props) {
  const { push } = useRouter();
  const [passo, setPasso] = useState(p.passo);
  const [sobre, setSobre] = useState(p.sobre);
  const [horario, setHorario] = useState(p.horario);
  const [janela, setJanela] = useState(p.janela);
  const [servicos, setServicos] = useState<LinhaServico[]>(() => p.servicos.map((s, i) => ({ chave: String(i), nome: s.nome, preco: s.preco.toLocaleString("pt-BR") })));
  const [aceito, setAceito] = useState(p.passo > 3);
  const [erro, setErro] = useState<string | null>(null);
  const [conectando, setConectando] = useState(0);
  const [ocupado, comecar] = useTransition();

  const ir = (n: number) => (setPasso(n), setErro(null));
  const continuar = () =>
    comecar(async () => {
      if (passo === 3 && !aceito) return setErro("Marque que entendeu para continuar.");
      const dados = [sobre, { horario, janela }, servicosPreenchidos(servicos), null][passo];
      const falha = await salvarPasso(passo as 0 | 1 | 2 | 3, dados);
      if (falha) return setErro(falha);
      ir(passo + 1);
    });
  const conectar = async () => {
    setConectando(1);
    await Promise.all([conectarSimulado(), espera(1400)]);
    setConectando(2);
    await espera(1200);
    push("/inicio");
  };

  return (
    <div className="r row" style={{ minHeight: "100vh", alignItems: "stretch" }}>
      <aside className="col" style={{ width: 360, flex: "none", padding: "40px 48px", gap: 48, position: "sticky", top: 0, height: "100vh" }}>
        <span style={{ fontSize: 22, fontWeight: 500, letterSpacing: -0.6 }}>relit</span>
        <div className="col" style={{ gap: 4 }}>
          {NOMES.map((nome, i) => {
            const feito = i < passo;
            const atual = i === passo;
            return (
              <button key={nome} type="button" className="row" disabled={!feito || conectando > 0} aria-current={atual ? "step" : undefined} onClick={() => ir(i)} style={{ gap: 14, border: "none", background: "none", padding: "10px 0", textAlign: "left", fontSize: 16, color: atual || feito ? "#15171B" : "#6B6F77" }}>
                <span className="avatar" style={{ width: 32, height: 32, fontSize: 14, background: atual ? "#15171B" : feito ? "#E6F2EA" : "#FFFFFF", color: atual ? "#FFFFFF" : feito ? "#1E6B3E" : "#6B6F77" }}>{feito ? <Icone nome="check" tam={16} /> : i + 1}</span>
                {nome}
              </button>
            );
          })}
        </div>
        <span style={{ flex: 1 }} />
        <form action={sair}>
          <button className="btn3" style={{ color: "#55595F" }}>Sair</button>
        </form>
      </aside>
      <main className="col" style={{ flex: 1, padding: "40px 48px 40px 0" }}>
        <form className="panel col" style={{ flex: 1, padding: "48px 56px", gap: 32 }} onSubmit={(e) => (e.preventDefault(), passo < 4 && !ocupado && continuar())}>
          <span className="mut" style={{ fontSize: 14 }}>Passo {passo + 1} de 5</span>
          <div className="col" style={{ maxWidth: 640, gap: 28 }}>
            {passo === 0 && (
              <>
                <h1 className="h2">Sobre a clínica</h1>
                <div className="col" style={{ gap: 16 }}>
                  <Campo rotulo="Nome da clínica" autoFocus maxLength={80} value={sobre.nome} onChange={(e) => setSobre({ ...sobre, nome: e.target.value })} />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    <Campo rotulo="CNPJ" inputMode="numeric" placeholder="00.000.000/0000-00" value={sobre.cnpj} onChange={(e) => setSobre({ ...sobre, cnpj: mascaraCnpj(e.target.value) })} />
                    <Campo rotulo="Endereço" maxLength={200} placeholder="Rua, número, bairro e cidade" value={sobre.endereco} onChange={(e) => setSobre({ ...sobre, endereco: e.target.value })} />
                  </div>
                  <label className="field">
                    <span className="lbl">Especialidade</span>
                    <div className="in">
                      <select value={sobre.especialidade} onChange={(e) => setSobre({ ...sobre, especialidade: e.target.value })}>
                        {ESPECIALIDADES.map((e) => <option key={e}>{e}</option>)}
                      </select>
                      <Icone nome="abaixo" tam={18} cor="#6B6F77" />
                    </div>
                  </label>
                </div>
              </>
            )}
            {passo === 1 && (
              <>
                <div className="col" style={{ gap: 8 }}>
                  <h1 className="h2">Quando a clínica atende</h1>
                  <span className="sub" style={{ fontSize: 16 }}>Separamos o que chega com a clínica aberta e fechada.</span>
                </div>
                <Horarios valor={horario} mudar={setHorario} />
                <Meta valor={janela} mudar={setJanela} />
              </>
            )}
            {passo === 2 && (
              <>
                <div className="col" style={{ gap: 8 }}>
                  <h1 className="h2">Serviços e preços</h1>
                  <span className="sub" style={{ fontSize: 16 }}>Com o preço, mostramos quanto pode entrar quando a clínica retoma quem parou.</span>
                </div>
                <Servicos valor={servicos} mudar={(l) => (setServicos(l), setErro(null))} cabecalho />
                <span className="hint">Sugestões para oftalmologia. Ajuste aos seus preços.</span>
              </>
            )}
            {passo === 3 && (
              <>
                <h1 className="h2">O que muda no seu WhatsApp</h1>
                <div className="col">
                  {MUDA.map((m) => (
                    <div key={m} className="row" style={{ gap: 14, padding: "14px 0", borderTop: "1px solid #ECECE8", fontSize: 16 }}>
                      <Icone nome="info" cor="#6B6F77" />
                      <span>{m}</span>
                    </div>
                  ))}
                </div>
                <button type="button" role="checkbox" aria-checked={aceito} onClick={() => (setAceito(!aceito), setErro(null))} className="row" style={{ gap: 12, border: "none", background: "none", padding: 0, fontSize: 16, color: "#15171B", textAlign: "left" }}>
                  <span className={aceito ? "check on" : "check"}>
                    <Icone nome="check" tam={16} />
                  </span>
                  Entendi e quero conectar
                </button>
              </>
            )}
            {passo === 4 && !conectando && (
              <>
                <h1 className="h2">Conecte o WhatsApp da clínica</h1>
                <div className="row faixa teste" style={{ gap: 12 }}>
                  <Icone nome="info" />
                  <span>Ambiente de teste: clique no código para usar conversas de demonstração.</span>
                </div>
                <Codigo tam={220} ler={conectar} />
                <div className="col" style={{ gap: 14, paddingTop: 24, borderTop: "1px solid #ECECE8" }}>
                  <span className="h3">Ou use conversas reais</span>
                  {p.iaLigada ? <EnviarArquivo /> : <span className="sub" style={{ fontSize: 15 }}>A leitura de conversas reais ainda não foi ligada neste ambiente.</span>}
                </div>
              </>
            )}
            {conectando > 0 && (
              <>
                <h1 className="h2">Conectando o WhatsApp</h1>
                <div className="col" role="status">
                  {["Código lido", "Conferindo o número", "Pedindo o histórico ao celular"].map((t, i) => (
                    <div key={t} className="row" style={{ gap: 14, padding: "14px 0", fontSize: 16, color: i <= conectando ? "#15171B" : "#8B8E95" }}>
                      {i < conectando ? (
                        <span className="avatar" style={{ width: 28, height: 28, background: "#E6F2EA", color: "#1E6B3E" }}>
                          <Icone nome="check" tam={16} />
                        </span>
                      ) : i === conectando ? (
                        <span style={{ width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                          <Anel tam={22} cor="#15171B" />
                        </span>
                      ) : (
                        <span className="avatar" style={{ width: 28, height: 28, background: "#F2F2EF" }} />
                      )}
                      {t}
                    </div>
                  ))}
                </div>
                <span className="row mut" style={{ gap: 8, fontSize: 14 }}>
                  <Icone nome="celular" tam={16} />
                  Deixe o WhatsApp aberto no celular até terminar
                </span>
              </>
            )}
          </div>
          <span style={{ flex: 1 }} />
          {!conectando && (
            <div className="row" style={{ gap: 12, justifyContent: "flex-end" }}>
              {erro && <Erro>{erro}</Erro>}
              {passo > 0 && <button type="button" className="btn2" onClick={() => ir(passo - 1)}>Voltar</button>}
              {passo < 4 && <Botao ocupado={ocupado}>Continuar</Botao>}
            </div>
          )}
        </form>
      </main>
    </div>
  );
}
