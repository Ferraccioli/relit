"use server";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { json, sql } from "@/lib/banco.ts";
import { confirmar } from "@/lib/cobranca.ts";
import { enviar, origem } from "@/lib/correio.ts";
import { montarDemonstracao } from "@/lib/demo.ts";
import { abrirNumeroOficial } from "@/lib/oficial.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { usuarioAtual } from "@/lib/sessao.ts";
import { notificar } from "@/lib/sincronia.ts";
import { HORARIO_PADRAO } from "@/lib/motor.ts";
import { PRECO } from "@/lib/tipos.ts";
import type { Retorno } from "./conta.ts";

// Tudo aqui é do painel de teste: só administrador chama, e só mexe na clínica em que ele está.

async function admin() {
  const u = await usuarioAtual();
  if (!u?.admin) notFound();
  return u;
}

async function minhaClinica() {
  const u = await admin();
  const [m] = await sql<{ id: string }[]>`select clinica_id as id from membros where usuario_id = ${u.id} order by criado_em desc limit 1`;
  if (!m) redirect("/comecar");
  return { id: m.id, usuario: u };
}

export async function autorizar(_: Retorno, f: FormData): Promise<Retorno> {
  await admin();
  const email = z.email().safeParse(String(f.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { erro: "Confira o e-mail." };
  await sql`insert into autorizados (email, admin) values (${email.data}, ${f.get("admin") === "on"}) on conflict (email) do update set admin = excluded.admin`;
  revalidatePath("/teste");
  return { ok: String(Date.now()) };
}

/** Tira da lista de quem pode entrar e encerra o acesso de quem já tem conta. */
export async function desautorizar(email: string) {
  const u = await admin();
  if (email === u.email) return;
  await sql`delete from autorizados where email = ${email}`;
  await sql`delete from sessoes s using usuarios x where x.id = s.usuario_id and x.email = ${email}`;
  revalidatePath("/teste");
}

export async function criarDemonstracao() {
  await montarDemonstracao(await admin());
  revalidatePath("/", "layout");
  redirect("/inicio");
}

/** Clínica vazia, para passar pelo primeiro acesso de novo. */
export async function comecarDoZero() {
  const u = await admin();
  const [c] = await sql<{ id: string }[]>`insert into clinicas (horario, telefone) values (${json(HORARIO_PADRAO)}, ${u.celular}) returning id`;
  await sql`insert into membros (clinica_id, usuario_id, papel) values (${c.id}, ${u.id}, 'gestao')`;
  revalidatePath("/", "layout");
  redirect("/comecar");
}

/** Endereço e token para colar na Dualhook. Pedir de novo troca os dois, até a Meta mandar o primeiro evento. */
export async function gerarEndereco(): Promise<{ url: string; token: string } | { erro: string }> {
  const { id } = await minhaClinica();
  const chaves = await abrirNumeroOficial(id);
  revalidatePath("/teste");
  if (!chaves) return { erro: "Esta clínica já tem um número. Use Começar do zero e volte aqui." };
  return { url: `${await origem()}/api/whatsapp/${chaves.rota}`, token: chaves.token };
}

export async function abrirClinica(id: string) {
  const u = await admin();
  await sql`update membros set criado_em = now() where clinica_id = ${id} and usuario_id = ${u.id}`;
  revalidatePath("/", "layout");
  redirect("/inicio");
}

export async function verComo(papel: "gestao" | "recepcao") {
  const c = await minhaClinica();
  await sql`update membros set papel = ${papel === "recepcao" ? "recepcao" : "gestao"} where clinica_id = ${c.id} and usuario_id = ${c.usuario.id}`;
  revalidatePath("/", "layout");
  redirect(papel === "recepcao" ? "/recepcao" : "/inicio");
}

/** Dá ao administrador o acesso de agência das clínicas de teste dele e abre a tela. */
export async function verComoAgencia() {
  const u = await admin();
  const [a] = await sql<{ id: string }[]>`insert into agencias (nome, email) values ('Agência Up', ${u.email}) on conflict (email) do update set nome = agencias.nome returning id`;
  await sql`update clinicas set agencia_id = ${a.id}, agencia_ativa = true where agencia_id is null and id in (select clinica_id from membros where usuario_id = ${u.id})`;
  redirect("/agencia");
}

const pagar = async (id: string, produto: keyof typeof PRECO) => {
  const [p] = await sql<{ id: string }[]>`insert into pagamentos (clinica_id, produto, valor, metodo) values (${id}, ${produto}, ${PRECO[produto]}, 'pix') returning id`;
  await confirmar(p.id);
};

const ESTADOS = {
  async gratis(id: string) {
    await sql`delete from pagamentos where clinica_id = ${id}`;
    await sql`delete from diagnosticos where clinica_id = ${id} and tipo = 'completo'`;
    await sql`delete from itens where clinica_id = ${id}`;
    await sql`update clinicas set plano = 'gratis', assinatura = null, assinada_em = null, vale_ate = null, recusada_em = null, cancelamento = null, cartao = null, analisada_em = null, analise_pedida_em = null where id = ${id}`;
  },
  async diagnostico(id: string) {
    await ESTADOS.gratis(id);
    await pagar(id, "diagnostico");
  },
  async acompanhamento(id: string) {
    await sql`update clinicas set cartao = ${json({ bandeira: "Visa", final: "4242", validade: "08/29" })} where id = ${id}`;
    await pagar(id, "acompanhamento");
  },
  async recusada(id: string) {
    await sql`update clinicas set plano = 'acompanhamento', assinatura = 'recusada', recusada_em = now(), assinada_em = coalesce(assinada_em, now()), vale_ate = now(), cartao = ${json({ bandeira: "Visa", final: "0002", validade: "08/29" })} where id = ${id}`;
    await sql`insert into pagamentos (clinica_id, produto, valor, metodo, estado, cartao) values (${id}, 'acompanhamento', ${PRECO.acompanhamento}, 'cartao', 'recusado', ${json({ bandeira: "Visa", final: "0002", validade: "08/29" })})`;
  },
  async pausada(id: string) {
    await ESTADOS.recusada(id);
    await sql`update clinicas set assinatura = 'pausada', recusada_em = now() - interval '4 days' where id = ${id}`;
  },
  async desconectado(id: string, email: string) {
    await sql`update numeros set conectado = false, desconectado_em = now() - interval '3 hours' where clinica_id = ${id} and origem = 'simulado'`;
    await enviar({ para: email, assunto: "O WhatsApp da clínica desconectou", corpo: "As conversas novas pararam de entrar.\nConecte de novo para a próxima análise ler tudo.", link: `${await origem()}/config/whatsapp`, botao: "Conectar de novo" });
    await notificar(id, null, "O WhatsApp da clínica desconectou", "/config/whatsapp");
  },
  conectado: (id: string) => sql`update numeros set conectado = true, aberto_em = now() where clinica_id = ${id}`,
  celular: (id: string) => sql`update numeros set aberto_em = now() - interval '11 days' where clinica_id = ${id} and origem = 'simulado'`,
  async segundo(id: string) {
    const [n] = await sql<{ n: number }[]>`select count(*)::int as n from numeros where clinica_id = ${id}`;
    if (n.n < 2) await sql`insert into numeros (clinica_id, telefone, rotulo, origem, semente, historico_dias, historico, ate) values (${id}, '(98) 3255-1180', 'Recepção', 'simulado', ${`demo-${crypto.randomUUID()}`}, 14, 'recebendo', null)`;
  },
  async parado(id: string) {
    await ESTADOS.gratis(id);
    await sql`delete from diagnosticos where clinica_id = ${id}`;
    await sql`update numeros set historico = 'parado', recebidas = greatest(1, (total * 0.4)::int) where clinica_id = ${id}`;
  },
  async negado(id: string) {
    await ESTADOS.gratis(id);
    await sql`delete from diagnosticos where clinica_id = ${id}`;
    await sql`delete from conversas where clinica_id = ${id}`;
    await sql`update numeros set historico = 'recusado', recebidas = 0, total = 0, sem_historico_em = null, ate = null where clinica_id = ${id}`;
  },
  async lista(id: string) {
    await sql`delete from itens where clinica_id = ${id} and (estado = 'aberto' or feito_em > now() - interval '1 day')`;
    await sql`update clinicas set analise_pedida_em = now() where id = ${id}`;
  },
  async vazia(id: string) {
    await sql`update itens set estado = 'mandado', feito_em = now() where clinica_id = ${id} and estado = 'aberto'`;
  },
} satisfies Record<string, (id: string, email: string) => PromiseLike<unknown>>;
export type Estado = keyof typeof ESTADOS;

/** Põe a clínica atual num estado que no uso normal levaria dias para aparecer. */
export async function forcarEstado(estado: Estado) {
  const { id, usuario } = await minhaClinica();
  if (!Object.hasOwn(ESTADOS, estado)) return;
  // Alguns estados apagam conversas, e as de um número real não voltam.
  if ((await sql`select 1 from numeros where clinica_id = ${id} and origem = 'oficial'`).length) return;
  await ESTADOS[estado](id, usuario.email);
  await trabalhar(id, 0);
  revalidatePath("/", "layout");
}
