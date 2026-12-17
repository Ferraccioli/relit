"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { json, sql } from "@/lib/banco.ts";
import { asaasLigado, CobrancaRecusada, cobrar, conferir, confirmar, type DadosDoCartao, guardarCartao, type Pagamento, type Produto, usarTresMeses } from "@/lib/cobranca.ts";
import { enviar } from "@/lib/correio.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { acessoGestao } from "@/lib/sessao.ts";
import { diaDoMes, horaMarcada } from "@/lib/tempo.ts";

const digitos = (n: number[]) => z.string().refine((v) => n.includes(v.replace(/\D/g, "").length));
const Validade = z
  .string()
  .regex(/^(0[1-9]|1[0-2])\/\d{2}$/)
  .refine((v) => {
    const [mes, ano] = v.split("/").map(Number);
    return new Date(Date.UTC(2000 + ano, mes, 1)) > new Date();
  });
const Cartao = z.object({
  numero: digitos([13, 14, 15, 16, 19]),
  validade: Validade,
  codigo: z.string().regex(/^\d{3,4}$/),
  nome: z.string().trim().min(3).max(80),
  documento: digitos([11, 14]),
  email: z.email(),
  telefone: digitos([10, 11]),
  cep: digitos([8]),
  numeroEndereco: z.string().trim().min(1).max(10),
  complemento: z.string().trim().max(60),
});

/** `campos` lista o que não passou na conferência; `mensagem` vem quando foi o banco que recusou. */
export type Falha = { campos?: string[]; mensagem?: string };

const ip = async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1";

async function comCartao(dados: DadosDoCartao, fazer: (c: DadosDoCartao) => Promise<unknown>): Promise<Falha | null> {
  const d = Cartao.safeParse(dados);
  if (!d.success) return { campos: [...new Set(d.error.issues.map((i) => String(i.path[0])))] };
  try {
    await fazer(d.data);
  } catch (e) {
    if (e instanceof CobrancaRecusada) return { mensagem: e.message };
    throw e;
  }
  return null;
}

const ehProduto = (p: string): p is Produto => p === "diagnostico" || p === "acompanhamento";

function depoisDePagar(clinicaId: string) {
  after(() => trabalhar(clinicaId));
  revalidatePath("/", "layout");
}

export async function pagarComCartao(produto: string, dados: DadosDoCartao) {
  const { clinica } = await acessoGestao();
  if (!ehProduto(produto)) redirect("/planos");
  const falha = await comCartao(dados, async (cartao) => cobrar(clinica, produto, { metodo: "cartao", cartao, ip: await ip() }));
  if (!falha) depoisDePagar(clinica.id);
  return falha;
}

export async function trocarCartao(dados: DadosDoCartao) {
  const { clinica } = await acessoGestao();
  const falha = await comCartao(dados, async (c) => guardarCartao(clinica.id, c, await ip()));
  if (!falha) revalidatePath("/", "layout");
  return falha;
}

/** Gera o Pix ou o boleto. Uma cobrança ainda aberta do mesmo produto é reaproveitada. */
export async function gerarCobranca(produto: string, metodo: "pix" | "boleto", titular?: { documento: string; email: string }): Promise<{ pagamento?: Pagamento; erro?: string }> {
  const { clinica, usuario } = await acessoGestao();
  if (!ehProduto(produto) || !["pix", "boleto"].includes(metodo)) redirect("/planos");
  const [aberta] = await sql<Pagamento[]>`
    select * from pagamentos where clinica_id = ${clinica.id} and produto = ${produto} and metodo = ${metodo} and estado = 'pendente' and vence_em > now() + interval '1 minute' order by criado_em desc limit 1`;
  if (aberta) return { pagamento: aberta };
  const documento = titular?.documento || clinica.cnpj;
  const email = titular?.email || usuario.email;
  if (metodo === "boleto" && (!digitos([11, 14]).safeParse(documento).success || !z.email().safeParse(email).success)) return { erro: "Confira o CNPJ e o e-mail." };
  try {
    const pagamento = await cobrar(clinica, produto, { metodo, titular: { nome: clinica.nome, documento, email } });
    if (pagamento.boleto) await enviar({ para: email, assunto: "Seu boleto do Relit", corpo: `Linha digitável: ${pagamento.boleto.linha}\nVence em ${diaDoMes(pagamento.vence_em!)}.`, link: pagamento.boleto.url ?? undefined, botao: "Abrir boleto" });
    return { pagamento };
  } catch (e) {
    if (e instanceof CobrancaRecusada) return { erro: e.message };
    throw e;
  }
}

