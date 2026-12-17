"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sair } from "@/acoes/conta";
import type { Papel } from "@/lib/tipos.ts";
import { Avatar } from "./Avatar";
import { Icone, type NomeIcone } from "./Icone";

type Item = { para: string; rotulo: string; icone: NomeIcone; cheio: NomeIcone; fecho?: boolean; n?: number; raiz?: string };
type Props = { clinica: { nome: string; logo: string | null }; plano: string; pessoa: { nome: string; foto: string | null }; papel: Papel; admin: boolean; lista: number; trancado: { recepcao: boolean; relatorios: boolean } };

export function Casca({ clinica, plano, pessoa, papel, admin, lista, trancado }: Props) {
  const aqui = usePathname();
  const recepcao: Item = { para: "/recepcao", rotulo: "Recepção", icone: "recepcao", cheio: "recepcaoCheia", fecho: trancado.recepcao, n: lista };
  const cima: Item[] = papel === "recepcao" ? [recepcao] : [{ para: "/inicio", rotulo: "Início", icone: "inicio", cheio: "inicioCheio" }, recepcao, { para: "/relatorios", rotulo: "Relatórios", icone: "relatorios", cheio: "relatoriosCheio", fecho: trancado.relatorios }];
  const baixo: Item[] =
    papel === "recepcao"
      ? [{ para: "/config/conta", rotulo: "Minha conta", icone: "conta", cheio: "contaCheia" }]
      : [
          { para: "/config/clinica", raiz: "/config", rotulo: "Configurações", icone: "engrenagem", cheio: "engrenagemCheia" },
          { para: "/plano", rotulo: "Plano e cobrança", icone: "plano", cheio: "plano" },
        ];
  if (admin) baixo.unshift({ para: "/teste", rotulo: "Painel de teste", icone: "escudo", cheio: "escudo" });
  const linha = (i: Item) => {
    const on = aqui.startsWith(i.raiz ?? i.para) || (i.para === "/relatorios" && aqui === "/diagnostico") || (i.para === "/plano" && aqui === "/pagamento");
    return (
      <Link key={i.para} href={i.para} className={on ? "nav on" : "nav"} aria-current={on ? "page" : undefined}>
        <Icone nome={on ? i.cheio : i.icone} />
        <span>{i.rotulo}</span>
        {i.fecho ? (
          <span style={{ marginLeft: "auto", color: "#6B6F77", display: "flex" }}>
            <Icone nome="cadeado" tam={16} />
          </span>
        ) : (
          !!i.n && <span style={{ marginLeft: "auto", minWidth: 24, height: 22, padding: "0 7px", borderRadius: 999, background: "#E8962E", color: "#15171B", fontSize: 12, fontWeight: 500, display: "flex", alignItems: "center", justifyContent: "center" }}>{i.n}</span>
        )}
      </Link>
    );
  };
  return (
    <aside className="col" style={{ width: 256, flex: "none", padding: "24px 16px", gap: 6 }}>
      <div style={{ padding: "0 12px 20px" }}>
        <span style={{ fontSize: 22, fontWeight: 500, letterSpacing: -0.6 }}>relit</span>
      </div>
      <div className="row" style={{ gap: 12, padding: "0 12px 22px" }}>
        <Avatar nome={clinica.nome} foto={clinica.logo} de="clinica" tam={36} />
        <div className="col" style={{ gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>{clinica.nome}</span>
          {papel === "gestao" && <span className="mut" style={{ fontSize: 12 }}>{plano}</span>}
        </div>
      </div>
      {cima.map(linha)}
      <span style={{ flex: 1 }} />
      {baixo.map(linha)}
      <div className="row" style={{ gap: 12, padding: "14px 12px 0", marginTop: 8, borderTop: "1px solid #E2E1DC" }}>
        <Avatar nome={pessoa.nome} foto={pessoa.foto} de={papel} tam={34} />
        <div className="col" style={{ gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pessoa.nome}</span>
          <span className="mut" style={{ fontSize: 12 }}>{papel === "gestao" ? "Gestão" : "Recepção"}</span>
        </div>
        <form action={sair} style={{ marginLeft: "auto" }}>
          <button aria-label="Sair" title="Sair" style={{ color: "#6B6F77", display: "flex", width: 36, height: 36, alignItems: "center", justifyContent: "center", border: "none", background: "none", borderRadius: 10 }}>
            <Icone nome="sair" tam={18} />
          </button>
        </form>
      </div>
    </aside>
  );
}
