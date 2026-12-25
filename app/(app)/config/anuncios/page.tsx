import type { Metadata } from "next";
import { contasDeAnuncio } from "@/lib/anuncios-contas.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { dataCurta } from "@/lib/tempo.ts";
import { Contas } from "./Contas";

export const metadata: Metadata = { title: "Anúncios" };

/** `?conectar=google` já abre a conexão. `?exemplo=reconectar` mostra a conta que perdeu o acesso, que na demonstração não acontece sozinha. */
export default async function Anuncios({ searchParams }: PageProps<"/config/anuncios">) {
  const { clinica } = await prepararGestao();
  const [{ contas, disponivel }, q] = await Promise.all([contasDeAnuncio(clinica.id), searchParams]);
  return (
    <Contas
      clinica={clinica.nome}
      contas={contas.map((c, i) => ({ plataforma: c.plataforma, desde: dataCurta(c.desde), caiu: q.exemplo === "reconectar" && i === 0 }))}
      disponivel={disponivel}
      abrir={disponivel && (q.conectar === "meta" || q.conectar === "google") && !contas.some((c) => c.plataforma === q.conectar) ? q.conectar : null}
    />
  );
}
