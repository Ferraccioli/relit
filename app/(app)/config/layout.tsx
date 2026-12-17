import { Topo } from "@/components/Topo";
import { preparar } from "@/lib/rotina.ts";
import { Submenu } from "./Submenu";

export default async function Config({ children }: { children: React.ReactNode }) {
  const { papel } = await preparar();
  return (
    <main className="miolo col">
      <Topo titulo={papel === "gestao" ? "Configurações" : "Minha conta"} />
      <div className="row" style={{ gap: 24, alignItems: "flex-start", flex: 1, minHeight: 0 }}>
        {papel === "gestao" && <Submenu />}
        {children}
      </div>
    </main>
  );
}
