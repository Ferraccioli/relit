"use server";
import { cookies } from "next/headers";
import { randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { json, sql } from "@/lib/banco.ts";
import { enviar, origem } from "@/lib/correio.ts";
import { type ConversaEnviada, numeroDeArquivo, receberArquivo } from "@/lib/entrada.ts";
import { servicosIniciais } from "@/lib/especialidades.ts";
import { HORARIO_PADRAO, cirurgiaPadrao, ehCirurgia, taxaPadrao } from "@/lib/motor.ts";
import { cnpjValido, mascaraCnpj } from "@/lib/nomes.ts";
import { trabalhar } from "@/lib/rotina.ts";
import { novoToken, resumo } from "@/lib/senha.ts";
import { agenciaDa } from "@/lib/agencia.ts";
import { acesso, type Acesso, fecharSessao, usuarioAtual } from "@/lib/sessao.ts";
import { esquecerProntas } from "@/lib/sincronia.ts";
import type { Agencia, Numero, TipoAviso } from "@/lib/tipos.ts";
import type { Retorno } from "./conta.ts";

const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Faixa = z.object({ ligado: z.boolean(), abre: Hora, fecha: Hora }).refine((f) => !f.ligado || f.abre < f.fecha);
const Horario = z.array(Faixa).length(7);
const Servicos = z
  .array(z.object({ id: z.uuid().optional(), nome: z.string().trim().min(1).max(80), preco: z.number().int().min(1).max(9_999_999), taxa: z.number().int().min(1).max(10), cirurgia: z.number().int().min(1).max(10).nullable() }))
  .min(1)
  .max(30)
  // A segunda taxa só existe na cirurgia.
  .transform((l) => l.map((s) => ({ ...s, cirurgia: ehCirurgia(s.nome) ? s.cirurgia : null })))
  .refine((l) => l.every((s) => !ehCirurgia(s.nome) || s.cirurgia !== null));
const Sobre = z.object({ nome: z.string().trim().min(1, "Escreva o nome da clínica.").max(80), cnpj: z.string().max(20).transform(mascaraCnpj).refine((v) => !v || cnpjValido(v), "Confira o CNPJ."), especialidade: z.string().trim().min(1).max(60) });

/** Grava os dados da clínica. O banco recusa o CNPJ que já é de outra, e aí volta o texto para mostrar. */
async function semRepetirCnpj(gravar: () => Promise<unknown>): Promise<string | null> {
  try {
    await gravar();
    return null;
  } catch (e) {
    if ((e as { constraint_name?: string }).constraint_name !== "clinicas_cnpj") throw e;
    return "Este CNPJ já tem conta. Entre com o e-mail dela ou peça um convite.";
  }
}

async function gestao(): Promise<Acesso> {
  const a = await acesso();
  if (a.papel !== "gestao") redirect("/recepcao");
  return a;
}

async function gravarServicos(clinicaId: string, servicos: z.infer<typeof Servicos>) {
  await sql.begin(async (t) => {
    const antes = await t<{ nome: string; preco: number }[]>`select nome, preco from servicos where clinica_id = ${clinicaId} order by ordem`;
    const ids = servicos.flatMap((s) => (s.id ? [s.id] : []));
    await t`delete from servicos where clinica_id = ${clinicaId} and id <> all(${ids}::uuid[])`;
    for (const [ordem, s] of servicos.entries()) {
      if (s.id) await t`update servicos set nome = ${s.nome}, preco = ${s.preco}, taxa = ${s.taxa}, cirurgia = ${s.cirurgia}, ordem = ${ordem} where id = ${s.id} and clinica_id = ${clinicaId}`;
      else await t`insert into servicos (clinica_id, nome, preco, taxa, cirurgia, ordem) values (${clinicaId}, ${s.nome}, ${s.preco}, ${s.taxa}, ${s.cirurgia}, ${ordem})`;
    }
    const iguais = antes.length === servicos.length && antes.every((a, i) => a.nome === servicos[i].nome && a.preco === servicos[i].preco);
    if (!iguais) await esquecerProntas(t, clinicaId);
  });
}

/** Grava um passo do primeiro acesso. O primeiro cria a clínica, já com horário, serviços e preços de partida. Devolve o erro para mostrar, se houver. */
export async function salvarPasso(passo: 0 | 1, dados: unknown): Promise<string | null> {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  const [m] = await sql<{ clinica_id: string; especialidade: string }[]>`select m.clinica_id, c.especialidade from membros m join clinicas c on c.id = m.clinica_id where m.usuario_id = ${u.id} and m.papel = 'gestao' order by m.criado_em desc limit 1`;
  if (passo === 0) {
    const d = Sobre.extend({ cidade: z.string().trim().max(80) }).safeParse(dados);
    if (!d.success) return d.error.issues[0].message;
    if (!d.data.cnpj) return "Escreva o CNPJ da clínica.";
    let clinicaId = m?.clinica_id;
    const repetido = await semRepetirCnpj(async () => {
      if (m) return sql`update clinicas set ${sql(d.data)}, passo = greatest(passo, 1) where id = ${m.clinica_id}`;
      const [c] = await sql<{ id: string }[]>`insert into clinicas ${sql({ ...d.data, telefone: u.celular, horario: json(HORARIO_PADRAO), passo: 1 })} returning id`;
      clinicaId = c.id;
    });
    if (repetido) return repetido;
    if (!m) {
      await sql`insert into membros (clinica_id, usuario_id, papel) values (${clinicaId}, ${u.id}, 'gestao')`;
      // Veio pelo convite de uma agência: ela passa a ver os números. A clínica desliga em Equipe quando quiser.
      const jarra = await cookies();
      const agencia = jarra.get("relit_agencia")?.value;
      if (agencia && /^[0-9a-f-]{36}$/.test(agencia)) await sql`update clinicas set agencia_id = a.id, agencia_ativa = true from agencias a where a.id = ${agencia} and clinicas.id = ${clinicaId}`;
      jarra.delete("relit_agencia");
    }
    const [tem] = await sql`select 1 from servicos where clinica_id = ${clinicaId} limit 1`;
    if (!tem || m?.especialidade !== d.data.especialidade) await gravarServicos(clinicaId, servicosIniciais(d.data.especialidade).map((s) => ({ ...s, taxa: taxaPadrao(s.nome), cirurgia: cirurgiaPadrao(s.nome) })));
    return null;
  }
  if (!m) return "Comece pelos dados da clínica.";
  await sql`update clinicas set passo = greatest(passo, 2) where id = ${m.clinica_id}`;
  return null;
}

/** Conecta o número de demonstração: a clínica passa a receber conversas fictícias, com 30 dias de histórico. */
export async function conectarSimulado() {
  const { clinica } = await gestao();
  const [ja] = await sql`select 1 from numeros where clinica_id = ${clinica.id}`;
  if (!ja) {
    const telefone = clinica.telefone || `(98) 98100-${randomInt(1000, 9999)}`;
    await sql`insert into numeros (clinica_id, telefone, origem, semente) values (${clinica.id}, ${telefone}, 'simulado', ${randomUUID()})`;
  }
  await sql`update clinicas set passo = 5 where id = ${clinica.id}`;
  after(() => trabalhar(clinica.id));
}

const Enviada: z.ZodType<ConversaEnviada> = z.object({
  contato: z.string().min(1).max(120),
  mensagens: z.array(z.object({ de: z.enum(["contato", "clinica"]), em: z.number(), texto: z.string().max(5000), automatica: z.boolean().optional() })).min(1).max(5000),
});

/** Recebe um bloco de conversas lidas do arquivo exportado. O último bloco dispara a análise. */
export async function enviarConversas(bloco: unknown, { primeiro, ultimo, total }: { primeiro: boolean; ultimo: boolean; total: number }) {
  const { clinica } = await gestao();
  const d = z.array(Enviada).max(200).safeParse(bloco);
  if (!d.success) return "Não deu para ler este arquivo. Exporte de novo e envie o .zip.";
  let [n] = await sql<Numero[]>`select * from numeros where clinica_id = ${clinica.id} and origem = 'arquivo' limit 1`;
  if (primeiro || !n) {
    n = await numeroDeArquivo(clinica.id);
    await sql`update numeros set total = ${total} where id = ${n.id}`;
  }
  await receberArquivo(n, d.data);
  await sql`update numeros set recebidas = least(total, recebidas + ${d.data.length}) where id = ${n.id}`;
  if (ultimo) {
    await sql`update numeros set historico = 'completo', ate = now() where id = ${n.id}`;
    await sql`update clinicas set passo = 5, sincronizada_em = null where id = ${clinica.id}`;
    after(() => trabalhar(clinica.id));
  }
  return null;
}

/** Histórico parado: volta a pedir de onde parou. */
export async function tentarHistorico() {
  const { clinica } = await gestao();
  await sql`update numeros set historico = 'recebendo' where clinica_id = ${clinica.id} and historico = 'parado'`;
  after(() => trabalhar(clinica.id));
  revalidatePath("/inicio");
}

/** Diagnóstico que falhou na leitura: tenta de novo o que ficou sem ler. */
export async function tentarLeitura() {
  const { clinica } = await gestao();
  await sql`update diagnosticos set erro = null where clinica_id = ${clinica.id} and pronto_em is null`;
  after(() => trabalhar(clinica.id));
  revalidatePath("/inicio");
}

/** Histórico recusado no celular: apaga o número e volta ao código. */
export async function conectarOutraVez() {
  const { clinica } = await gestao();
  // O endereço que a Meta usa continua valendo: a clínica refaz a conexão na Dualhook e o histórico volta por ele.
  const [oficial] = await sql`update numeros set historico = 'recebendo' where clinica_id = ${clinica.id} and origem = 'oficial' and historico = 'recusado' returning id`;
  if (oficial) redirect("/inicio");
  await sql`delete from numeros where clinica_id = ${clinica.id} and historico = 'recusado'`;
  await sql`update clinicas set passo = 2 where id = ${clinica.id}`;
  redirect("/comecar");
}

export async function seguirSemHistorico() {
  const { clinica } = await gestao();
  await sql`update numeros set sem_historico_em = now(), ate = now() where clinica_id = ${clinica.id} and historico = 'recusado' and sem_historico_em is null`;
  revalidatePath("/inicio");
}

export async function desconectar(numeroId: string) {
  const { clinica } = await gestao();
  await sql`update numeros set conectado = false, desconectado_em = now() where id = ${numeroId} and clinica_id = ${clinica.id}`;
  revalidatePath("/", "layout");
}

/** Liga o número de novo. O que chegou enquanto estava fora entra na próxima sincronização. */
export async function reconectar(numeroId: string) {
  const { clinica } = await gestao();
  await sql`update numeros set conectado = true, aberto_em = now() where id = ${numeroId} and clinica_id = ${clinica.id} and (origem <> 'oficial' or telefone_id is not null)`;
  after(() => trabalhar(clinica.id, 0));
  revalidatePath("/", "layout");
}

export async function salvarClinica(_: Retorno, f: FormData): Promise<Retorno> {
  const { clinica } = await gestao();
  const d = Sobre.extend({ endereco: z.string().trim().max(200) }).safeParse(Object.fromEntries(f));
  if (!d.success) return { erro: d.error.issues[0].message };
  if (!d.data.cnpj && clinica.cnpj) return { erro: "Escreva o CNPJ da clínica." };
  const repetido = await semRepetirCnpj(() => sql`update clinicas set ${sql(d.data)}, telefone = ${String(f.get("telefone") ?? "").slice(0, 20)} where id = ${clinica.id}`);
  if (repetido) return { erro: repetido };
  revalidatePath("/", "layout");
  return { ok: String(Date.now()) };
}

export async function trocarLogo(logo: string) {
  const { clinica } = await gestao();
  if (!/^data:image\/(webp|png|jpeg);base64,/.test(logo) || logo.length > 200_000) return;
  await sql`update clinicas set logo = ${logo} where id = ${clinica.id}`;
  revalidatePath("/", "layout");
}

/** Apaga a clínica e tudo dela. Quem só trabalhava nela também perde a conta. */
export async function apagarClinica() {
  const { clinica, usuario } = await gestao();
  const pessoas = await sql<{ id: string }[]>`select usuario_id as id from membros where clinica_id = ${clinica.id}`;
  await sql`delete from clinicas where id = ${clinica.id}`;
  await sql`delete from usuarios u where u.id = any(${pessoas.map((p) => p.id)}::uuid[]) and not exists (select 1 from membros m where m.usuario_id = u.id) and not exists (select 1 from autorizados a where a.email = u.email and a.admin)`;
  await enviar({ para: usuario.email, assunto: "Conta apagada", corpo: `Apagamos a conta da ${clinica.nome} e tudo o que o Relit guardava dela.` });
  if (!usuario.admin) await fecharSessao();
}

export async function salvarHorario(dados: unknown): Promise<string | null> {
  const { clinica } = await gestao();
  const d = z.object({ horario: Horario, especiais: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.union([z.enum(["normal", "ate12", "fechado"]), z.object({ abre: Hora, fecha: Hora }).refine((f) => f.abre < f.fecha)])), janela: z.number().int().min(5).max(240), prazo: z.number().int().min(1).max(10), servicos: Servicos }).safeParse(dados);
  if (!d.success) return d.error.issues.some((i) => i.path[0] === "servicos") ? "Coloque nome, preço e quantos marcam em cada serviço. Na cirurgia, também quantas avaliações viram cirurgia." : "Confira os horários: a hora de fechar vem depois da de abrir.";
  await sql`update clinicas set horario = ${json(d.data.horario)}, especiais = ${json(d.data.especiais)}, janela_min = ${d.data.janela}, prazo_dias = ${d.data.prazo} where id = ${clinica.id}`;
  await gravarServicos(clinica.id, d.data.servicos);
  revalidatePath("/", "layout");
  return null;
}

