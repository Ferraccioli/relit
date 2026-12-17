"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { criarConta } from "@/acoes/conta";
import { Botao, Campo, Erro, SenhaNova, useSenhaNova } from "@/components/Pecas";
import { ComGoogle, sublinhado } from "../Metades";

export function FormCriar({ google, semAcesso }: { google: boolean; semAcesso: boolean }) {
  const [r, agir, ocupado] = useActionState(criarConta, semAcesso ? { campo: "email", erro: "Este e-mail ainda não tem acesso ao teste." } : null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const s = useSenhaNova();
  const erroDe = (campo: string) => (r?.campo === campo ? r.erro : null);
  return (
    <form action={agir} onSubmit={(e) => !s.pronta && (e.preventDefault(), s.tentar())} className="col" style={{ gap: 28 }}>
      <div className="col" style={{ gap: 8 }}>
        <h1 className="h1">Criar conta</h1>
        <span className="sub" style={{ fontSize: 16 }}>O primeiro diagnóstico é grátis.</span>
      </div>
      {google && <ComGoogle rotulo="Continuar com o Google" parado={ocupado} />}
      <div className="col" style={{ gap: 16 }}>
        <Campo rotulo="Seu nome" name="nome" autoComplete="name" required value={nome} onChange={(e) => setNome(e.target.value)} erro={erroDe("nome")} />
        <Campo rotulo="E-mail de trabalho" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} erro={erroDe("email")} />
        <SenhaNova s={s} rotulo="Senha" />
        {erroDe("senha") && <Erro>{erroDe("senha")}</Erro>}
      </div>
      <div className="col" style={{ gap: 14 }}>
        <Botao ocupado={ocupado} style={{ width: "100%" }}>
          Criar conta
        </Botao>
        <span className="hint" style={{ textAlign: "center", lineHeight: 1.5 }}>
          Ambiente de teste, aberto só para e-mails autorizados.
        </span>
      </div>
      <span className="sub" style={{ fontSize: 15, textAlign: "center" }}>
        Já tem conta?{" "}
        <Link href="/entrar" style={sublinhado}>
          Entrar
        </Link>
      </span>
    </form>
  );
}
