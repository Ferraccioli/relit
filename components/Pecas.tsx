"use client";
import { useEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";
import { REQUISITOS, senhaForte } from "@/lib/requisitos.ts";
import { Icone, type NomeIcone } from "./Icone";

export function Erro({ children }: { children: ReactNode }) {
  return (
    <span className="erro" role="alert">
      <Icone nome="alerta" tam={16} />
      {children}
    </span>
  );
}

export function Anel({ tam = 18, cor = "#FFFFFF" }: { tam?: number; cor?: string }) {
  return <span className="ring" aria-hidden="true" style={{ "--s": `${tam}px`, color: cor } as CSSProperties} />;
}

export function Botao({ ocupado, children, className = "btn", ...resto }: { ocupado?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={className} aria-busy={ocupado || undefined} {...resto} onClick={ocupado ? (e) => e.preventDefault() : resto.onClick}>
      {ocupado && <Anel cor={className === "btn" ? "#FFFFFF" : "#15171B"} />}
      {children}
    </button>
  );
}

export function Campo({ rotulo, erro, icone, antes, estilo, ...resto }: { rotulo: string; erro?: string | null; icone?: NomeIcone; antes?: string; estilo?: CSSProperties } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field" style={estilo}>
      <span className="lbl">{rotulo}</span>
      <div className={`in${erro ? " err" : ""}${resto.readOnly ? " travado" : ""}`}>
        {antes && <span className="mut">{antes}</span>}
        <input {...resto} aria-invalid={erro ? true : undefined} />
        {icone && <Icone nome={icone} tam={16} />}
      </div>
      {erro && <Erro>{erro}</Erro>}
    </label>
  );
}

export function CampoSenha({ nome, rotulo, erro, auto, aoMudar }: { nome: string; rotulo: string; erro?: boolean; auto: string; aoMudar?: () => void }) {
  const [ver, setVer] = useState(false);
  return (
    <div className={erro ? "pw err" : "pw"}>
      <input name={nome} type={ver ? "text" : "password"} aria-label={rotulo} autoComplete={auto} onChange={aoMudar} required />
      <button type="button" className="eye" aria-label={ver ? "Esconder a senha" : "Mostrar a senha"} onClick={() => setVer(!ver)}>
        <Icone nome={ver ? "olhoFechado" : "olho"} />
      </button>
    </div>
  );
}

/** Estado dos dois campos de senha nova: o que falta, se as duas batem e a mensagem que aparece embaixo. */
export function useSenhaNova() {
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [tentou, setTentou] = useState(false);
  const forte = senhaForte(senha);
  const igual = repetida === senha && repetida.length > 0;
  const diferente = repetida.length > 0 && !senha.startsWith(repetida);
  const mensagem = diferente ? "As senhas estão diferentes." : tentou && !forte ? "Falta completar os requisitos da senha." : tentou && !igual ? "Repita a senha para continuar." : "";
  return { senha, repetida, pronta: forte && igual, mensagem, erroNaSegunda: diferente || (tentou && forte && !igual), tentar: () => setTentou(true), mudar: (v: string) => (setSenha(v), setTentou(false)), repetir: (v: string) => (setRepetida(v), setTentou(false)) };
}

export function SenhaNova({ s, rotulo, repetir = "Repetir a senha" }: { s: ReturnType<typeof useSenhaNova>; rotulo: string; repetir?: string }) {
  const [ver, setVer] = useState(false);
  const tipo = ver ? "text" : "password";
  return (
    <div className="col" style={{ gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label className="field">
          <span className="lbl">{rotulo}</span>
          <div className="pw">
            <input name="senha" type={tipo} value={s.senha} onChange={(e) => s.mudar(e.target.value)} autoComplete="new-password" />
            <button type="button" className="eye" aria-label={ver ? "Esconder a senha" : "Mostrar a senha"} onClick={() => setVer(!ver)}>
              <Icone nome={ver ? "olhoFechado" : "olho"} />
            </button>
          </div>
        </label>
        <label className="field">
          <span className="lbl">{repetir}</span>
          <div className={s.erroNaSegunda ? "pw err" : "pw"}>
            <input type={tipo} value={s.repetida} onChange={(e) => s.repetir(e.target.value)} placeholder="Digite de novo" autoComplete="new-password" />
          </div>
        </label>
      </div>
      <div className="reqs">
        {REQUISITOS.map(([nome, cumpre]) => (
          <span key={nome} className={cumpre(s.senha) ? "req on" : "req"}>
            <span className="dot">
              <Icone nome="check" tam={11} />
            </span>
            {nome}
          </span>
        ))}
      </div>
      {s.mensagem && <Erro>{s.mensagem}</Erro>}
    </div>
  );
}

/** Janela sobre a tela. Esc e clique fora fecham, e o foco volta para quem abriu. */
export function Janela({ titulo, sub, largura = 520, gap = 24, fechar, children }: { titulo?: string; sub?: string; largura?: number; gap?: number; fechar: () => void; children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const sair = useRef(fechar);
  useEffect(() => {
    sair.current = fechar;
  });
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    (caixa.current?.querySelector<HTMLElement>("[autofocus],input:not([type=hidden]):not([readonly]),select") ?? caixa.current)?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") sair.current();
      if (e.key !== "Tab" || !caixa.current) return;
      const itens = [...caixa.current.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,select,textarea")];
      const [primeiro, ultimo] = [itens[0], itens[itens.length - 1]];
      if (e.shiftKey && document.activeElement === primeiro) (e.preventDefault(), ultimo?.focus());
      else if (!e.shiftKey && document.activeElement === ultimo) (e.preventDefault(), primeiro?.focus());
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      antes?.focus();
    };
  }, []);
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal" ref={caixa} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} style={{ width: largura, gap, outline: "none" }}>
        {titulo && (
          <div className="row" style={{ justifyContent: "space-between", gap: 16, alignItems: "flex-start" }}>
            <div className="col" style={{ gap: 6 }}>
              <h2 className="h2">{titulo}</h2>
              {sub && <span className="sub" style={{ fontSize: 15 }}>{sub}</span>}
            </div>
            <button type="button" className="fechar" onClick={fechar} aria-label="Fechar">
              <Icone nome="fechar" tam={18} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Copiar({ texto, children, className = "btn2", estilo, feito = "Copiado", icone }: { texto: string; children?: ReactNode; className?: string; estilo?: CSSProperties; feito?: string; icone?: boolean }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => setOk(false), 2000);
    return () => clearTimeout(t);
  }, [ok]);
  return (
    <button type="button" className={`${className}${ok && icone && !children ? " ok2" : ""}`} style={estilo} aria-label={children ? undefined : ok ? feito : "Copiar mensagem"} onClick={() => navigator.clipboard.writeText(texto).then(() => setOk(true))}>
      {icone && <Icone nome={ok ? "ok" : "copiar"} tam={18} />}
      {children && (ok ? feito : children)}
    </button>
  );
}

/** Lê uma imagem escolhida e devolve um quadrado de 256 px, leve o bastante para guardar no cadastro. */
export async function imagemPequena(arquivo: File) {
  const bitmap = await createImageBitmap(arquivo);
  const lado = Math.min(bitmap.width, bitmap.height);
  const tela = document.createElement("canvas");
  tela.width = tela.height = 256;
  tela.getContext("2d")!.drawImage(bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, 256, 256);
  return tela.toDataURL("image/webp", 0.85);
}
