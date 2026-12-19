import { strToU8, zipSync } from "fflate";
import { TEMPERATURA } from "@/lib/motor.ts";
import { sql } from "@/lib/banco.ts";
import type { Pagamento } from "@/lib/cobranca.ts";
import { faixa, precoCheio, valorCurto } from "@/lib/dinheiro.ts";
import { acoes, type Filtro, filtroDa, lerDiagnostico, mesEmTexto, mesesComRelatorio, planoMedido, porcentagem, quemRetomar, relatorioDoMes, resumir } from "@/lib/painel.ts";
import { novoPdf, tabelaDeValor } from "@/lib/pdf.ts";
import { acessoGestao } from "@/lib/sessao.ts";
import { lerServicos } from "@/lib/sincronia.ts";
import { chaveDia, dataCurta, diaDoMes, duracao, hora, nomeDoMes, saudacao } from "@/lib/tempo.ts";
import type { Clinica } from "@/lib/tipos.ts";

const ITEM = { gratis: "Diagnóstico grátis", diagnostico: "Diagnóstico completo", acompanhamento: "Acompanhamento, 1 mês" };
const MEIO = { pix: "Pix", cartao: "Cartão", boleto: "Boleto", credito: "Crédito do diagnóstico" };

/** Planilha que o Excel em português abre direto. Texto de paciente começando com =, +, - ou @ ganha aspa para não virar fórmula. */
function planilha(cabecalho: string[], linhas: (string | number | null)[][]) {
  const celula = (v: string | number | null) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  return `﻿${[cabecalho, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n")}`;
}

function arquivo(corpo: string | Uint8Array, nome: string, tipo: string, abrir = false) {
  return new Response(corpo as BodyInit, { headers: { "content-type": tipo, "content-disposition": `${abrir ? "inline" : "attachment"}; filename="${nome}"`, "cache-control": "private, no-store" } });
}
const naoAchei = () => new Response("Arquivo não encontrado.", { status: 404 });

async function diagnostico(c: Clinica) {
  const d = await lerDiagnostico(c.id, "completo");
  if (!d?.retrato) return naoAchei();
  const servicos = await lerServicos(c.id);
  const r = resumir(d.retrato, c, servicos, d.ate);
  const oi = saudacao(new Date());
  const pessoas = await quemRetomar(r.parados, servicos, d.ate);
  const f = await novoPdf("Diagnóstico completo", c.nome);
  f.apoio(`${c.nome}, de ${diaDoMes(d.de)} a ${diaDoMes(d.ate)}`);
  f.secao("Em números");
  f.tabela(["O que medimos", "Resultado"], [
    ["Conversas", String(r.conversas)],
    ["Chegaram com a clínica fechada", String(r.fechada)],
    ["Espera fora do horário, na mediana", duracao(r.resposta.fora)],
    ["Pararam perto de marcar", String(r.parados.length)],
    ["Quentes, com mais chance de marcar", String(r.quentes)],
    ["Pararam na última mensagem da clínica", String(r.naClinica)],
  ], [3, 1]);
  f.secao(`Receita a recuperar: ${r.parados.length ? faixa(r.valor.total) : "R$ 0"}`);
  tabelaDeValor(f, r.valor.linhas);
  f.secao("Onde perde e o que fazer");
  f.tabela(["Quanto", "Onde", "O que fazer"], acoes(r, c.janela_min).map((a) => [a.numero, a.titulo, a.texto]), [1, 2.4, 3.2]);
  if (r.motivos.length) {
    f.secao("Por que ficaram sem agendamento");
    f.tabela(["Motivo", "Pacientes"], r.motivos.map((m) => [m.nome, String(m.n)]), [3, 1]);
    f.apoio("Lido nas conversas. Um paciente pode ter mais de um motivo.");
  }
  f.secao("Quem retomar primeiro");
  // A coluna da mensagem só entra quando alguém já pediu alguma.
  const comMensagem = pessoas.some((p) => p.mensagem);
  if (pessoas.length) f.tabela(["Paciente", "Temperatura", "Pedido e onde parou", ...(comMensagem ? ["Mensagem"] : [])], pessoas.map((p) => [p.nome, TEMPERATURA[p.chance], `${p.pedido}. ${p.parou}`, ...(comMensagem ? [p.mensagem.replace("{oi}", oi)] : [])]), comMensagem ? [1.4, 1, 1.9, 3.2] : [1.6, 1, 3]);
  else f.texto("Ninguém parou nos últimos 14 dias.");
  return arquivo(await f.fechar(), "diagnostico-relit.pdf", "application/pdf");
}

