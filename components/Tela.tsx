import { Topo } from "./Topo";

/** Miolo de uma tela do produto: avisos, título, linha de apoio e o que vai à direita. */
export function Tela({ titulo, junto, sub, lado, alto, avisos, children }: { titulo: string; junto?: React.ReactNode; sub?: string; lado?: React.ReactNode; alto?: boolean; avisos?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className={alto ? "miolo col alto" : "miolo col"}>
      {avisos}
      <Topo titulo={titulo} junto={junto} sub={sub} lado={lado} />
      {children}
    </main>
  );
}
