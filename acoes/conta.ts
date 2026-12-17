"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/banco.ts";
import { enviar, origem } from "@/lib/correio.ts";
import { primeiroNome } from "@/lib/nomes.ts";
import { senhaForte } from "@/lib/requisitos.ts";
import { cifrarSenha, novoToken, resumo, senhaConfere } from "@/lib/senha.ts";
import { abrirSessao, fecharOutras, fecharSessao, usuarioAtual } from "@/lib/sessao.ts";
import type { Papel, Usuario } from "@/lib/tipos.ts";

export type Retorno = { erro?: string; campo?: string; ok?: string } | null;

const Email = z.string().trim().toLowerCase().pipe(z.email()).catch("");
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim().slice(0, 200);
const MUITAS = "Muitas tentativas. Espere 15 minutos e tente de novo.";

// Tentativas por e-mail nesta instância. Segura adivinhação simples de senha no ambiente de teste.
const tentativas = new Map<string, number[]>();
function passouDoLimite(chave: string, limite: number) {
  const agora = Date.now();
  const recentes = (tentativas.get(chave) ?? []).filter((t) => agora - t < 15 * 60_000);
  tentativas.set(chave, [...recentes, agora]);
  return recentes.length >= limite;
}

const destino = async (usuarioId: string) => {
  const [m] = await sql<{ papel: Papel }[]>`select papel from membros where usuario_id = ${usuarioId} order by criado_em desc limit 1`;
  if (!m) {
    const [agencia] = await sql`select 1 from agencias a join usuarios u on u.email = a.email where u.id = ${usuarioId}`;
    return agencia ? "/agencia" : "/comecar";
  }
  return m.papel === "recepcao" ? "/recepcao" : "/inicio";
};

export async function entrar(_: Retorno, f: FormData): Promise<Retorno> {
  const email = Email.parse(f.get("email"));
  if (passouDoLimite(`entrar:${email}`, 10)) return { erro: MUITAS };
  const [u] = await sql<Usuario[]>`select * from usuarios where email = ${email}`;
  if (!(await senhaConfere(String(f.get("senha") ?? ""), u?.senha_hash ?? null))) return { erro: "E-mail ou senha não conferem." };
  tentativas.delete(`entrar:${email}`);
  await abrirSessao(u.id);
  redirect(await destino(u.id));
}

export async function sair() {
  await fecharSessao();
  redirect("/entrar");
}

export async function criarConta(_: Retorno, f: FormData): Promise<Retorno> {
  const nome = texto(f, "nome");
  const email = Email.parse(f.get("email"));
  const senha = String(f.get("senha") ?? "");
  if (!nome) return { campo: "nome", erro: "Escreva seu nome." };
  if (!email) return { campo: "email", erro: "Confira o e-mail." };
  if (!senhaForte(senha)) return { campo: "senha", erro: "Falta completar os requisitos da senha." };
  const [livre] = await sql`select 1 from autorizados where email = ${email}`;
  if (!livre) return { campo: "email", erro: "Este e-mail ainda não tem acesso ao teste." };
  const [u] = await sql<{ id: string }[]>`insert into usuarios (email, nome, senha_hash, senha_em) values (${email}, ${nome}, ${await cifrarSenha(senha)}, now()) on conflict (email) do nothing returning id`;
  if (!u) return { campo: "email", erro: "Este e-mail já tem conta. Entre com a sua senha." };
  await abrirSessao(u.id);
  redirect("/comecar");
}

export async function pedirSenha(_: Retorno, f: FormData): Promise<Retorno> {
  const email = Email.parse(f.get("email"));
  if (!email) return { erro: "Confira o e-mail." };
  if (passouDoLimite(`senha:${email}`, 5)) return { erro: MUITAS };
  const [u] = await sql<Usuario[]>`select * from usuarios where email = ${email}`;
  if (u) {
    const token = novoToken();
    await sql`insert into links (token_hash, tipo, email, usuario_id, expira_em) values (${resumo(token)}, 'senha', ${email}, ${u.id}, now() + interval '1 hour')`;
    await enviar({
      para: email,
      assunto: "Seu link para criar uma senha nova",
      corpo: `Oi, ${primeiroNome(u.nome)}. Recebemos o pedido para trocar a senha da sua conta no Relit.\nO link vale por 1 hora. Se não foi você, ignore este e-mail: sua senha continua a mesma.`,
      link: `${await origem()}/nova-senha/${token}`,
      botao: "Criar senha nova",
    });
  }
  // A resposta é a mesma com ou sem conta, para a tela não revelar quem tem cadastro.
  return { ok: email };
}

export async function salvarSenha(token: string, _: Retorno, f: FormData): Promise<Retorno> {
  const senha = String(f.get("senha") ?? "");
  if (!senhaForte(senha)) return { erro: "Falta completar os requisitos da senha." };
  const hash = await cifrarSenha(senha);
  const [l] = await sql<{ usuario_id: string }[]>`update links set usado_em = now() where token_hash = ${resumo(token)} and tipo = 'senha' and usado_em is null and expira_em > now() returning usuario_id`;
  if (!l) return { erro: "Este link venceu. Peça outro." };
  await sql`update usuarios set senha_hash = ${hash}, senha_em = now() where id = ${l.usuario_id}`;
  await sql`delete from sessoes where usuario_id = ${l.usuario_id}`;
  return { ok: "sim" };
}

