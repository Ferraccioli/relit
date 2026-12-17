import { timingSafeEqual } from "node:crypto";
import { sql } from "@/lib/banco.ts";
import { confirmar } from "@/lib/cobranca.ts";

const igual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Aviso do Asaas de que uma cobrança mudou. Pix e boleto pagos fora da tela entram por aqui. */
export async function POST(pedido: Request) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token || !igual(pedido.headers.get("asaas-access-token") ?? "", token)) return new Response(null, { status: 401 });
  const { event, payment } = (await pedido.json().catch(() => ({}))) as { event?: string; payment?: { id?: string } };
  if (!payment?.id) return new Response(null, { status: 400 });
  const [p] = await sql<{ id: string }[]>`select id from pagamentos where asaas_id = ${payment.id}`;
  if (p && (event === "PAYMENT_RECEIVED" || event === "PAYMENT_CONFIRMED")) await confirmar(p.id);
  if (p && event === "PAYMENT_OVERDUE") await sql`update pagamentos set estado = 'vencido' where id = ${p.id} and estado = 'pendente'`;
  return new Response(null, { status: 200 });
}