async function retomar(c: Clinica) {
  const d = await lerDiagnostico(c.id, "completo");
  if (!d?.retrato) return naoAchei();
  const oi = saudacao(new Date());
  const servicos = await lerServicos(c.id);
  const pessoas = await quemRetomar(resumir(d.retrato, c, servicos, d.ate).parados, servicos, d.ate);
  return arquivo(planilha(["Paciente", "Telefone", "Temperatura", "Pode render", "Pedido", "Onde parou", "Mensagem"], pessoas.map((p) => [p.nome, p.telefone ?? `final ${p.final}`, TEMPERATURA[p.chance], p.valor ? valorCurto(p.valor) : "", p.pedido, p.parou, p.mensagem.replace("{oi}", oi)])), "quem-retomar.csv", "text/csv; charset=utf-8");
}

async function relatorio(c: Clinica, chave: string | null, filtro: Filtro) {
  const agora = new Date();
  const mes = mesesComRelatorio(c, agora).find((m) => chaveDia(m).slice(0, 7) === chave);
  if (!mes) return naoAchei();
  const r = await relatorioDoMes(c, await lerServicos(c.id), mes, agora, filtro);
  const f = await novoPdf(`Relatório de ${nomeDoMes(mes)}`, c.nome);
  f.apoio(c.nome);
  f.secao("O mês em números");
  for (const l of mesEmTexto(r).split("\n")) f.texto(l);
  f.secao(`Receita a recuperar: ${r.parados ? faixa(r.valor.total) : "R$ 0"}`);
  tabelaDeValor(f, r.valor.linhas);
  f.secao("Como terminaram os retomados");
  f.tabela(["Dias do mês", "Marcaram", "Não marcaram", "Ainda conversando"], r.semanas.map((s) => [s.rotulo, String(s.agendou), String(s.nao), String(s.conversando)]), [2, 1, 1, 1]);
  if (r.causas.length) {
    f.secao("Por que ficaram sem agendamento");
    f.tabela(["Motivo", "Pacientes"], r.causas.map((x) => [x.nome, String(x.n)]), [3, 1]);
  }
  f.secao("Da primeira mensagem ao agendamento");
  f.tabela(["Etapa", "Conversas"], r.funil.map(([nome, n]) => [nome, String(n)]), [3, 1]);
  f.secao("Anúncio e contato direto");
  const { anuncio: a, direto: d } = r.origem;
  f.tabela(["", "Anúncio", "Direto"], [["Conversas comerciais", String(a.conversas), String(d.conversas)], ["Viraram agendamento", String(a.agendaram), String(d.agendaram)], ["Taxa", porcentagem(a.taxa), porcentagem(d.taxa)], ["Primeira resposta", duracao(a.resposta), duracao(d.resposta)]], [2, 1, 1]);
  f.secao("Plano de ação");
  f.tabela(["Ação", "Medida", "Antes", "Agora", "Meta"], planoMedido(r).map((p) => [p.titulo, p.medida, porcentagem(p.antes), porcentagem(p.agora), porcentagem(p.meta)]), [2.6, 2.2, 0.8, 0.8, 0.8]);
  return arquivo(await f.fechar(), `relatorio-${chave}.pdf`, "application/pdf");
}

async function conta(c: Clinica, id: string | null, que: "boleto" | "recibo") {
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return naoAchei();
  const [p] = await sql<Pagamento[]>`select * from pagamentos where id = ${id} and clinica_id = ${c.id}`;
  if (!p || (que === "boleto" ? !p.boleto : p.estado !== "pago")) return naoAchei();
  const f = await novoPdf(que === "boleto" ? "Boleto de teste" : "Recibo de teste", c.nome);
  f.apoio("Ambiente de teste: nenhuma cobrança foi feita e este documento não tem valor fiscal.");
  f.secao(ITEM[p.produto]);
  f.tabela(["Campo", "Valor"], [
    ["Clínica", c.nome],
    ["CNPJ", c.cnpj || "Não informado"],
    ["Valor", precoCheio(Number(p.valor))],
    ...(que === "boleto" ? [["Vencimento", p.vence_em ? diaDoMes(p.vence_em) : ""], ["Linha digitável", p.boleto!.linha]] : [["Pago em", diaDoMes(p.pago_em!)], ["Meio", p.metodo ? MEIO[p.metodo] : ""]]),
  ], [1, 3]);
  return arquivo(await f.fechar(), `${que}-relit.pdf`, "application/pdf", que === "boleto");
}