export async function salvarAviso(tipo: TipoAviso, canal: "email" | "tela", ligado: boolean) {
  const { clinica } = await gestao();
  if (!(tipo in clinica.avisos) || !["email", "tela"].includes(canal)) return;
  await sql`update clinicas set avisos = jsonb_set(avisos, ${[tipo, canal]}, ${json(!!ligado)}) where id = ${clinica.id}`;
  revalidatePath("/config/avisos");
}

const Lembrete = z.object({ ligado: z.boolean(), dias: z.number().int().min(1).max(10), conversas: z.number().int().min(1).max(500), para: z.enum(["todos", "gestao", "recepcao"]) });

export async function salvarLembrete(dados: unknown) {
  const { clinica } = await gestao();
  const d = Lembrete.safeParse(dados);
  if (!d.success) return;
  await sql`update clinicas set lembrete = ${json(d.data)} where id = ${clinica.id}`;
  revalidatePath("/", "layout");
}

const Papel = z.enum(["gestao", "recepcao"]);

export async function convidar(_: Retorno, f: FormData): Promise<Retorno> {
  const { clinica, usuario } = await gestao();
  const email = z.email().safeParse(String(f.get("email") ?? "").trim().toLowerCase());
  const papel = Papel.safeParse(f.get("papel"));
  if (!email.success || !papel.success) return { erro: "Confira o e-mail." };
  const [ja] = await sql`select 1 from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${clinica.id} and u.email = ${email.data}`;
  if (ja) return { erro: "Esta pessoa já está na equipe." };
  await mandarConvite(clinica, usuario, email.data, papel.data);
  revalidatePath("/config/equipe");
  return { ok: String(Date.now()) };
}

