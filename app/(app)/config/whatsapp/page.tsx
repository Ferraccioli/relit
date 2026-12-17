import type { Metadata } from "next";
import { sql } from "@/lib/banco.ts";
import { iaLigada } from "@/lib/ia.ts";
import { coberturaDosNumeros, porcento } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { diasParaAbrir, lerNumeros } from "@/lib/sincronia.ts";
import { dataCurta } from "@/lib/tempo.ts";
import { Numeros } from "./Numeros";

export const metadata: Metadata = { title: "WhatsApp" };
export const maxDuration = 300;

export default async function WhatsApp() {
  const { clinica: c, usuario, agora } = await prepararGestao();
  const [numeros, cobertura, [pedido]] = await Promise.all([lerNumeros(c.id), coberturaDosNumeros(c.id), sql`select 1 from interesses where clinica_id = ${c.id} and tipo = 'numero' limit 1`]);
  return (
    <Numeros
      email={usuario.email}
      pediu={!!pedido}
      ia={iaLigada()}
      numeros={numeros.map((n) => {
        const x = cobertura.get(n.id);
        return { id: n.id, telefone: n.telefone, rotulo: n.rotulo, origem: n.origem, conectado: n.conectado, desde: dataCurta(n.conectado_em), conversas: x?.conversas ?? 0, lidas: x?.parte == null ? "-" : porcento(x.parte), dias: diasParaAbrir(n, agora) };
      })}
    />
  );
}