export async function conferirPagamento(id: string) {
  const { clinica } = await acessoGestao();
  const estado = await conferir(clinica.id, id);
  if (estado === "pago") depoisDePagar(clinica.id);
  return estado;
}

/** Só no modo encenado: faz o papel do banco e dá o boleto como pago. */
export async function pagarBoletoDeTeste(id: string) {
  const { clinica } = await acessoGestao();
  if (asaasLigado()) return;
  const [p] = await sql`select 1 from pagamentos where id = ${id} and clinica_id = ${clinica.id} and metodo = 'boleto'`;
  if (p) await confirmar(id);
  depoisDePagar(clinica.id);
}

/** Começa o acompanhamento com os três meses que o diagnóstico pago cobre. */
export async function comecarAcompanhamento() {
  const { clinica } = await acessoGestao();
  if (!(await usarTresMeses(clinica.id))) redirect("/planos");
  depoisDePagar(clinica.id);
  redirect("/inicio");
}

export async function cancelarAssinatura(razao: string, texto: string) {
  const { clinica } = await acessoGestao();
  if (clinica.plano !== "acompanhamento") return;
  await sql`update clinicas set assinatura = 'cancelada', cancelamento = ${json({ razao: razao.slice(0, 60), texto: texto.slice(0, 1000), em: new Date().toISOString() })} where id = ${clinica.id}`;
  revalidatePath("/", "layout");
}

export async function manterPlano() {
  const { clinica } = await acessoGestao();
  await sql`update clinicas set assinatura = 'ativa', cancelamento = null where id = ${clinica.id} and assinatura = 'cancelada' and vale_ate > now()`;
  revalidatePath("/", "layout");
}

/** Marca a conversa de 45 minutos. Devolve falso se alguém pegou o horário antes. */
export async function marcarEspecialista(inicio: string) {
  const { clinica, usuario } = await acessoGestao();
  const hora = new Date(inicio);
  if (clinica.plano === "gratis" || Number.isNaN(hora.getTime())) return false;
  const ok = await sql.begin(async (t) => {
    const [livre] = await t`select 1 from horas_especialista where inicio = ${hora} and inicio > now() and (clinica_id is null or clinica_id = ${clinica.id}) for update`;
    if (!livre) return false;
    await t`update horas_especialista set clinica_id = null, marcada_em = null where clinica_id = ${clinica.id}`;
    await t`update horas_especialista set clinica_id = ${clinica.id}, marcada_em = now() where inicio = ${hora}`;
    return true;
  });
  if (ok) {
    const quando = horaMarcada(hora);
    await enviar({ para: usuario.email, assunto: "Conversa com especialista marcada", corpo: `Sua conversa de 45 minutos ficou para ${quando}.\nO link da chamada chega neste e-mail antes do horário.` });
    const admins = await sql<{ email: string }[]>`select email from autorizados where admin`;
    for (const a of admins) await enviar({ para: a.email, assunto: `Conversa marcada: ${clinica.nome}`, corpo: `${usuario.nome} (${usuario.email}) marcou a conversa de 45 minutos para ${quando}. Envie o link da chamada.` });
  }
  revalidatePath("/diagnostico");
  return ok;
}
