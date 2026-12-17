import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "./banco.ts";
import type { Mensagem } from "./motor.ts";
import { gravarConversas } from "./sincronia.ts";
import type { Numero } from "./tipos.ts";
import { telefoneDe } from "./whatsapp.ts";

export type ConversaEnviada = { contato: string; mensagens: (Omit<Mensagem, "em"> & { em: number })[] };

/** Abre um número que recebe conversas de um arquivo exportado. Reenviar usa o mesmo número. */
export async function numeroDeArquivo(clinicaId: string) {
  const [existe] = await sql<Numero[]>`select * from numeros where clinica_id = ${clinicaId} and origem = 'arquivo' limit 1`;
  if (existe) {
    const [n] = await sql<Numero[]>`update numeros set historico = 'recebendo', recebidas = 0, conectado = true where id = ${existe.id} returning *`;
    return n;
  }
  const [c] = await sql<{ telefone: string }[]>`select telefone from clinicas where id = ${clinicaId}`;
  const [n] = await sql<Numero[]>`insert into numeros (clinica_id, telefone, origem, semente) values (${clinicaId}, ${c.telefone || "Conversas do arquivo"}, 'arquivo', ${randomUUID()}) returning *`;
  return n;
}

export async function receberArquivo(n: Numero, conversas: ConversaEnviada[]) {
  await gravarConversas(
    n,
    conversas.map((c) => ({ chave: c.contato, nome: c.contato, telefone: telefoneDe(c.contato), mensagens: c.mensagens.map((m) => ({ ...m, em: new Date(m.em) })) })),
  );
}
