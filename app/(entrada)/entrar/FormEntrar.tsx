"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { entrar } from "@/acoes/conta";
import { Botao, CampoSenha, Erro } from "@/components/Pecas";
import { ComGoogle, sublinhado } from "../Metades";

export function FormEntrar({ google }: { google: boolean }) {
  const [r, agir, ocupado] = useActionState(entrar, null);
  const [email, setEmail] = useState("");
  const [visto, setVisto] = useState<typeof r>(null);
  const erro = r !== visto ? r?.erro : undefined;
  return (
    <form action={agir} className="col" style={{ gap: 32 }}>
      <h1 className="h1">Entrar</h1>
      {google && <ComGoogle rotulo="Fazer login com o Google" parado={ocupado} />}
      <div className="col" style={{ gap: 16 }}>
        <label className="field">
          <span className="lbl">E-mail</span>
          <div className={erro ? "in err" : "in"}>
            <input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => (setEmail(e.target.value), setVisto(r))} />
          </div>
        </label>
        <div className="field">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="lbl">Senha</span>
            <Link href="/esqueci-senha" style={{ fontSize: 14, textDecoration: "underline", textUnderlineOffset: 3 }}>
              Esqueci a senha
            </Link>
          </div>
          <CampoSenha nome="senha" rotulo="Senha" erro={!!erro} auto="current-password" aoMudar={() => setVisto(r)} />
          {erro && <Erro>{erro}</Erro>}
        </div>
      </div>
      <Botao ocupado={ocupado} style={{ width: "100%" }}>
        {ocupado ? "Entrando" : "Entrar"}
      </Botao>
      <span className="sub" style={{ fontSize: 15, textAlign: "center" }}>
        Primeira vez?{" "}
        <Link href="/criar-conta" style={sublinhado}>
          Criar conta
        </Link>
      </span>
    </form>
  );
}
