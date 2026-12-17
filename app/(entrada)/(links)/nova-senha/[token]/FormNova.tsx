"use client";
import Link from "next/link";
import { useActionState } from "react";
import { salvarSenha } from "@/acoes/conta";
import { Ilustra } from "@/components/Ilustra";
import { Botao, Erro, SenhaNova, useSenhaNova } from "@/components/Pecas";
import { Vencido } from "../../../Vencido";

export function FormNova({ token, email, vale }: { token: string; email: string; vale: boolean }) {
  const [r, agir, ocupado] = useActionState(salvarSenha.bind(null, token), null);
  const s = useSenhaNova();
  if (r?.ok)
    return (
      <div className="col" style={{ gap: 24 }}>
        <Ilustra nome="senha-nova" altura={130} />
        <div className="col" style={{ gap: 10 }}>
          <h1 className="h2">Senha alterada</h1>
          <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>Saímos da sua conta nos outros aparelhos por segurança.</span>
        </div>
        <Link href="/entrar" className="btn" style={{ width: "100%" }}>
          Entrar
        </Link>
      </div>
    );
  if (!vale) return <Vencido />;
  return (
    <form action={agir} onSubmit={(e) => !s.pronta && (e.preventDefault(), s.tentar())} className="col" style={{ gap: 28 }}>
      <div className="col" style={{ gap: 10 }}>
        <h1 className="h2">Crie uma senha nova</h1>
        <span className="sub" style={{ fontSize: 16 }}>Para {email}</span>
      </div>
      <SenhaNova s={s} rotulo="Senha nova" />
      {r?.erro && <Erro>{r.erro}</Erro>}
      <Botao ocupado={ocupado} style={{ width: "100%" }}>
        Salvar senha
      </Botao>
    </form>
  );
}
