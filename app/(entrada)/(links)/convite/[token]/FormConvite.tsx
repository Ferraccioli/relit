"use client";
import { useActionState, useState } from "react";
import { aceitarConvite } from "@/acoes/conta";
import { Icone } from "@/components/Icone";
import { Botao, Campo, CampoSenha, Erro, SenhaNova, useSenhaNova } from "@/components/Pecas";
import type { Papel } from "@/lib/tipos.ts";

/** `nome` vem preenchido quando a pessoa já tem conta: aí ela só confirma a senha que já usa. */
export function FormConvite({ token, email, papel, nome: jaTem }: { token: string; email: string; papel: Papel | null; nome: string | null }) {
  const [r, agir, ocupado] = useActionState(aceitarConvite.bind(null, token), null);
  const [nome, setNome] = useState(jaTem ?? "");
  const s = useSenhaNova();
  return (
    <form action={agir} onSubmit={(e) => !jaTem && !s.pronta && (e.preventDefault(), s.tentar())} className="col" style={{ gap: 28 }}>
      <div className="col" style={{ gap: 16 }}>
        {!jaTem && <Campo rotulo="Seu nome" name="nome" autoComplete="name" required value={nome} onChange={(e) => setNome(e.target.value)} />}
        <Campo rotulo="E-mail" value={email} readOnly icone="cadeado" />
        {jaTem ? (
          <div className="field">
            <span className="lbl">Sua senha</span>
            <CampoSenha nome="senha" rotulo="Sua senha" auto="current-password" erro={!!r?.erro} />
          </div>
        ) : (
          <SenhaNova s={s} rotulo="Crie uma senha" />
        )}
        {r?.erro && <Erro>{r.erro}</Erro>}
      </div>
      <div className="row" style={{ gap: 10, padding: "14px 16px", borderRadius: 16, background: "#F2F2EF", fontSize: 14, lineHeight: 1.45 }}>
        <Icone nome={papel ? "lista" : "relatorios"} tam={18} />
        <span>{!papel ? "Você vê só os números, sem conversas, nomes ou telefones." : papel === "recepcao" ? "Você pede a análise e recebe a lista de quem retomar." : "Você vai ver os resultados e cuidar da conta da clínica."}</span>
      </div>
      <Botao ocupado={ocupado} style={{ width: "100%" }}>
        {papel ? "Entrar na equipe" : "Ver os números"}
      </Botao>
    </form>
  );
}
