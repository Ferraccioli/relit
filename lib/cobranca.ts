import "server-only";
import { randomInt } from "node:crypto";
import { json, sql } from "./banco.ts";
import { soDocumento } from "./nomes.ts";
import { lerClinica, pedirDiagnostico } from "./sincronia.ts";
import { DIA, chaveDia, instante, partes } from "./tempo.ts";
import { type Cartao, type Clinica, DIAS_ATE_PAUSAR, PRECO } from "./tipos.ts";

export type Produto = keyof typeof PRECO;
export type Pagamento = {
  id: string;
  clinica_id: string;
  produto: Produto | "gratis";
  /** numeric(10,2): o driver devolve como texto. */
  valor: string;
  metodo: "pix" | "cartao" | "boleto" | "credito" | null;
  estado: "pendente" | "pago" | "recusado" | "vencido";
  asaas_id: string | null;
  pix: { codigo: string; imagem: string | null } | null;
  boleto: { linha: string; url: string | null; para: string } | null;
  cartao: Cartao | null;
  criado_em: Date;
  vence_em: Date | null;
  pago_em: Date | null;
};
export type DadosDoCartao = { numero: string; validade: string; codigo: string; nome: string; documento: string; email: string; telefone: string; cep: string; numeroEndereco: string; complemento: string };
export type Titular = { nome: string; documento: string; email: string };

/** Sem a chave do Asaas de teste, a cobrança é encenada aqui: o Pix confirma sozinho, cartão com final 0002 é recusado. */
export const asaasLigado = () => !!process.env.ASAAS_API_KEY;
const BASE = process.env.ASAAS_URL ?? "https://api-sandbox.asaas.com/v3";
const SEGUNDOS_DO_PIX = 12;

const digitos = (s: string) => s.replace(/\D/g, "");

export class CobrancaRecusada extends Error {}

