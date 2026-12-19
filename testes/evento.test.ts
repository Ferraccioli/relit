import assert from "node:assert/strict";
import { test } from "node:test";
import { acertarEpisodios, juntarMensagens, lerEvento } from "../lib/evento.ts";

const META = { display_phone_number: "5598900000000", phone_number_id: "F1" };
const evento = (field: string, value: object, waba = "W1") => ({ object: "whatsapp_business_account", entry: [{ id: waba, changes: [{ field, value }] }] });
const em = (min: number) => new Date(Date.UTC(2026, 11, 1, 12, min));
const s = (min: number) => String(em(min).getTime() / 1000);

test("lê mensagem do contato, com nome e anúncio", () => {
  const e = lerEvento(evento("messages", { metadata: META, contacts: [{ wa_id: "5598911111111", profile: { name: "Ana" } }], messages: [{ from: "5598911111111", id: "a", timestamp: s(0), type: "text", text: { body: "Oi" }, referral: { source_type: "ad" } }] }))!;
  assert.equal(e.telefoneId, "F1");
  assert.deepEqual(e.mensagens[0], { telefone: "5598911111111", usuario: null, wamid: "a", nome: "Ana", de: "contato", em: em(0), texto: "Oi", anuncio: true, peloCelular: false });
});

test("resposta do celular é da clínica e vai para a conversa do destinatário", () => {
  const e = lerEvento(evento("smb_message_echoes", { metadata: META, message_echoes: [{ from: "5598900000000", to: "5598911111111", id: "b", timestamp: s(1), type: "image", image: { caption: "Mapa" } }] }))!;
  assert.deepEqual([e.mensagens[0].de, e.mensagens[0].telefone, e.mensagens[0].texto, e.mensagens[0].peloCelular], ["clinica", "5598911111111", "[mídia] Mapa", true]);
});

test("contato sem telefone é achado pelo usuário, e reação não vira fala", () => {
  const e = lerEvento(evento("messages", { metadata: META, contacts: [{ user_id: "BR.1", profile: { name: "Bia" } }], messages: [{ from_user_id: "BR.1", id: "c", timestamp: s(0), type: "audio", audio: {} }, { from_user_id: "BR.1", id: "d", timestamp: s(0), type: "reaction", reaction: {} }] }))!;
  assert.equal(e.mensagens.length, 1);
  assert.deepEqual([e.mensagens[0].telefone, e.mensagens[0].usuario, e.mensagens[0].texto], [null, "BR.1", "[mídia]"]);
});

test("histórico separa os dois lados, guarda o progresso e a recusa", () => {
  const e = lerEvento(evento("history", { metadata: META, history: [{ metadata: { phase: 0, chunk_order: 1, progress: 55 }, threads: [{ id: "5598911111111", messages: [{ from: "5598911111111", id: "e", timestamp: s(0), type: "text", text: { body: "Oi" } }, { from: "5598900000000", to: "5598911111111", id: "f", timestamp: s(2), type: "text", text: { body: "Olá" } }] }] }] }))!;
  assert.equal(e.progresso, 55);
  assert.deepEqual(e.mensagens.map((m) => m.de), ["contato", "clinica"]);
  assert.equal(lerEvento(evento("history", { metadata: META, history: [{ errors: [{ code: 2593109 }] }] }))!.historicoRecusado, true);
});

test("edição, exclusão e agenda", () => {
  const e = lerEvento(evento("messages", { metadata: META, messages: [{ from: "5598911111111", id: "g", timestamp: s(3), type: "edit", edit: { original_message_id: "a", message: { type: "text", text: { body: "Oi!" } } } }, { from: "5598911111111", id: "h", timestamp: s(3), type: "revoke", revoke: { original_message_id: "e" } }] }))!;
  assert.deepEqual([e.editadas, e.apagadas, e.mensagens], [[{ wamid: "a", texto: "Oi!" }], ["e"], []]);
  const a = lerEvento(evento("smb_app_state_sync", { metadata: META, state_sync: [{ action: "add", contact: { full_name: "Ana Lima", phone_number: "5598911111111" } }, { action: "remove", contact: { phone_number: "5598922222222" } }] }))!;
  assert.deepEqual(a.agenda, [{ telefone: "5598911111111", usuario: null, nome: "Ana Lima" }]);
});

test("recusa o que não é da Meta ou mistura números", () => {
  assert.equal(lerEvento({ object: "page", entry: [{ id: "1", changes: [] }] }), null);
  assert.equal(lerEvento(null), null);
  const dois = evento("messages", { metadata: META });
  dois.entry[0].changes.push({ field: "messages", value: { metadata: { ...META, phone_number_id: "F2" } } });
  assert.equal(lerEvento(dois), null);
  assert.equal(lerEvento(evento("account_update", { event: "PARTNER_REMOVED" }))!.desligou, true);
});

const msg = (wamid: string, min: number, texto = wamid, de: "contato" | "clinica" = "contato") => ({ wamid, de, em: em(min), texto });

test("entrega repetida não duplica e pedaço atrasado entra no lugar", () => {
  const r = juntarMensagens([msg("b", 5), msg("c", 9, "[mídia]")], [msg("b", 5), msg("a", 1), msg("c", 9, "[mídia] Guia")]);
  assert.deepEqual(r.map((m) => [m.wamid, m.texto]), [["a", "a"], ["b", "b"], ["c", "[mídia] Guia"]]);
});

test("episódio que ganha começo mais antigo mantém o id", () => {
  const ms = [msg("a", 1), msg("b", 5)];
  assert.deepEqual(acertarEpisodios([{ id: "x", inicio: em(5), ultima_em: em(5) }], ms), { mover: [{ id: "x", inicio: em(1) }], tirar: [] });
  assert.deepEqual(acertarEpisodios([{ id: "x", inicio: em(1), ultima_em: em(5) }], ms), { mover: [], tirar: [] });
  const antigo = { id: "v", inicio: new Date(0), ultima_em: new Date(1000) };
  assert.deepEqual(acertarEpisodios([antigo], ms), { mover: [], tirar: [] });
});
