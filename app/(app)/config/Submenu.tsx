"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone } from "@/components/Icone";

const ITENS = [
  ["clinica", "Clínica", "clinica", "clinica"],
  ["horario", "Horário e serviços", "relogioMenu", "relogioCheio"],
  ["whatsapp", "WhatsApp", "chat", "chatCheio"],
  ["anuncios", "Anúncios", "anuncio", "anuncioCheio"],
  ["equipe", "Equipe", "equipe", "equipeCheia"],
  ["avisos", "Avisos", "sino", "sinoCheio"],
  ["conta", "Minha conta", "conta", "contaCheia"],
] as const;

export function Submenu() {
  const aqui = usePathname();
  return (
    <nav className="col" style={{ width: 220, flex: "none", gap: 2 }} aria-label="Configurações">
      {ITENS.map(([rota, nome, icone, cheio]) => {
        const on = aqui === `/config/${rota}`;
        return (
          <Link key={rota} href={`/config/${rota}`} className={on ? "nav on" : "nav"} aria-current={on ? "page" : undefined}>
            <Icone nome={on ? cheio : icone} />
            <span>{nome}</span>
          </Link>
        );
      })}
    </nav>
  );
}
