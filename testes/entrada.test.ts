import assert from "node:assert/strict";
import { test } from "node:test";
import { mascarar } from "../lib/mascara.ts";
import { autorDaClinica, lerConversa, telefoneDe, textosAutomaticos } from "../lib/whatsapp.ts";

const IPHONE = `[28/11/2026, 14:52:10] Maria Souza: ‎As mensagens são protegidas com a criptografia de ponta a ponta.
[28/11/2026, 14:52:10] Maria Souza: Boa tarde, quanto é a consulta?
Pode ser na segunda
[28/11/2026, 14:53:00] Clínica Lumi: ‎áudio ocultado
[30/11/2026, 08:10:00] Clínica Lumi: Bom dia!`;

test("lê a exportação do iPhone, junta linhas e esconde mídia", () => {
  const c = lerConversa(IPHONE, "Conversa do WhatsApp com Maria Souza.zip");
  assert.equal(c.contato, "Maria Souza");
  assert.deepEqual(c.mensagens.map((m) => m.texto), ["Boa tarde, quanto é a consulta?\nPode ser na segunda", "[mídia]", "Bom dia!"]);
  assert.equal(c.mensagens[0].em.toISOString(), "2026-11-28T17:52:00.000Z");
});

test("lê a exportação do Android", () => {
  const c = lerConversa("28/11/2026 14:52 - +55 98 98877-1020: Oi\n28/11/2026 14:53 - Clínica Lumi: Olá: tudo bem?", "Conversa do WhatsApp com +55 98 98877-1020.txt");
  assert.deepEqual(c.mensagens.map((m) => [m.autor, m.texto]), [["+55 98 98877-1020", "Oi"], ["Clínica Lumi", "Olá: tudo bem?"]]);
});

test("acha o autor da clínica e não chuta quando há empate", () => {
  const c = (contato: string, ...autores: string[]) => ({ contato, mensagens: autores.map((autor) => ({ autor, em: new Date(0), texto: "" })) });
  assert.equal(autorDaClinica([c("Ana", "Ana", "Lumi"), c("", "Beto", "Lumi")]), "Lumi");
  assert.equal(autorDaClinica([c("", "Ana", "Lumi")]), null);
});

test("resposta automática exige cinco conversas e quase sempre até um minuto", () => {
  const c = (atraso: number, texto = "Estamos fechados") => [{ de: "contato" as const, em: 0, texto: "Oi" }, { de: "clinica" as const, em: atraso, texto }];
  assert.equal(textosAutomaticos([c(0), c(0), c(0), c(0)]).size, 0);
  assert.equal(textosAutomaticos([c(0), c(0), c(0), c(0), c(60_000)]).size, 1);
  assert.equal(textosAutomaticos([c(0), c(0), c(0), c(0), c(0), c(600_000), c(600_000)]).size, 0);
  assert.equal(textosAutomaticos([c(0, "Anúncio do Instagram Bem-vindo")]).size, 1);
});

test("telefone do contato só quando o nome é número", () => {
  assert.equal(telefoneDe("+55 98 98877-1020"), "5598988771020");
  assert.equal(telefoneDe("(98) 98877-1020"), "5598988771020");
  assert.equal(telefoneDe("Maria 98877-1020"), null);
});

test("máscara tira nome, telefone, documento e nascimento", () => {
  const falas = mascarar(
    ["Oi, sou a Maria", "Meu CPF é 123.456.789-09 e nasci em 03/05/1961", "(98) 98877-1020 ou maria@x.com", "nome completo: Joana Dias Lima", "Bom Dia Maria Souza, aqui é a Carla", "A consulta é R$ 170 e tem dia 17/12 às 14h20"],
    "Maria Souza",
    ["Carla Reis"],
  );
  assert.deepEqual(falas.slice(0, 3), ["Oi, sou a [CONTATO]", "Meu CPF é [CPF] e nasci em [NASCIMENTO]", "[TELEFONE] ou [EMAIL]"]);
  assert.doesNotMatch(falas.join(" "), /Maria|Souza|Joana|Lima|Carla/);
  assert.equal(falas[5], "A consulta é R$ 170 e tem dia 17/12 às 14h20");
});
