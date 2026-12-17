"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { chamarAgencia, convidar, ligarAgencia, mudarPapel, reenviarAgencia, reenviarConvite, tirarDaEquipe } from "@/acoes/clinica";
import { Avatar } from "@/components/Avatar";
import { Enviar } from "@/components/Enviar";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Botao, Campo, Janela } from "@/components/Pecas";
import { Confirmado } from "@/components/Salvar";
import { iniciais } from "@/lib/nomes.ts";
import type { Papel } from "@/lib/tipos.ts";

export type Pessoa = { nome: string; email: string; foto: string | null; papel: Papel; convite: boolean; vencido: boolean };
const VE = "só os números da clínica, sem conversas, nomes ou telefones.";

export function Equipe({ eu, pessoas, agencia }: { eu: string; pessoas: Pessoa[]; agencia: { nome: string; ativa: boolean; entrou: boolean } | null }) {
  const [janela, setJanela] = useState<"convidar" | "agencia" | null>(null);
  const [tirar, setTirar] = useState<{ nome: string; email: string } | null>(null);
  const [enviado, setEnviado] = useState(0);
  const [ocupado, comecar] = useTransition();
  const so = pessoas.length === 1;
  return (
    <div className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }}>
      <h2 className="h2">Equipe</h2>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="mut" style={{ fontSize: 15 }}>{so ? "1 pessoa" : `${pessoas.length} pessoas`}</span>
        <div className="row" style={{ gap: 16 }}>
          {enviado > 0 && <Confirmado key={enviado}>Convite enviado</Confirmado>}
          {!so && (
            <button type="button" className="btn" onClick={() => setJanela("convidar")} style={{ height: 44, fontSize: 14 }}>
              <Icone nome="mais" tam={16} />
              Convidar pessoa
            </button>
          )}
        </div>
      </div>
      <table className="tbl">
        <thead>
          <tr><th>Pessoa</th><th>Acesso</th><th>Situação</th><th /></tr>
        </thead>
        <tbody>
          {pessoas.map((p) => {
            const nome = p.nome || p.email.split("@")[0];
            return (
              <tr key={p.email}>
                <td>
                  <div className="row" style={{ gap: 12 }}>
                    <Avatar nome={nome} foto={p.foto} de={p.papel} tam={36} />
                    <div className="col" style={{ gap: 2 }}>
                      <span style={{ fontWeight: 500 }}>{nome}</span>
                      <span className="mut" style={{ fontSize: 13 }}>{p.email}</span>
                    </div>
                  </div>
                </td>
                <td>
                  {p.email === eu ? (
                    "Gestão"
                  ) : (
                    <select className="sel" aria-label={`Acesso de ${nome}`} value={p.papel} disabled={ocupado} onChange={(e) => comecar(() => mudarPapel(p.email, e.target.value))}>
                      <option value="recepcao">Recepção</option>
                      <option value="gestao">Gestão</option>
                    </select>
                  )}
                </td>
                <td>
                  <div className="row">
                    {p.email === eu && <span className="mut" style={{ fontSize: 14 }}>Você</span>}
                    {p.email !== eu && !p.convite && <span className="chip ok">Ativo</span>}
                    {p.convite && (
                      <>
                        <span className="chip warn">{p.vencido ? "Convite vencido" : "Convite enviado"}</span>
                        <Enviar acao={reenviarConvite.bind(null, p.email)} feito="Reenviado" className="btn3" estilo={{ height: 28, fontSize: 14, marginLeft: 12 }}>Reenviar</Enviar>
                      </>
                    )}
                  </div>
                </td>
                <td style={{ textAlign: "right", paddingRight: 0 }}>
                  {p.email !== eu && (
                    <button type="button" className="rmv" onClick={() => setTirar({ nome, email: p.email })} aria-label={`Tirar ${nome} da equipe`}>
                      <Icone nome="lixeira" tam={18} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {so && (
        <div className="row" style={{ gap: 28, padding: 28, borderRadius: 20, background: "#F7F7F5" }}>
          <Ilustra nome="equipe" altura={88} centro />
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span style={{ fontSize: 18, fontWeight: 500 }}>Chame quem atende o WhatsApp</span>
            <span className="mut" style={{ fontSize: 15 }}>A recepção pede a análise e recebe a lista de quem retomar.</span>
          </div>
          <button type="button" className="btn" onClick={() => setJanela("convidar")}>Convidar recepção</button>
        </div>
      )}
      <div className="row" style={{ gap: 20, padding: "22px 24px", borderRadius: 20, background: "#F7F7F5" }}>
        <div className="avatar" style={{ width: 44, height: 44, background: "#FFFFFF", fontSize: 14 }}>{agencia ? iniciais(agencia.nome) : <Icone nome="predio" />}</div>
        <div className="col" style={{ gap: 3, flex: 1 }}>
          <span style={{ fontSize: 16, fontWeight: 500 }}>{agencia?.nome ?? "Agência"}</span>
          <span className="mut" style={{ fontSize: 14 }}>{agencia ? `Vê ${VE}` : `Pode ver ${VE}`}</span>
        </div>
        {agencia?.ativa && !agencia.entrou && (
          <>
            <span className="chip warn">Convite enviado</span>
            <Enviar acao={reenviarAgencia} feito="Reenviado" className="btn3" estilo={{ height: 28, fontSize: 14 }}>Reenviar</Enviar>
          </>
        )}
        {agencia ? (
          <button type="button" role="switch" aria-checked={agencia.ativa} aria-label="Acesso da agência" className={agencia.ativa ? "tog on" : "tog"} disabled={ocupado} onClick={() => comecar(() => ligarAgencia(!agencia.ativa))} />
        ) : (
          <button type="button" className="btn2" onClick={() => setJanela("agencia")} style={{ height: 40, fontSize: 14 }}>Dar acesso</button>
        )}
      </div>
      {janela === "convidar" && <Convidar fechar={(ok) => (setJanela(null), ok && setEnviado(Date.now()))} />}
      {janela === "agencia" && <Agencia fechar={() => setJanela(null)} />}
      {tirar && (
        <Janela titulo={`Tirar ${tirar.nome} da equipe?`} sub="A pessoa perde o acesso na hora. Dá para convidar de novo depois." largura={480} fechar={() => setTirar(null)}>
          <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn3 danger" disabled={ocupado} onClick={() => comecar(async () => (await tirarDaEquipe(tirar.email), setTirar(null)))} style={{ textDecorationColor: "#E9B4AE", marginRight: "auto" }}>Tirar da equipe</button>
            <button type="button" className="btn" onClick={() => setTirar(null)}>Voltar</button>
          </div>
        </Janela>
      )}
    </div>
  );
}

const PAPEIS = [
  ["recepcao", "Recepção", "Pede a análise e retoma quem está na lista."],
  ["gestao", "Gestão", "Vê tudo, cuida da equipe e do plano."],
] as const;

function Convidar({ fechar }: { fechar: (enviado: boolean) => void }) {
  const [papel, setPapel] = useState<Papel>("recepcao");
  const [email, setEmail] = useState("");
  const [r, agir, ocupado] = useActionState(convidar, null);
  useEffect(() => {
    if (r?.ok) fechar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  return (
    <Janela titulo="Convidar pessoa" fechar={() => fechar(false)}>
      <form action={agir} className="col" style={{ gap: 24 }} noValidate>
        <Campo rotulo="E-mail" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} erro={r?.erro} placeholder="voce@clinica.com.br" />
        <div className="col" style={{ gap: 10 }} role="radiogroup" aria-label="Acesso">
          <span className="lbl">Acesso</span>
          {PAPEIS.map(([v, nome, texto]) => (
            <button key={v} type="button" role="radio" aria-checked={papel === v} className={papel === v ? "opt on" : "opt"} onClick={() => setPapel(v)}>
              <span className={papel === v ? "radio on" : "radio"} />
              <span className="col" style={{ gap: 3 }}>
                <span style={{ fontSize: 16, fontWeight: 500 }}>{nome}</span>
                <span className="mut" style={{ fontSize: 14 }}>{texto}</span>
              </span>
            </button>
          ))}
          <input type="hidden" name="papel" value={papel} />
        </div>
        <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn2" onClick={() => fechar(false)}>Cancelar</button>
          <Botao ocupado={ocupado}>Enviar convite</Botao>
        </div>
      </form>
    </Janela>
  );
}

function Agencia({ fechar }: { fechar: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [r, agir, ocupado] = useActionState(chamarAgencia, null);
  useEffect(() => {
    if (r?.ok) fechar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  return (
    <Janela titulo="Dar acesso à agência" sub={`Ela vê ${VE}`} fechar={fechar}>
      <form action={agir} className="col" style={{ gap: 24 }} noValidate>
        <div className="col" style={{ gap: 16 }}>
          <Campo rotulo="Nome da agência" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} erro={r?.campo === "nome" ? r.erro : undefined} />
          <Campo rotulo="E-mail" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} erro={r?.campo === "email" ? r.erro : undefined} />
        </div>
        <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn2" onClick={fechar}>Cancelar</button>
          <Botao ocupado={ocupado}>Dar acesso</Botao>
        </div>
      </form>
    </Janela>
  );
}
