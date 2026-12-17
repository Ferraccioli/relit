"use client";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { desligarGoogle, sairDosOutros, salvarConta, trocarEmail, trocarFoto, trocarSenha } from "@/acoes/conta";
import { Avatar } from "@/components/Avatar";
import { Icone } from "@/components/Icone";
import { Botao, Campo, CampoSenha, Erro, imagemPequena, Janela, SenhaNova, useSenhaNova } from "@/components/Pecas";
import { Salvar } from "@/components/Salvar";
import { mascaraTelefone } from "@/lib/nomes.ts";
import type { Papel } from "@/lib/tipos.ts";

type Props = { papel: Papel; nome: string; celular: string; email: string; foto: string | null; senha: string | null; google: "ligada" | "desligada" | null; aparelhos: string[] };
const miudo = { height: 40, fontSize: 14 } as const;

function Linha({ nome, texto, children }: { nome: React.ReactNode; texto: string; children?: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 20, padding: "16px 0", borderTop: "1px solid #ECECE8" }}>
      <div className="col" style={{ gap: 3, flex: 1 }}>
        <span className="row" style={{ gap: 8, fontSize: 16 }}>{nome}</span>
        <span className="mut" style={{ fontSize: 14 }}>{texto}</span>
      </div>
      {children}
    </div>
  );
}

export function FormConta(p: Props) {
  const [r, agir, ocupado] = useActionState(salvarConta, null);
  const [celular, setCelular] = useState(mascaraTelefone(p.celular));
  const [janela, setJanela] = useState<"senha" | "email" | null>(null);
  const [novo, setNovo] = useState<string | null>(null);
  const [trocada, setTrocada] = useState(false);
  const [erroFoto, setErroFoto] = useState(false);
  const [mudando, comecar] = useTransition();
  const trocar = (f?: File) =>
    f &&
    comecar(async () => {
      try {
        await trocarFoto(await imagemPequena(f));
        setErroFoto(false);
      } catch {
        setErroFoto(true);
      }
    });
  return (
    <div className="panel col" style={{ flex: 1, minWidth: 0, maxWidth: p.papel === "recepcao" ? 820 : undefined, gap: 28, padding: 32 }}>
      {p.papel === "gestao" && <h2 className="h2">Minha conta</h2>}
      <form action={agir} className="col" style={{ gap: 28 }}>
        <div className="row" style={{ gap: 18 }}>
          <Avatar nome={p.nome} foto={p.foto} de={p.papel} tam={72} />
          <label className="btn2" style={{ ...miudo, cursor: "pointer" }}>
            <Icone nome="enviar" tam={16} />
            Trocar foto
            <input type="file" accept="image/*" onChange={(e) => trocar(e.target.files?.[0])} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
          </label>
          {erroFoto && <Erro>Não deu para abrir esta imagem.</Erro>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 20px" }}>
          <Campo rotulo="Nome" name="nome" defaultValue={p.nome} maxLength={80} erro={r?.campo === "nome" ? r.erro : undefined} />
          <Campo rotulo="Celular" name="celular" value={celular} onChange={(e) => setCelular(mascaraTelefone(e.target.value))} inputMode="tel" placeholder="(00) 00000-0000" />
        </div>
        <div className="col" style={{ paddingTop: 8 }}>
          <Linha nome="E-mail" texto={novo ? `Falta confirmar o link enviado para ${novo}` : p.email}>
            <button type="button" className="btn2" onClick={() => setJanela("email")} style={miudo}>Trocar</button>
          </Linha>
          <Linha nome="Senha" texto={trocada ? "Trocada agora" : (p.senha ?? "Você entra pela conta do Google")}>
            <button type="button" className="btn2" onClick={() => setJanela("senha")} style={miudo}>{p.senha ? "Trocar senha" : "Criar senha"}</button>
          </Linha>
          {p.google && (
            <Linha nome={<><Icone nome="google" />Conta do Google</>} texto={p.google === "ligada" ? "Ligada para entrar mais rápido" : "Desligada. Entre com e-mail e senha"}>
              {p.google === "desligada" && <a className="btn2" href="/api/google" style={miudo}>Ligar</a>}
              {p.google === "ligada" && p.senha && <button type="button" className="btn2" disabled={mudando} onClick={() => comecar(desligarGoogle)} style={miudo}>Desligar</button>}
            </Linha>
          )}
          <Linha nome="Aparelhos com acesso" texto={p.aparelhos.length ? `Este e mais ${p.aparelhos.length}: ${p.aparelhos.slice(0, 2).join("; ")}` : "Só este"}>
            {p.aparelhos.length > 0 && <button type="button" className="btn2" disabled={mudando} onClick={() => comecar(sairDosOutros)} style={miudo}>Sair dos outros</button>}
          </Linha>
        </div>
        <Salvar ok={r?.ok} erro={r?.campo ? null : r?.erro} ocupado={ocupado} />
      </form>
      {janela === "email" && <TrocarEmail fechar={(email) => (setJanela(null), email && setNovo(email))} />}
      {janela === "senha" && <TrocarSenha tem={!!p.senha} fechar={(ok) => (setJanela(null), ok && setTrocada(true))} />}
    </div>
  );
}

function TrocarEmail({ fechar }: { fechar: (email?: string) => void }) {
  const [email, setEmail] = useState("");
  const [r, agir, ocupado] = useActionState(trocarEmail, null);
  useEffect(() => {
    if (r?.ok) fechar(r.ok);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  return (
    <Janela titulo="Trocar e-mail" largura={480} fechar={() => fechar()}>
      <form action={agir} className="col" style={{ gap: 24 }} noValidate>
        <Campo rotulo="E-mail novo" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@clinica.com.br" erro={r?.erro} />
        <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn2" onClick={() => fechar()}>Cancelar</button>
          <Botao ocupado={ocupado}>Enviar link</Botao>
        </div>
      </form>
    </Janela>
  );
}

function TrocarSenha({ tem, fechar }: { tem: boolean; fechar: (ok: boolean) => void }) {
  const s = useSenhaNova();
  const [r, agir, ocupado] = useActionState(trocarSenha, null);
  useEffect(() => {
    if (r?.ok) fechar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  return (
    <Janela titulo={tem ? "Trocar senha" : "Criar senha"} largura={640} fechar={() => fechar(false)}>
      <form action={agir} className="col" style={{ gap: 24 }} onSubmit={(e) => !s.pronta && (e.preventDefault(), s.tentar())}>
        {tem && (
          <div className="col" style={{ gap: 8 }}>
            <span className="lbl">Senha atual</span>
            <CampoSenha nome="atual" rotulo="Senha atual" auto="current-password" erro={r?.campo === "atual"} />
            {r?.campo === "atual" && <Erro>{r.erro}</Erro>}
          </div>
        )}
        <SenhaNova s={s} rotulo="Senha nova" repetir="Repetir a senha nova" />
        {r?.erro && r.campo !== "atual" && <Erro>{r.erro}</Erro>}
        <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
          {tem && <Link href="/esqueci-senha" className="btn3" style={{ marginRight: "auto" }}>Esqueci a senha</Link>}
          <button type="button" className="btn2" onClick={() => fechar(false)}>Cancelar</button>
          <Botao ocupado={ocupado}>Salvar senha</Botao>
        </div>
      </form>
    </Janela>
  );
}
