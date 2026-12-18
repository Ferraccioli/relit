import "server-only";
import { headers } from "next/headers";
import { sql } from "./banco.ts";

type Carta = { para: string; assunto: string; corpo: string; link?: string; botao?: string };

/** Endereço público do app nesta requisição, sem barra no fim. */
export async function origem() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Guarda a mensagem no registro de teste e, com a chave do Resend configurada, manda de verdade. */
export async function enviar({ para, assunto, corpo, link, botao }: Carta) {
  const chave = process.env.RESEND_API_KEY;
  const de = process.env.RESEND_DE;
  let enviado = false;
  if (chave && de) {
    const html = `<div style="background:#F3F3F1;padding:40px 16px;font-family:Arial,sans-serif;color:#15171B"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:20px;padding:40px"><p style="font-size:22px;font-weight:500;margin:0 0 32px">relit</p>${corpo
      .split("\n")
      .map((p) => `<p style="font-size:16px;line-height:1.6;margin:0 0 16px">${escapar(p)}</p>`)
      .join("")}${link ? `<p style="margin:24px 0 0"><a href="${link}" style="display:inline-block;background:#15171B;color:#fff;border-radius:999px;padding:14px 24px;text-decoration:none">${escapar(botao ?? "Abrir")}</a></p>` : ""}</div></div>`;
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" }, body: JSON.stringify({ from: de, to: para, subject: assunto, html }) });
    enviado = r.ok;
  }
  await sql`insert into emails (para, assunto, corpo, link, enviado) values (${para}, ${assunto}, ${corpo}, ${link ?? null}, ${enviado})`;
}