async function mandarConvite(clinica: Acesso["clinica"], usuario: Acesso["usuario"], email: string, papel: "gestao" | "recepcao") {
  const token = novoToken();
  await sql`delete from links where clinica_id = ${clinica.id} and tipo = 'convite' and email = ${email}`;
  await sql`insert into links (token_hash, tipo, email, usuario_id, clinica_id, papel, expira_em) values (${resumo(token)}, 'convite', ${email}, ${usuario.id}, ${clinica.id}, ${papel}, now() + interval '7 days')`;
  await enviar({ para: email, assunto: `${usuario.nome} te convidou para a ${clinica.nome}`, corpo: `${usuario.nome} te convidou para a equipe da ${clinica.nome} no Relit.\nO convite vale por 7 dias.`, link: `${await origem()}/convite/${token}`, botao: "Entrar na equipe" });
}

export async function reenviarConvite(email: string) {
  const { clinica, usuario } = await gestao();
  const [l] = await sql<{ papel: "gestao" | "recepcao" }[]>`select papel from links where clinica_id = ${clinica.id} and tipo = 'convite' and email = ${email} and usado_em is null`;
  if (l) await mandarConvite(clinica, usuario, email, l.papel);
  revalidatePath("/config/equipe");
}

/** Muda o acesso de alguém da equipe ou de um convite aberto. Ninguém muda o próprio acesso, para a clínica nunca ficar sem gestão. */
export async function mudarPapel(email: string, papel: string) {
  const { clinica, usuario } = await gestao();
  const p = Papel.safeParse(papel);
  if (!p.success || email === usuario.email) return;
  await sql`update membros m set papel = ${p.data} from usuarios u where u.id = m.usuario_id and m.clinica_id = ${clinica.id} and u.email = ${email}`;
  await sql`update links set papel = ${p.data} where clinica_id = ${clinica.id} and tipo = 'convite' and email = ${email} and usado_em is null`;
  revalidatePath("/config/equipe");
}

