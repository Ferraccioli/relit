import type { Mensagem } from "./motor.ts";
import { separarEpisodios } from "./motor.ts";

// Leitura dos eventos que a Meta manda para um número da API oficial usado junto com o WhatsApp Business.
// Formatos: https://dualhook.com/docs/messaging-webhook, /docs/webhook-history, /docs/webhook-smb-message-echoes e /docs/webhook-smb-app-state-sync

/** Quem fala com a clínica. A Meta omite o telefone de quem usa nome de usuário, e eventos antigos vêm sem `usuario`. */
export type Contato = { telefone: string | null; usuario: string | null };
export type MensagemRecebida = Contato & Mensagem & { wamid: string; nome: string | null; anuncio: boolean; peloCelular: boolean };
export type Evento = {
  waba: string;
  /** Vazios nos avisos de gestão, que são da conta e não de um número. */
  telefoneId: string | null;
  telefone: string | null;
  mensagens: MensagemRecebida[];
  agenda: (Contato & { nome: string })[];
  editadas: { wamid: string; texto: string }[];
  apagadas: string[];
  /** De 0 a 100, quando o evento traz um pedaço do histórico. */
  progresso: number | null;
  historicoRecusado: boolean;
  /** A clínica desligou a conexão no celular. */
  desligou: boolean;
};

type Bruta = {
  from?: string;
  from_user_id?: string;
  to?: string;
  to_user_id?: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { list_reply?: { title?: string }; button_reply?: { title?: string } };
  unsupported?: { type?: string };
  referral?: { headline?: string; body?: string };
  edit?: { original_message_id?: string; message?: Bruta };
  revoke?: { original_message_id?: string };
} & Record<string, unknown>;
type Perfil = { wa_id?: string; user_id?: string; profile?: { name?: string } };
type Valor = {
  metadata?: { display_phone_number?: string; phone_number_id?: string };
  contacts?: Perfil[];
  messages?: Bruta[];
  message_echoes?: Bruta[];
  history?: { metadata?: { progress?: number }; errors?: { code?: number }[]; threads?: { id?: string; context?: { wa_id?: string; user_id?: string }; messages?: Bruta[] }[] }[];
  state_sync?: { action?: string; contact?: { full_name?: string; first_name?: string; phone_number?: string; user_id?: string } }[];
  event?: string;
};

const MIDIAS = new Set(["image", "video", "audio", "document", "sticker", "media_placeholder", "location", "contacts", "order", "interactive"]);
const digitos = (v?: string) => v?.replace(/\D/g, "") || null;

/** Texto como o Relit guarda: mídia vira "[mídia]" com a legenda. `null` para o que não é fala, como reação. */
function textoDe(m: Bruta): string | null {
  const escrito = m.text?.body ?? m.button?.text ?? m.interactive?.list_reply?.title ?? m.interactive?.button_reply?.title;
  if (escrito) return escrito.replaceAll("\0", "");
  if (MIDIAS.has(m.type ?? "")) return ["[mídia]", (m[m.type!] as { caption?: string } | undefined)?.caption].filter(Boolean).join(" ").replaceAll("\0", "");
  // A primeira mensagem de quem veio de anúncio às vezes chega assim: houve contato, sem o texto.
  if (m.type === "unsupported" && m.unsupported?.type !== "edit") return "[mensagem indisponível]";
  return null;
}

