import Link from "next/link";
import { Icone } from "@/components/Icone";

export const Marca = () => (
  <Link href="/" style={{ fontSize: 22, fontWeight: 500, letterSpacing: -0.6, alignSelf: "flex-start" }}>
    relit
  </Link>
);

/** Formulário de um lado e a foto da clínica fechada do outro. */
export function Metades({ frase, children }: { frase: string; children: React.ReactNode }) {
  return (
    <div className="r" style={{ minHeight: "100vh", display: "grid", gridTemplateColumns: "1fr 1fr", background: "#FFFFFF" }}>
      <div className="col" style={{ padding: "40px 64px" }}>
        <Marca />
        <div className="col" style={{ flex: 1, justifyContent: "center", width: 400, margin: "0 auto", padding: "32px 0" }}>
          {children}
        </div>
      </div>
      <div style={{ padding: 16, position: "sticky", top: 0, height: "100vh" }}>
        <div style={{ position: "relative", height: "100%", borderRadius: 28, overflow: "hidden", background: "#0F1A2B" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/recepcao-noite.jpg" alt="Recepção de clínica fechada à noite, com um celular aceso no balcão" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "70% 60%" }} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "120px 40px 40px", background: "linear-gradient(180deg, rgba(10,16,28,0) 0%, rgba(10,16,28,0.72) 100%)" }}>
            <p style={{ margin: 0, maxWidth: 420, color: "#FFFFFF", fontSize: 26, lineHeight: 1.2, letterSpacing: -0.6 }}>{frase}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Cartão no meio da tela, usado nos links que chegam por e-mail. */
export function Centro({ largura = 440, children }: { largura?: number; children: React.ReactNode }) {
  return (
    <div className="r col" style={{ minHeight: "100vh", padding: "40px 48px" }}>
      <Marca />
      <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: "24px 0" }}>
        <div className="panel col" style={{ width: largura, padding: 40, gap: 28 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function ComGoogle({ rotulo, parado }: { rotulo: string; parado?: boolean }) {
  return (
    <>
      <a href="/api/google" className="google" aria-disabled={parado} style={parado ? { opacity: 0.5, pointerEvents: "none" } : undefined}>
        <Icone nome="google" />
        <span>{rotulo}</span>
      </a>
      <div className="row" style={{ gap: 12 }}>
        <span style={{ flex: 1, height: 1, background: "#ECECE8" }} />
        <span className="hint">ou com e-mail</span>
        <span style={{ flex: 1, height: 1, background: "#ECECE8" }} />
      </div>
    </>
  );
}

export const sublinhado = { color: "#15171B", textDecoration: "underline", textUnderlineOffset: 3 } as const;
