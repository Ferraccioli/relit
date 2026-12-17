"use client";
import { useState } from "react";

/** Copia o link de convite da agência. Quem cria a conta por ele já chega ligado à agência. */
export function Convidar({ caminho }: { caminho: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button type="button" className="btn" style={{ height: 44, fontSize: 14 }} onClick={() => navigator.clipboard.writeText(`${location.origin}${caminho}`).then(() => setCopiado(true))}>
      {copiado ? "Convite copiado" : "Convidar clínica"}
    </button>
  );
}