export async function tirarDaEquipe(email: string) {
  const { clinica, usuario } = await gestao();
  if (email === usuario.email) return;
  await sql`delete from membros m using usuarios u where u.id = m.usuario_id and m.clinica_id = ${clinica.id} and u.email = ${email}`;
  await sql`delete from links where clinica_id = ${clinica.id} and tipo = 'convite' and email = ${email}`;
  revalidatePath("/config/equipe");
}

export async function ligarAgencia(ligado: boolean) {
  const { clinica } = await gestao();
  await sql`update clinicas set agencia_ativa = ${!!ligado} where id = ${clinica.id}`;
  revalidatePath("/config/equipe");
}

/** Anota que a clínica quer algo que ainda não está à venda. */
export async function registrarInteresse(tipo: "assistente" | "sob-medida" | "numero") {
  const { clinica, usuario } = await gestao();
  if (!["assistente", "sob-medida", "numero"].includes(tipo)) return;
  await sql`insert into interesses (clinica_id, usuario_id, tipo) values (${clinica.id}, ${usuario.id}, ${tipo})`;
}

/** Liga a clínica a uma agência, que passa a ver os números dela. Uma agência é um e-mail e pode ter várias clínicas. */
export async function chamarAgencia(_: Retorno, f: FormData): Promise<Retorno> {
  const { clinica, usuario } = await gestao();
  const nome = String(f.get("nome") ?? "").trim().slice(0, 80);
  const email = z.email().safeParse(String(f.get("email") ?? "").trim().toLowerCase());
  if (!nome) return { campo: "nome", erro: "Escreva o nome da agência." };
  if (!email.success) return { campo: "email", erro: "Confira o e-mail." };
  const [a] = await sql<Agencia[]>`insert into agencias (nome, email) values (${nome}, ${email.data}) on conflict (email) do update set nome = agencias.nome returning id, nome, email`;
  await sql`update clinicas set agencia_id = ${a.id}, agencia_ativa = true where id = ${clinica.id}`;
  await avisarAgencia(clinica, usuario, a.email);
  revalidatePath("/config/equipe");
  return { ok: String(Date.now()) };
}

