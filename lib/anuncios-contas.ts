import "server-only";
import { cookies } from "next/headers";
import type { ContaDeAnuncio, Plataforma } from "./anuncios.ts";
import { lerNumeros } from "./sincronia.ts";

// Conectar anúncio é opcional: sem conta, o Relit funciona inteiro. Na demonstração, as contas ficam num cookie do
// navegador, sem passar pela API, e a clínica começa com o Meta Ads conectado, para as telas mostrarem os dois estados.

export type Guardadas = Partial<Record<Plataforma, string | null>>;
export const cookieDe = (clinicaId: string) => `relit-anuncios-${clinicaId}`;

export async function lerGuardadas(clinicaId: string): Promise<Guardadas> {
  try {
    return JSON.parse((await cookies()).get(cookieDe(clinicaId))?.value ?? "{}") as Guardadas;
  } catch {
    return {};
  }
}

/** Contas conectadas da clínica. `disponivel` é falso para quem usa WhatsApp de verdade: valor fictício não se mistura com conversa real. */
export async function contasDeAnuncio(clinicaId: string): Promise<{ disponivel: boolean; contas: ContaDeAnuncio[] }> {
  const [numeros, guardadas] = await Promise.all([lerNumeros(clinicaId), lerGuardadas(clinicaId)]);
  if (!numeros.length || numeros.some((n) => n.origem !== "simulado")) return { disponivel: false, contas: [] };
  const datas: Guardadas = { meta: new Date(numeros[0].conectado_em).toISOString(), ...guardadas };
  const contas = (["meta", "google"] as const).flatMap((plataforma) => {
    const desde = datas[plataforma];
    return desde ? [{ plataforma, desde: new Date(desde) }] : [];
  });
  return { disponivel: true, contas };
}
