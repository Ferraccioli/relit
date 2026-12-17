import { preparar } from "@/lib/rotina.ts";
import { Atualiza } from "./Atualiza";
import { Topo } from "./Topo";

/** Miolo de uma tela do produto: avisos, título, linha de apoio e o que vai à direita. Com trabalho de fundo em curso, a tela se atualiza sozinha. */
export async function Tela({ titulo, sub, lado, alto, avisos, children }: { titulo: string; sub?: string; lado?: React.ReactNode; alto?: boolean; avisos?: React.ReactNode; children: React.ReactNode }) {
  const { trabalhando } = await preparar();
  return (
    <main className={alto ? "miolo col alto" : "miolo col"}>
      <Atualiza ativo={trabalhando} />
      {avisos}
      <Topo titulo={titulo} sub={sub} lado={lado} />
      {children}
    </main>
  );
}