/** Quem já tem conta recebe o link da lista de clínicas; quem não tem, o convite para criar a senha. */
async function avisarAgencia(clinica: Acesso["clinica"], usuario: Acesso["usuario"], email: string) {
  const base = await origem();
  let [link, botao, prazo] = [`${base}/agencia`, "Abrir minhas clínicas", ""];
  const [conta] = await sql`select 1 from usuarios where email = ${email}`;
  if (!conta) {
    const token = novoToken();
    await sql`delete from links where clinica_id = ${clinica.id} and tipo = 'agencia'`;
    await sql`insert into links (token_hash, tipo, email, usuario_id, clinica_id, expira_em) values (${resumo(token)}, 'agencia', ${email}, ${usuario.id}, ${clinica.id}, now() + interval '7 days')`;
    [link, botao, prazo] = [`${base}/convite/${token}`, "Criar meu acesso", "\nO convite vale por 7 dias."];
  }
  await enviar({ para: email, assunto: `A ${clinica.nome} compartilhou os números com você`, corpo: `Você vê só os números da clínica, sem conversas, nomes ou telefones.${prazo}`, link, botao });
}

export async function reenviarAgencia() {
  const { clinica, usuario } = await gestao();
  const a = await agenciaDa(clinica);
  if (a) await avisarAgencia(clinica, usuario, a.email);
}
