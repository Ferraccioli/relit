"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { pedirSenha } from "@/acoes/conta";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Botao, Campo } from "@/components/Pecas";

export function FormEsqueci({ email: inicial }: { email: string }) {
  const [r, agir, ocupado] = useActionState(pedirSenha, null);
  const [email, setEmail] = useState(inicial);
  const [trocando, setTrocando] = useState<typeof r>(null);
  const enviado = r?.ok && r !== trocando;
  if (enviado)
    return (
      <form action={agir} className="col" style={{ gap: 24 }}>
        <Ilustra nome="senha" altura={130} />
        <div className="col" style={{ gap: 10 }}>
          <h1 className="h2">Confira seu e-mail</h1>
          <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>
            Enviamos o link para <span style={{ color: "#15171B" }}>{r.ok}</span>. Ele vale por 1 hora.
          </span>
        </div>
        <input type="hidden" name="email" value={r.ok} />
        <div className="col" style={{ gap: 4 }}>
          <Reenviar key={String(ocupado)} ocupado={ocupado} />
          <button type="button" className="btn3" onClick={() => setTrocando(r)} style={{ alignSelf: "center" }}>
            Usar outro e-mail
          </button>
        </div>
      </form>
    );
  return (
    <form action={agir} className="col" style={{ gap: 28 }}>
      <Link href="/entrar" className="row mut" style={{ gap: 6, fontSize: 14 }}>
        <Icone nome="voltar" tam={16} />
        Voltar
      </Link>
      <div className="col" style={{ gap: 10 }}>
        <h1 className="h2">Esqueceu a senha?</h1>
        <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>Mandamos um link para criar outra.</span>
      </div>
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} erro={r?.erro} />
      <Botao ocupado={ocupado} style={{ width: "100%" }}>
        Enviar link
      </Botao>
    </form>
  );
}

function Reenviar({ ocupado }: { ocupado: boolean }) {
  const [faltam, setFaltam] = useState(45);
  useEffect(() => {
    if (faltam <= 0) return;
    const t = setTimeout(() => setFaltam(faltam - 1), 1000);
    return () => clearTimeout(t);
  }, [faltam]);
  return (
    <Botao className="btn2" ocupado={ocupado} disabled={faltam > 0} style={{ width: "100%" }}>
      {faltam > 0 ? `Reenviar em 0:${String(faltam).padStart(2, "0")}` : "Reenviar"}
    </Botao>
  );
}
