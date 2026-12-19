import { after } from "next/server";
import { sql } from "@/lib/banco.ts";
import { lerEvento } from "@/lib/evento.ts";
import { ASSENTAR, espera, esvaziarFila, guardarEvento, numeroDaRota } from "@/lib/oficial.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { resumo } from "@/lib/senha.ts";

export const maxDuration = 300;

type Contexto = { params: Promise<{ rota: string }> };

/** A Meta confere o endereço antes de mandar qualquer coisa: devolve o desafio, em texto puro, para quem traz o token. */
export async function GET(pedido: Request, { params }: Contexto) {
  const n = await numeroDaRota((await params).rota);
  if (!n) return new Response(null, { status: 404 });
  const q = new URL(pedido.url).searchParams;
  if (q.get("hub.mode") !== "subscribe" || resumo(q.get("hub.verify_token") ?? "") !== n.token_hash) return new Response(null, { status: 403 });
  await sql`update numeros set verificado_em = now() where id = ${n.id}`;
  return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}

/** Recebe os eventos da Meta. Guarda e responde logo; a gravação nas conversas acontece depois da resposta. */
export async function POST(pedido: Request, { params }: Contexto) {
  const n = await numeroDaRota((await params).rota);
  if (!n) return new Response(null, { status: 404 });
  // O botão de teste da Dualhook manda um evento de exemplo, que não é da clínica.
  if (pedido.headers.get("x-dualhook-event") === "test_ping") return new Response("OK");
  const corpo = await pedido.text();
  let e;
  try {
    e = lerEvento(JSON.parse(corpo));
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!e || !(await guardarEvento(n, corpo, e))) return new Response(null, { status: 401 });
  after(async () => {
    let terminou = await esvaziarFila(n.id);
    if (!terminou && e.progresso === 100) {
      await espera(ASSENTAR + 5000);
      terminou = await esvaziarFila(n.id);
    }
    if (terminou) await trabalhar(n.clinica_id);
  });
  return new Response("OK");
}