async function asaas<T>(caminho: string, corpo?: unknown): Promise<T> {
  const r = await fetch(`${BASE}${caminho}`, {
    method: corpo ? "POST" : "GET",
    headers: { access_token: process.env.ASAAS_API_KEY!, "content-type": "application/json", "user-agent": "relit" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = (await r.json().catch(() => ({}))) as T & { errors?: { description: string }[] };
  if (!r.ok) throw new CobrancaRecusada(dados.errors?.[0]?.description ?? "O pagamento não passou. Tente de novo.");
  return dados;
}

const cliente = async (t: Titular) => (await asaas<{ id: string }>("/customers", { name: t.nome, cpfCnpj: soDocumento(t.documento), email: t.email, notificationDisabled: true })).id;

export function bandeira(numero: string) {
  const n = digitos(numero);
  if (/^4/.test(n)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(n)) return "Mastercard";
  if (/^3[47]/.test(n)) return "Amex";
  if (/^(4011|4312|4389|5041|5067|509|6277|6362|6363|650|651|655)/.test(n)) return "Elo";
  return "Cartão";
}

const resumoDoCartao = (c: DadosDoCartao): Cartao => ({ final: digitos(c.numero).slice(-4), bandeira: bandeira(c.numero), validade: c.validade });

function cartaoNoAsaas(c: DadosDoCartao) {
  const [mes, ano] = c.validade.split("/");
  return {
    creditCard: { holderName: c.nome, number: digitos(c.numero), expiryMonth: mes, expiryYear: `20${ano}`, ccv: c.codigo },
    creditCardHolderInfo: { name: c.nome, email: c.email, cpfCnpj: soDocumento(c.documento), postalCode: digitos(c.cep), addressNumber: c.numeroEndereco, addressComplement: c.complemento || undefined, phone: digitos(c.telefone) },
  };
}

/** Troca o cartão das próximas cobranças sem cobrar nada agora. */
export async function guardarCartao(clinicaId: string, c: DadosDoCartao, ip: string) {
  const guardado = resumoDoCartao(c);
  if (asaasLigado()) guardado.token = (await asaas<{ creditCardToken: string }>("/creditCard/tokenizeCreditCard", { customer: await cliente(c), remoteIp: ip, ...cartaoNoAsaas(c) })).creditCardToken;
  await sql`update clinicas set cartao = ${json(guardado)} where id = ${clinicaId}`;
}

/** Cria a cobrança no meio escolhido. Cartão volta já pago ou lança `CobrancaRecusada`. Do cartão só ficam bandeira, final e validade. */
export async function cobrar(clinica: Clinica, produto: Produto, meio: { metodo: "pix" | "boleto"; titular: Titular } | { metodo: "cartao"; cartao: DadosDoCartao; ip: string }) {
  const valor = PRECO[produto];
  const descricao = produto === "diagnostico" ? "Relit: diagnóstico completo" : "Relit: acompanhamento";
  const agora = new Date();

  if (meio.metodo === "cartao") {
    const c = meio.cartao;
    const guardado = resumoDoCartao(c);
    let asaasId: string | null = null;
    if (asaasLigado()) {
      const p = await asaas<{ id: string; creditCard?: { creditCardToken?: string } }>("/payments", {
        customer: await cliente(c), billingType: "CREDIT_CARD", value: valor, dueDate: chaveDia(agora), description: descricao, remoteIp: meio.ip,
        ...cartaoNoAsaas(c),
      });
      asaasId = p.id;
      guardado.token = p.creditCard?.creditCardToken;
    } else if (guardado.final === "0002") {
      throw new CobrancaRecusada("O banco recusou este cartão. Confira os dados ou use outro.");
    }
    const [p] = await sql<Pagamento[]>`
      insert into pagamentos (clinica_id, produto, valor, metodo, asaas_id, cartao) values (${clinica.id}, ${produto}, ${valor}, 'cartao', ${asaasId}, ${json({ ...guardado, token: undefined })}) returning *`;
    await sql`update clinicas set cartao = ${json(guardado)} where id = ${clinica.id}`;
    await confirmar(p.id);
    return p;
  }

  const t = meio.titular;
  const vence = meio.metodo === "pix" ? new Date(agora.getTime() + 30 * 60_000) : new Date(agora.getTime() + 3 * DIA);
  let asaasId: string | null = null;
  let pix: Pagamento["pix"] = null;
  let boleto: Pagamento["boleto"] = null;
  if (asaasLigado()) {
    const p = await asaas<{ id: string; bankSlipUrl: string | null }>("/payments", { customer: await cliente(t), billingType: meio.metodo === "pix" ? "PIX" : "BOLETO", value: valor, dueDate: chaveDia(vence), description: descricao });
    asaasId = p.id;
    if (meio.metodo === "pix") {
      const q = await asaas<{ encodedImage: string; payload: string }>(`/payments/${p.id}/pixQrCode`);
      pix = { codigo: q.payload, imagem: `data:image/png;base64,${q.encodedImage}` };
    } else {
      const l = await asaas<{ identificationField: string }>(`/payments/${p.id}/identificationField`);
      boleto = { linha: l.identificationField, url: p.bankSlipUrl, para: t.email };
    }
  } else if (meio.metodo === "pix") {
    pix = { codigo: `TESTE-RELIT-PIX-${randomInt(1e9).toString(36).toUpperCase()}`, imagem: null };
  } else {
    boleto = { linha: `00000.00000 00000.000000 00000.000000 0 ${String(valor * 100).padStart(14, "0")}`, url: null, para: t.email };
  }
  const [p] = await sql<Pagamento[]>`
    insert into pagamentos (clinica_id, produto, valor, metodo, asaas_id, pix, boleto, vence_em)
    values (${clinica.id}, ${produto}, ${valor}, ${meio.metodo}, ${asaasId}, ${pix ? json(pix) : null}, ${boleto ? json(boleto) : null}, ${vence}) returning *`;
  return p;
}

/** Situação da cobrança agora. O Pix encenado confirma sozinho depois de alguns segundos. */
export async function conferir(clinicaId: string, pagamentoId: string) {
  const [p] = await sql<Pagamento[]>`select * from pagamentos where id = ${pagamentoId} and clinica_id = ${clinicaId}`;
  if (!p || p.estado !== "pendente") return p?.estado ?? "vencido";
  if (p.asaas_id) {
    const r = await asaas<{ status: string }>(`/payments/${p.asaas_id}`);
    if (/^(RECEIVED|CONFIRMED)/.test(r.status)) return confirmar(p.id);
  } else if (p.metodo === "pix" && Date.now() - p.criado_em.getTime() > SEGUNDOS_DO_PIX * 1000) return confirmar(p.id);
  if (p.vence_em && p.vence_em < new Date()) {
    await sql`update pagamentos set estado = 'vencido' where id = ${p.id}`;
    return "vencido" as const;
  }
  return "pendente" as const;
}

/** Marca como pago e libera o produto. Chamar de novo na mesma cobrança não faz nada. */
export async function confirmar(pagamentoId: string) {
  const [p] = await sql<Pagamento[]>`update pagamentos set estado = 'pago', pago_em = now() where id = ${pagamentoId} and estado <> 'pago' returning *`;
  if (p?.produto === "diagnostico") await liberarDiagnostico(p.clinica_id);
  if (p?.produto === "acompanhamento") await liberarAcompanhamento(p.clinica_id, 1);
  return "pago" as const;
}

async function liberarDiagnostico(clinicaId: string) {
  await sql`update clinicas set plano = 'diagnostico' where id = ${clinicaId} and plano = 'gratis'`;
  const [existe] = await sql`select 1 from diagnosticos where clinica_id = ${clinicaId} and tipo = 'completo'`;
  if (!existe) await pedirDiagnostico(clinicaId, "completo");
}

/** Soma meses ao acompanhamento e pede a primeira análise. Reativar depois de pausa conta a partir de hoje. */
export async function liberarAcompanhamento(clinicaId: string, meses: number) {
  const c = await lerClinica(clinicaId);
  const agora = new Date();
  const base = c.vale_ate && c.vale_ate > agora ? c.vale_ate : agora;
  await sql`update clinicas set plano = 'acompanhamento', assinatura = 'ativa', assinada_em = coalesce(assinada_em, ${agora}), vale_ate = ${somarMeses(base, meses)}, recusada_em = null, cancelamento = null,
    analise_pedida_em = case when analisada_em is null then ${agora} else analise_pedida_em end where id = ${clinicaId}`;
  await liberarDiagnostico(clinicaId);
}

/** Mesmo dia em outro mês; 31 vira o último dia dos meses mais curtos. */
export function somarMeses(d: Date, meses: number) {
  const p = partes(d);
  const ultimo = partes(instante(p.ano, p.mes + meses + 1, 0)).dia;
  return instante(p.ano, p.mes + meses, Math.min(p.dia, ultimo), p.minuto);
}

/** Quem pagou o diagnóstico completo ganha o primeiro mês de acompanhamento, uma vez só. */
export async function temMesGratis(clinicaId: string) {
  const [x] = await sql<{ tem: boolean }[]>`
    select exists (select 1 from pagamentos where clinica_id = ${clinicaId} and produto = 'diagnostico' and estado = 'pago')
      and not exists (select 1 from pagamentos where clinica_id = ${clinicaId} and produto = 'acompanhamento' and estado = 'pago') as tem`;
  return x.tem;
}

export async function usarMesGratis(clinicaId: string) {
  if (!(await temMesGratis(clinicaId))) return false;
  await sql`insert into pagamentos (clinica_id, produto, valor, metodo, estado, pago_em) values (${clinicaId}, 'acompanhamento', 0, 'credito', 'pago', now())`;
  await liberarAcompanhamento(clinicaId, 1);
  return true;
}

/**
 * Anda o relógio da assinatura: cobra o cartão no vencimento, marca a recusa, pausa três dias depois
 * e devolve o plano anterior quando a assinatura cancelada chega ao fim.
 */
export async function girarAssinatura(c: Clinica) {
  if (c.plano !== "acompanhamento") return c;
  const agora = new Date();
  if (c.assinatura === "recusada" && c.recusada_em && agora.getTime() - c.recusada_em.getTime() > DIAS_ATE_PAUSAR * DIA) {
    await sql`update clinicas set assinatura = 'pausada' where id = ${c.id}`;
  } else if (c.vale_ate && c.vale_ate < agora && c.assinatura === "cancelada") {
    await sql`update clinicas set assinatura = null, plano = case when exists (select 1 from pagamentos where clinica_id = ${c.id} and produto = 'diagnostico' and estado = 'pago') then 'diagnostico' else 'gratis' end where id = ${c.id}`;
  } else if (c.vale_ate && c.vale_ate < agora && c.assinatura === "ativa") {
    const passou = await cobrarCartaoGuardado(c);
    if (!passou) await sql`update clinicas set assinatura = 'recusada', recusada_em = now() where id = ${c.id}`;
  } else return c;
  return lerClinica(c.id);
}

async function cobrarCartaoGuardado(c: Clinica) {
  const limpo = c.cartao && { final: c.cartao.final, bandeira: c.cartao.bandeira, validade: c.cartao.validade };
  const gravar = async (estado: "pendente" | "recusado", asaasId: string | null) =>
    (await sql<{ id: string }[]>`insert into pagamentos (clinica_id, produto, valor, metodo, estado, asaas_id, cartao) values (${c.id}, 'acompanhamento', ${PRECO.acompanhamento}, ${c.cartao ? "cartao" : null}, ${estado}, ${asaasId}, ${limpo ? json(limpo) : null}) returning id`)[0].id;
  if (!c.cartao || c.cartao.final === "0002" || (asaasLigado() && !c.cartao.token)) {
    await gravar("recusado", null);
    return false;
  }
  let asaasId: string | null = null;
  if (asaasLigado()) {
    const [g] = await sql<{ nome: string; email: string }[]>`select u.nome, u.email from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${c.id} and m.papel = 'gestao' order by m.criado_em limit 1`;
    try {
      asaasId = (await asaas<{ id: string }>("/payments", { customer: await cliente({ ...g, documento: c.cnpj }), billingType: "CREDIT_CARD", creditCardToken: c.cartao.token, value: PRECO.acompanhamento, dueDate: chaveDia(new Date()), description: "Relit: acompanhamento" })).id;
    } catch {
      await gravar("recusado", null);
      return false;
    }
  }
  await confirmar(await gravar("pendente", asaasId));
  return true;
}

export const faturas = (clinicaId: string) => sql<Pagamento[]>`select * from pagamentos where clinica_id = ${clinicaId} and (estado in ('pago', 'recusado') or metodo = 'boleto') order by criado_em desc limit 24`;
