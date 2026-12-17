"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FiltroNumero } from "./FiltroNumero";

/** Recorte da tela por origem e por número. Mora no endereço, então vale também para o PDF e para o link copiado. */
export function Filtros({ numeros, contagem, altura }: { numeros: { id: string; nome: string }[]; contagem?: [number, number]; altura?: number }) {
  const { replace } = useRouter();
  const aqui = usePathname();
  const q = useSearchParams();
  const trocar = (chave: string, valor: string) => {
    const novo = new URLSearchParams(q);
    if (valor) novo.set(chave, valor);
    else novo.delete(chave);
    replace(`${aqui}?${novo}`, { scroll: false });
  };
  const anuncio = q.get("origem") === "anuncio";
  return (
    <>
      <div className="origem" role="group" aria-label="Origem das conversas">
        {(["Todas", "Só anúncio"] as const).map((nome, i) => {
          const on = anuncio === !!i;
          return <button key={nome} type="button" aria-pressed={on} className={on ? "on" : ""} style={{ height: altura && altura - 8 }} onClick={() => trocar("origem", i ? "anuncio" : "")}>{nome}{contagem && ` · ${contagem[i].toLocaleString("pt-BR")}`}</button>;
        })}
      </div>
      <FiltroNumero numeros={numeros} valor={q.get("numero") ?? ""} mudar={(id) => trocar("numero", id)} altura={altura} />
    </>
  );
}