/** Lê um evento. `null` quando o formato não é o da Meta ou mistura contas e números. */
export function lerEvento(corpo: unknown): Evento | null {
  const p = corpo as { object?: string; entry?: { id?: string; changes?: { field?: string; value?: Valor }[] }[] } | null;
  if (p?.object !== "whatsapp_business_account" || !Array.isArray(p.entry) || !p.entry.length) return null;
  const e: Evento = { waba: String(p.entry[0]?.id ?? ""), telefoneId: null, telefone: null, mensagens: [], agenda: [], editadas: [], apagadas: [], progresso: null, historicoRecusado: false, desligou: false };
  if (!e.waba) return null;

  const juntar = (m: Bruta, de: Mensagem["de"], quem: Contato, nome: string | null, peloCelular = false) => {
    if (m.type === "edit" && m.edit?.original_message_id) {
      const texto = textoDe(m.edit.message ?? {});
      if (texto) e.editadas.push({ wamid: m.edit.original_message_id, texto });
    } else if (m.type === "revoke" && m.revoke?.original_message_id) e.apagadas.push(m.revoke.original_message_id);
    const texto = textoDe(m);
    const em = new Date(Number(m.timestamp) * 1000);
    if (texto === null || !m.id || Number.isNaN(em.getTime()) || (!quem.telefone && !quem.usuario)) return;
    // O anúncio entra como a saudação automática que o WhatsApp mostra no celular: às vezes só ele diz qual é o serviço.
    const anuncio = [m.referral?.headline, m.referral?.body].filter(Boolean).join(". ").replaceAll("\0", "");
    if (anuncio) e.mensagens.push({ ...quem, wamid: `${m.id}:anuncio`, nome, de: "clinica", em, texto: `Anúncio: ${anuncio}`, anuncio: true, peloCelular: false });
    e.mensagens.push({ ...quem, wamid: m.id, nome, de, em, texto, anuncio: !!m.referral, peloCelular });
  };

  for (const entrada of p.entry) {
    if (entrada?.id !== e.waba || !Array.isArray(entrada.changes)) return null;
    for (const { field, value: v } of entrada.changes) {
      if (!v) continue;
      if (field === "account_update" && v.event === "PARTNER_REMOVED") e.desligou = true;
      if (!["messages", "smb_message_echoes", "history", "smb_app_state_sync"].includes(field ?? "")) continue;
      const id = v.metadata?.phone_number_id;
      if (!id || (e.telefoneId && e.telefoneId !== id)) return null;
      e.telefoneId = id;
      e.telefone = digitos(v.metadata?.display_phone_number);

      const perfil = (telefone: string | null, usuario: string | null) => v.contacts?.find((c) => (usuario && c.user_id === usuario) || (telefone && c.wa_id === telefone)) ?? (v.contacts?.length === 1 ? v.contacts[0] : undefined);
      for (const m of v.messages ?? []) {
        const c = perfil(digitos(m.from), m.from_user_id ?? null);
        juntar(m, "contato", { telefone: digitos(m.from ?? c?.wa_id), usuario: m.from_user_id ?? c?.user_id ?? null }, c?.profile?.name?.trim() || null);
      }
      for (const m of v.message_echoes ?? []) {
        const c = perfil(digitos(m.to), m.to_user_id ?? null);
        juntar(m, "clinica", { telefone: digitos(m.to ?? c?.wa_id), usuario: m.to_user_id ?? c?.user_id ?? null }, null, true);
      }
      for (const h of v.history ?? []) {
        if (h.errors?.length) e.historicoRecusado = true;
        if (h.metadata?.progress != null) e.progresso = Math.max(e.progresso ?? 0, h.metadata.progress);
        for (const t of h.threads ?? []) {
          const quem = { telefone: digitos(t.context?.wa_id ?? t.id), usuario: t.context?.user_id ?? null };
          for (const m of t.messages ?? []) {
            // A mensagem da clínica traz o destinatário; a do contato, não.
            const daClinica = !!(m.to || m.to_user_id) || (!!m.from && digitos(m.from) === e.telefone);
            juntar(m, daClinica ? "clinica" : "contato", quem, null);
          }
        }
      }
      for (const { action, contact: c } of v.state_sync ?? []) {
        const nome = (c?.full_name || c?.first_name)?.trim();
        if (action === "add" && nome && (c?.phone_number || c?.user_id)) e.agenda.push({ telefone: digitos(c.phone_number), usuario: c.user_id ?? null, nome });
      }
    }
  }
  return e;
}

export type Guardada = Mensagem & { wamid: string | null };

/** Junta o que chegou ao que a conversa já tinha, em ordem de horário. A Meta repete entregas e manda o histórico fora de ordem. */
export function juntarMensagens(antes: Guardada[], novas: Guardada[]): Guardada[] {
  const tudo = [...antes];
  const lugar = new Map(tudo.map((m, i) => [m.wamid, i]));
  for (const n of novas) {
    const i = lugar.get(n.wamid);
    if (i === undefined) lugar.set(n.wamid, tudo.push(n) - 1);
    // O histórico traz a mídia primeiro sem a legenda e depois com ela.
    else if (tudo[i].texto === "[mídia]") tudo[i] = { ...tudo[i], texto: n.texto };
  }
  return tudo.sort((a, b) => a.em.getTime() - b.em.getTime());
}

type Trecho = { id: string; inicio: Date; ultima_em: Date };

/**
 * Compara os episódios gravados com os que as mensagens formam agora. O que mudou de começo mantém o id, para não perder a
 * leitura nem a retomada; o que deixou de existir sai. Episódio de antes da primeira mensagem guardada fica como está,
 * porque as mensagens dele podem ter sido apagadas.
 */
export function acertarEpisodios(gravados: Trecho[], mensagens: Mensagem[]) {
  const atuais = separarEpisodios(mensagens).map((b) => ({ inicio: b[0].em, fim: b[b.length - 1].em }));
  const livres = atuais.filter((a) => !gravados.some((g) => g.inicio.getTime() === a.inicio.getTime()));
  const mover: { id: string; inicio: Date }[] = [];
  const tirar: string[] = [];
  for (const g of gravados) {
    if (atuais.some((a) => a.inicio.getTime() === g.inicio.getTime())) continue;
    const i = livres.findIndex((a) => a.inicio <= g.ultima_em && g.inicio <= a.fim);
    if (i >= 0) mover.push({ id: g.id, inicio: livres.splice(i, 1)[0].inicio });
    else if (!mensagens.length || g.ultima_em >= mensagens[0].em) tirar.push(g.id);
  }
  return { mover, tirar };
}