async function dados(c: Clinica) {
  const quando = (d: Date | null) => (d ? `${dataCurta(d)} ${hora(d)}` : "");
  const [conversas, mensagens, retomados, equipe, pagamentos] = await Promise.all([
    sql`select c.nome, c.telefone, e.inicio, e.ultima_em, e.mensagens, e.agendou, e.analise->>'pedido' as pedido, e.analise->>'ondeParou' as parou from episodios e join conversas c on c.id = e.conversa_id where e.clinica_id = ${c.id} order by e.inicio`,
    sql`select c.nome, m.de, m.em, m.texto from mensagens m join conversas c on c.id = m.conversa_id where c.clinica_id = ${c.id} order by c.id, m.ordem`,
    sql`select c.nome, i.mensagem, i.estado, i.feito_em, i.desfecho, i.razao from itens i join episodios e on e.id = i.episodio_id join conversas c on c.id = e.conversa_id where i.clinica_id = ${c.id} order by i.entrou_em`,
    sql`select u.nome, u.email, m.papel from membros m join usuarios u on u.id = m.usuario_id where m.clinica_id = ${c.id}`,
    sql<Pagamento[]>`select * from pagamentos where clinica_id = ${c.id} order by criado_em`,
  ]);
  const DESFECHO: Record<string, string> = { agendou: "Agendou", nao: "Não agendou", andamento: "Em andamento" };
  const ESTADO: Record<string, string> = { aberto: "Na lista", mandado: "Mensagem enviada", fora: "Fora da lista" };
  const zip = zipSync({
    "conversas.csv": strToU8(planilha(["Paciente", "Telefone", "Começou", "Última mensagem", "Mensagens", "Agendou", "Pedido", "Onde parou"], conversas.map((x) => [x.nome, x.telefone, quando(x.inicio), quando(x.ultima_em), x.mensagens, x.agendou ? "Sim" : "Não", x.pedido, x.parou]))),
    "mensagens.csv": strToU8(planilha(["Paciente", "Quem escreveu", "Quando", "Mensagem"], mensagens.map((x) => [x.nome, x.de === "clinica" ? "Clínica" : "Paciente", quando(x.em), x.texto]))),
    "lista-da-recepcao.csv": strToU8(planilha(["Paciente", "Mensagem", "Situação", "Quando", "Desfecho", "Motivo"], retomados.map((x) => [x.nome, x.mensagem, ESTADO[x.estado], quando(x.feito_em), DESFECHO[x.desfecho] ?? "", x.razao]))),
    "equipe.csv": strToU8(planilha(["Nome", "E-mail", "Acesso"], equipe.map((x) => [x.nome, x.email, x.papel === "gestao" ? "Gestão" : "Recepção"]))),
    "faturas.csv": strToU8(planilha(["Data", "Item", "Valor", "Situação"], pagamentos.map((x) => [quando(x.pago_em ?? x.criado_em), ITEM[x.produto], precoCheio(Number(x.valor)), x.estado]))),
  });
  return arquivo(zip, "dados-relit.zip", "application/zip");
}

export async function GET(pedido: Request, { params }: RouteContext<"/api/baixar/[que]">) {
  const { clinica } = await acessoGestao();
  const { que } = await params;
  const q = new URL(pedido.url).searchParams;
  if (que === "diagnostico") return diagnostico(clinica);
  if (que === "retomar") return retomar(clinica);
  if (que === "relatorio") return relatorio(clinica, q.get("mes"), filtroDa(q));
  if (que === "boleto" || que === "recibo") return conta(clinica, q.get("id"), que);
  if (que === "dados") return dados(clinica);
  return naoAchei();
}
