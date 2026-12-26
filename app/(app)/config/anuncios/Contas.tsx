"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { mudarAnuncios } from "@/acoes/anuncios";
import { Icone } from "@/components/Icone";
import { Marca } from "@/components/Marca";
import { Anel, Botao, Janela } from "@/components/Pecas";
import { PLATAFORMAS, type Plataforma } from "@/lib/anuncios.ts";

type Conta = { plataforma: Plataforma; desde: string; caiu: boolean };
type Etapa = "comeco" | "autorizar" | "conta";

const TEXTO: Record<Plataforma, { traz: string; login: string; botao: "facebook" | "google"; campanhas: string }> = {
  meta: { traz: "Campanhas do Instagram e do Facebook", login: "Facebook", botao: "facebook", campanhas: "3 campanhas ativas" },
  google: { traz: "Campanhas da pesquisa do Google", login: "Google", botao: "google", campanhas: "2 campanhas ativas" },
};

export function Contas({ clinica, contas, disponivel, abrir }: { clinica: string; contas: Conta[]; disponivel: boolean; abrir: Plataforma | null }) {
  const [ligar, setLigar] = useState(abrir);
  const [tirar, setTirar] = useState<Plataforma | null>(null);
  const [importando, setImportando] = useState<Plataforma | null>(null);
  const [refeita, setRefeita] = useState<Plataforma | null>(null);
  const [ocupado, comecar] = useTransition();

  useEffect(() => {
    if (!importando) return;
    const t = setTimeout(() => setImportando(null), 5000);
    return () => clearTimeout(t);
  }, [importando]);

  const conectar = (p: Plataforma) =>
    comecar(async () => {
      await mudarAnuncios(p, true);
      setImportando(p);
      setRefeita(p);
      setLigar(null);
    });

  return (
    <div className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }}>
      <div className="col" style={{ gap: 8 }}>
        <h2 className="h2">Anúncios</h2>
        <span className="sub" style={{ fontSize: 15, lineHeight: 1.5 }}>Veja quanto custa cada conversa e cada agendamento que vem das suas campanhas.</span>
      </div>
      <div className="col" style={{ gap: 12 }}>
        {(Object.keys(PLATAFORMAS) as Plataforma[]).map((p) => {
          const conta = contas.find((c) => c.plataforma === p);
          const caiu = !!conta?.caiu && refeita !== p;
          const lendo = importando === p;
          return (
            <div key={p} className="col" style={{ gap: 20, padding: 24, borderRadius: 20, background: "#F7F7F5" }}>
              <div className="row" style={{ gap: 20 }}>
                <div className="avatar" style={{ width: 52, height: 52, background: "#FFFFFF" }}><Marca de={p} tam={26} /></div>
                <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 18, fontWeight: 500 }}>{PLATAFORMAS[p]}</span>
                  <span className="mut" style={{ fontSize: 14 }}>{conta ? `${clinica} · desde ${conta.desde}` : TEXTO[p].traz}</span>
                </div>
                {conta ? (
                  <div className="row" style={{ gap: 16 }}>
                    {!lendo && <button type="button" className="btn3 danger" onClick={() => setTirar(p)} style={{ height: 32, fontSize: 14, textDecorationColor: "#E9B4AE" }}>Desconectar</button>}
                    {lendo ? <span className="chip neu">Importando</span> : caiu ? <span className="chip warn"><Icone nome="alerta" tam={14} />Sem acesso</span> : <span className="chip ok"><Icone nome="ok" tam={14} />Conectado</span>}
                  </div>
                ) : disponivel ? (
                  <button type="button" className="btn" onClick={() => setLigar(p)} style={{ height: 44, fontSize: 14 }}>Conectar</button>
                ) : (
                  <span className="tag">Em breve</span>
                )}
              </div>
              {conta && lendo && (
                <div className="col" style={{ gap: 10 }} role="status">
                  <div className="bar lendo" style={{ background: "#E8E7E2" }}><div /></div>
                  <span className="mut" style={{ fontSize: 14 }}>Lendo as campanhas dos últimos 90 dias. Pode sair desta tela.</span>
                </div>
              )}
              {conta && caiu && !lendo && (
                <div className="faixa teste">
                  <span>O {TEXTO[p].login} retirou o acesso do Relit. Os custos novos param até você reconectar.</span>
                  <button type="button" className="btn" onClick={() => setLigar(p)} style={{ height: 40, fontSize: 14 }}>Reconectar</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {contas.length > 0 && <Link href="/relatorios?origem=anuncio" className="btn2" style={{ alignSelf: "flex-start" }}><Icone nome="relatorios" tam={18} />Ver nos relatórios</Link>}
      {ligar && <Conectar p={ligar} clinica={clinica} ocupado={ocupado} pronto={() => conectar(ligar)} fechar={() => setLigar(null)} />}
      {tirar && (
        <Janela titulo={`Desconectar o ${PLATAFORMAS[tirar]}?`} sub="Os custos das campanhas saem dos relatórios. As conversas continuam aqui." largura={480} fechar={() => setTirar(null)}>
          <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn3 danger" disabled={ocupado} onClick={() => comecar(async () => (await mudarAnuncios(tirar, false), setTirar(null)))} style={{ textDecorationColor: "#E9B4AE", marginRight: "auto" }}>Desconectar</button>
            <button type="button" className="btn" onClick={() => setTirar(null)}>Voltar</button>
          </div>
        </Janela>
      )}
    </div>
  );
}

/** Autorizar na plataforma e escolher a conta de anúncios. Na demonstração a autorização acontece sozinha. */
function Conectar({ p, clinica, ocupado, pronto, fechar }: { p: Plataforma; clinica: string; ocupado: boolean; pronto: () => void; fechar: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>("comeco");
  const [conta, setConta] = useState(0);
  const { login, botao, campanhas } = TEXTO[p];

  useEffect(() => {
    if (etapa !== "autorizar") return;
    const t = setTimeout(() => setEtapa("conta"), 2500);
    return () => clearTimeout(t);
  }, [etapa]);

  if (etapa === "comeco")
    return (
      <Janela titulo={`Conectar o ${PLATAFORMAS[p]}`} largura={480} fechar={fechar}>
        <div className="col" style={{ gap: 14 }}>
          {["Lê as campanhas e quanto cada uma gastou", "Não cria nem altera anúncio", "Você desconecta quando quiser"].map((x) => (
            <span key={x} className="row" style={{ gap: 12, fontSize: 15 }}><Icone nome="check" tam={18} />{x}</span>
          ))}
        </div>
        <div className="faixa teste">Demonstração: campanhas e valores fictícios.</div>
        <button type="button" className={botao} onClick={() => setEtapa("autorizar")}>
          <Icone nome={botao} />
          <span>Continuar com o {login}</span>
        </button>
      </Janela>
    );
  if (etapa === "autorizar")
    return (
      <Janela key="autorizar" titulo={`Autorize no ${login}`} sub="Permita o acesso do Relit na janela que abriu." largura={480} fechar={fechar}>
        <div className="row" style={{ gap: 14, padding: 20, borderRadius: 18, background: "#F7F7F5" }} role="status">
          <Marca de={p} tam={28} />
          <span style={{ fontSize: 15, flex: 1 }}>Esperando a autorização</span>
          <Anel cor="#15171B" />
        </div>
        <button type="button" className="btn2" onClick={() => setEtapa("comeco")}>Cancelar</button>
      </Janela>
    );
  return (
    <Janela key="conta" titulo="Qual conta de anúncios?" sub="Escolha a que anuncia para esta clínica." largura={480} fechar={fechar}>
      <div className="col" style={{ gap: 10 }} role="radiogroup" aria-label="Conta de anúncios">
        {[[clinica, campanhas], [`${clinica}, conta antiga`, "Nenhuma campanha ativa"]].map(([nome, texto], i) => (
          <button key={nome} type="button" role="radio" aria-checked={conta === i} className={conta === i ? "opt on" : "opt"} onClick={() => setConta(i)}>
            <span className={conta === i ? "radio on" : "radio"} />
            <span className="col" style={{ gap: 2, textAlign: "left" }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>{nome}</span>
              <span className="mut" style={{ fontSize: 13 }}>{texto}</span>
            </span>
          </button>
        ))}
      </div>
      <Botao type="button" ocupado={ocupado} onClick={pronto}>Conectar esta conta</Botao>
    </Janela>
  );
}