export async function aceitarConvite(token: string, _: Retorno, f: FormData): Promise<Retorno> {
  const nome = texto(f, "nome");
  const senha = String(f.get("senha") ?? "");
  const [l] = await sql<{ email: string; clinica_id: string; papel: Papel | null }[]>`select email, clinica_id, papel from links where token_hash = ${resumo(token)} and tipo in ('convite', 'agencia') and usado_em is null and expira_em > now()`;
  if (!l) return { erro: "Este convite venceu. Peça outro para a clínica." };
  let [u] = await sql<Usuario[]>`select * from usuarios where email = ${l.email}`;
  if (u) {
    if (passouDoLimite(`entrar:${l.email}`, 10)) return { erro: MUITAS };
    if (!(await senhaConfere(senha, u.senha_hash))) return { erro: "A senha não confere." };
  } else {
    if (!nome) return { erro: "Escreva seu nome." };
    if (!senhaForte(senha)) return { erro: "Falta completar os requisitos da senha." };
    [u] = await sql<Usuario[]>`insert into usuarios (email, nome, senha_hash, senha_em) values (${l.email}, ${nome}, ${await cifrarSenha(senha)}, now()) returning *`;
  }
  // Convite sem papel é o da agência: ela vê as clínicas pelo e-mail, sem entrar na equipe.
  if (l.papel) await sql`insert into membros (clinica_id, usuario_id, papel) values (${l.clinica_id}, ${u.id}, ${l.papel}) on conflict (clinica_id, usuario_id) do update set papel = excluded.papel, criado_em = now()`;
  await sql`update links set usado_em = now() where token_hash = ${resumo(token)}`;
  await abrirSessao(u.id);
  redirect(!l.papel ? "/agencia" : l.papel === "recepcao" ? "/recepcao" : "/inicio");
}

async function euMesmo() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  return u;
}

export async function salvarConta(_: Retorno, f: FormData): Promise<Retorno> {
  const u = await euMesmo();
  const nome = texto(f, "nome");
  if (!nome) return { campo: "nome", erro: "Escreva seu nome." };
  await sql`update usuarios set nome = ${nome}, celular = ${texto(f, "celular")} where id = ${u.id}`;
  revalidatePath("/", "layout");
  return { ok: String(Date.now()) };
}

export async function trocarFoto(foto: string) {
  const u = await euMesmo();
  if (!/^data:image\/(webp|png|jpeg);base64,/.test(foto) || foto.length > 200_000) return;
  await sql`update usuarios set foto = ${foto} where id = ${u.id}`;
  revalidatePath("/", "layout");
}

export async function trocarSenha(_: Retorno, f: FormData): Promise<Retorno> {
  const u = await euMesmo();
  const atual = String(f.get("atual") ?? "");
  const senha = String(f.get("senha") ?? "");
  if (passouDoLimite(`trocar:${u.id}`, 10)) return { erro: MUITAS };
  if (u.senha_hash && !(await senhaConfere(atual, u.senha_hash))) return { campo: "atual", erro: atual ? "A senha atual não confere." : "Digite a senha atual." };
  if (!senhaForte(senha)) return { erro: "Falta completar os requisitos da senha." };
  await sql`update usuarios set senha_hash = ${await cifrarSenha(senha)}, senha_em = now() where id = ${u.id}`;
  await fecharOutras(u.id);
  revalidatePath("/config/conta");
  return { ok: String(Date.now()) };
}

export async function trocarEmail(_: Retorno, f: FormData): Promise<Retorno> {
  const u = await euMesmo();
  const email = Email.parse(f.get("email"));
  if (!email) return { erro: "Confira o e-mail." };
  if (email === u.email) return { erro: "Este já é o seu e-mail." };
  const token = novoToken();
  await sql`insert into links (token_hash, tipo, email, usuario_id, expira_em) values (${resumo(token)}, 'email', ${email}, ${u.id}, now() + interval '1 hour')`;
  await enviar({ para: email, assunto: "Confirme seu e-mail novo", corpo: `Oi, ${primeiroNome(u.nome)}. Confirme para usar este e-mail no Relit.\nO link vale por 1 hora.`, link: `${await origem()}/confirmar-email/${token}`, botao: "Confirmar e-mail" });
  return { ok: email };
}

/** Troca o e-mail do dono do link. Devolve falso se o link venceu ou se o e-mail já é de outra conta. */
export async function confirmarEmail(token: string) {
  const [l] = await sql<{ usuario_id: string; email: string }[]>`select usuario_id, email from links where token_hash = ${resumo(token)} and tipo = 'email' and usado_em is null and expira_em > now()`;
  if (!l) return false;
  const [outra] = await sql`select 1 from usuarios where email = ${l.email}`;
  if (outra) return false;
  await sql`insert into autorizados (email, admin) select ${l.email}, a.admin from usuarios u join autorizados a on a.email = u.email where u.id = ${l.usuario_id} on conflict do nothing`;
  await sql`update agencias set email = ${l.email} where email = (select email from usuarios where id = ${l.usuario_id}) and not exists (select 1 from agencias where email = ${l.email})`;
  await sql`update usuarios set email = ${l.email} where id = ${l.usuario_id}`;
  await sql`update links set usado_em = now() where token_hash = ${resumo(token)}`;
  return true;
}

export async function sairDosOutros() {
  await fecharOutras((await euMesmo()).id);
  revalidatePath("/config/conta");
}

export async function desligarGoogle() {
  const u = await euMesmo();
  if (u.senha_hash) await sql`update usuarios set google_sub = null where id = ${u.id}`;
  revalidatePath("/config/conta");
}
