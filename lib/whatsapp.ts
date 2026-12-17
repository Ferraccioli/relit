import type { Mensagem } from "./motor.ts";
import { instante } from "./tempo.ts";

// Leitura do arquivo de conversa exportado pelo WhatsApp, nos formatos do iPhone e do Android em português.

export type ConversaLida = { contato: string; mensagens: (Pick<Mensagem, "em" | "texto"> & { autor: string })[] };

const IPHONE = /^\u200e?\[(\d{1,2})\/(\d{1,2})\/(\d{2,4}),? (\d{1,2}):(\d{2})(?::\d{2})?\] ([^:]+): ([\s\S]*)$/;
const ANDROID = /^\u200e?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),? (\d{1,2}):(\d{2}) - ([^:]+): ([\s\S]*)$/;
const INICIO = /^\u200e?(?:\[\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2} - )/;
const AVISO = /criptografia de ponta a ponta|código de segurança|mensagem foi apagada|apagou esta mensagem|você apagou|ligação de voz|chamada de voz|chamada de vídeo|conta comercial|mensagens temporárias|bloqueou este contato|usa um serviço seguro/i;
const MIDIA = /(?:áudio|imagem|vídeo|figurinha|documento|gif|contato) ocult[oa]|<mídia oculta>|<arquivo de mídia oculto>|<anexado:|\(arquivo anexado\)/i;

/** Lê o texto de uma conversa. Aviso do sistema sai; áudio, foto e documento viram "[mídia]", sem o conteúdo. */
export function lerConversa(texto: string, nomeDoArquivo: string): ConversaLida {
  const blocos: string[] = [];
  for (const linha of texto.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (INICIO.test(linha) || !blocos.length) blocos.push(linha);
    else blocos[blocos.length - 1] += `\n${linha}`;
  }
  const mensagens: ConversaLida["mensagens"] = [];
  for (const b of blocos) {
    const m = IPHONE.exec(b) ?? ANDROID.exec(b);
    if (!m) continue;
    const corpo = m[7].replace(/[\u200e\u200f\u202a-\u202c]/g, "").trim();
    if (!corpo || AVISO.test(corpo)) continue;
    const ano = Number(m[3]) + (m[3].length === 2 ? 2000 : 0);
    mensagens.push({ em: instante(ano, Number(m[2]) - 1, Number(m[1]), Number(m[4]) * 60 + Number(m[5])), autor: m[6].replace(/[\u200e\u200f\u202a-\u202c~]/g, "").trim(), texto: MIDIA.test(corpo) ? "[mídia]" : corpo });
  }
  return { contato: contatoDoArquivo(nomeDoArquivo), mensagens };
}

function contatoDoArquivo(nome: string) {
  const base = nome.split("/").pop()!.replace(/\.(zip|txt)$/i, "");
  return base.replace(/^(conversa do whatsapp com|whatsapp chat (?:-|with))\s*/i, "").replace(/^_chat$/i, "").trim();
}

/**
 * Nome com que a clínica aparece: o autor presente em mais conversas. Numa conversa só, quem não é o contato do arquivo.
 * Devolve `null` quando não dá para saber.
 */
export function autorDaClinica(conversas: ConversaLida[]) {
  const presenca = new Map<string, number>();
  for (const c of conversas) for (const autor of new Set(c.mensagens.map((m) => m.autor))) if (autor !== c.contato) presenca.set(autor, (presenca.get(autor) ?? 0) + 1);
  const ordem = [...presenca].sort((a, b) => b[1] - a[1]);
  if (!ordem.length || (ordem[1] && ordem[1][1] === ordem[0][1])) return null;
  return ordem[0][0];
}

/**
 * Resposta automática: o mesmo texto da clínica, como primeira resposta em até um minuto, em pelo menos cinco conversas.
 * Recebe pares de primeira mensagem do contato e primeira da clínica.
 */
export function textosAutomaticos(pares: { atrasoMs: number; texto: string }[]) {
  const vezes = new Map<string, number>();
  for (const p of pares) if (p.atrasoMs <= 60_000) vezes.set(p.texto, (vezes.get(p.texto) ?? 0) + 1);
  return new Set([...vezes].filter(([, n]) => n >= 5).map(([t]) => t));
}

/** Telefone com DDD só em dígitos e com 55 na frente, ou `null` se o contato não for um número. */
export function telefoneDe(contato: string) {
  const d = contato.replace(/\D/g, "");
  if (/\p{L}/u.test(contato) || d.length < 10 || d.length > 13) return null;
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}
