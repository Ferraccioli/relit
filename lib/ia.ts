import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { type Conversa, conferir, conversaParaIa, dadosDaClinica, REGRAS } from "./mensagem.ts";
import type { Servico } from "./motor.ts";
import type { Clinica } from "./tipos.ts";

export const iaLigada = () => !!process.env.ANTHROPIC_API_KEY;
const MODELO = "claude-opus-5-5";
const aberto = globalThis as { relitIa?: Anthropic };

/** Chave recusada ou conta sem crédito: as próximas chamadas falhariam igual. */
export const semVolta = (e: unknown) => e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.BadRequestError;

/** Escreve a mensagem pronta com o Claude. Nome, telefone e documento viram marcas antes de sair daqui. Volta nulo quando o texto não passa na conferência. */
export async function escreverComIa(conversa: Conversa, clinica: Clinica, servicos: Servico[], pedidos: string[], agora: Date) {
  const ia = (aberto.relitIa ??= new Anthropic({ timeout: 30_000 }));
  const r = await ia.beta.messages.create({
    model: MODELO,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: `${REGRAS}\n\n${dadosDaClinica(clinica, servicos, pedidos)}\n\nResponda só com o texto da mensagem.`, cache_control: { type: "ephemeral" } }],
    output_config: { effort: "low" },
    messages: [{ role: "user", content: conversaParaIa(conversa, clinica, agora) }],
  });
  if (r.stop_reason !== "end_turn") return { recusa: String(r.stop_reason) };
  return conferir(r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""), clinica, servicos);
}
