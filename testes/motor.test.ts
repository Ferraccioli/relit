import assert from "node:assert/strict";
import { test } from "node:test";
import { faixa } from "../lib/dinheiro.ts";
import { conversasDoDia } from "../lib/gerador.ts";
import { type Analise, type Episodio, type Expediente, type Mensagem, diasUteisDepois, estaAberta, HORARIO_PADRAO, minutosUteis, primeirasRespostas, primeiraResposta, proximaLista, separarEpisodios, situacao, taxaDoServico, ultimaLista, valorParado } from "../lib/motor.ts";
import { dataLonga, ha, instante, inicioDoDia } from "../lib/tempo.ts";

// Dezembro de 2026: dia 1 é terça, 5 é sábado, 6 é domingo, 7 é segunda.
const t = (dia: number, h: number, min = 0) => instante(2026, 11, dia, h * 60 + min);
const e: Expediente = { horario: HORARIO_PADRAO, especiais: { "2026-12-24": "ate12", "2026-12-25": "fechado" } };
const analise: Analise = { comercial: true, indefinida: false, pedido: "", agendou: false, agendadoPara: null, causa: null, trecho: null, confianca: "alta", ondeParou: "", motivo: "", mensagem: "", pergunta: null, textoErrado: false };
const ep = (x: Partial<Episodio>): Episodio => ({ id: "e", conversa_id: "c", inicio: t(1, 9), primeira_resposta_em: t(1, 9, 10), ultima_em: t(1, 9, 10), ultima_de: "clinica", mensagens: 2, servico_id: "s", comercial: true, agendou: false, analise, ...x });

test("expediente respeita dia da semana, data especial e fronteiras", () => {
  assert.equal(estaAberta(t(1, 8), e), true);
  assert.equal(estaAberta(t(1, 17), e), false);
  assert.equal(estaAberta(t(5, 11, 59), e), true);
  assert.equal(estaAberta(t(5, 12), e), false);
  assert.equal(estaAberta(t(6, 10), e), false);
  assert.equal(estaAberta(t(24, 13), e), false);
  assert.equal(estaAberta(t(25, 10), e), false);
});

test("minutos úteis atravessam noite e fim de semana", () => {
  assert.equal(minutosUteis(t(1, 16, 30), t(2, 8, 20), e), 50);
  assert.equal(minutosUteis(t(5, 11), t(7, 9), e), 120);
  assert.equal(minutosUteis(t(6, 9), t(6, 18), e), 0);
});

test("sete dias de silêncio abrem outro episódio, e o aberto pela clínica não conta", () => {
  const m = (dia: number, de: Mensagem["de"]): Mensagem => ({ de, em: t(dia, 10), texto: "x" });
  const b = separarEpisodios([m(1, "contato"), m(2, "clinica"), m(9, "clinica"), m(10, "contato"), m(17, "contato")]);
  assert.deepEqual(b.map((x) => x.length), [2, 1]);
  assert.equal(b[1][0].em.getTime(), t(17, 10).getTime());
});

test("resposta automática não conta como primeira resposta", () => {
  const r = primeiraResposta([
    { de: "contato", em: t(1, 20), texto: "oi" },
    { de: "clinica", em: t(1, 20), texto: "Estamos fechados", automatica: true },
    { de: "clinica", em: t(2, 8, 30), texto: "Bom dia" },
  ]);
  assert.equal(r?.getTime(), t(2, 8, 30).getTime());
});

test("situação: parou exige dois dias de atendimento; sem resposta exige passar da meta", () => {
  const sab = { ultima_em: t(5, 11) };
  assert.equal(diasUteisDepois(t(5, 11), t(7, 9), e), 1);
  assert.equal(situacao(ep(sab), t(7, 9), e, 15), "andamento");
  assert.equal(situacao(ep(sab), t(8, 9), e, 15), "parou");
  const esperando = { ultima_em: t(5, 15), ultima_de: "contato" as const };
  assert.equal(situacao(ep(esperando), t(7, 8, 10), e, 15), "andamento");
  assert.equal(situacao(ep(esperando), t(7, 8, 16), e, 15), "semResposta");
  assert.equal(situacao(ep({ agendou: true }), t(8, 9), e, 15), "agendou");
  assert.equal(situacao(ep({ analise: { ...analise, comercial: false, indefinida: true }, ...esperando }), t(7, 9), e, 15), "semResposta");
  assert.equal(situacao(ep({ analise: { ...analise, comercial: false } }), t(8, 9), e, 15), "fora");
  assert.equal(situacao(ep({ analise: { ...analise, textoErrado: true } }), t(1, 10), e, 15), "textoErrado");
});

test("primeira resposta separa clínica aberta e fechada", () => {
  const r = primeirasRespostas([ep({}), ep({ inicio: t(1, 9), primeira_resposta_em: t(1, 9, 30) }), ep({ inicio: t(1, 20), primeira_resposta_em: t(2, 8) }), ep({ primeira_resposta_em: null })], e);
  assert.deepEqual(r, { dentro: 20, fora: 720 });
});

test("taxa usa a estimativa até 20 conversas bem atendidas e a medida depois", () => {
  const cirurgia = { id: "s", nome: "Cirurgia de pterígio", preco: 2500 };
  const consulta = { id: "s", nome: "Consulta completa", preco: 170 };
  const bem = (n: number, marcaram: number) => Array.from({ length: n }, (_, i) => ep({ agendou: i < marcaram }));
  assert.deepEqual(taxaDoServico(cirurgia, bem(19, 10), t(8, 9), e, 15), { de: 3, ate: 4, medida: false });
  assert.deepEqual(taxaDoServico(consulta, [], t(8, 9), e, 15), { de: 4, ate: 6, medida: false });
  assert.deepEqual(taxaDoServico(cirurgia, bem(20, 11), t(8, 9), e, 15), { de: 5, ate: 6, medida: true });
});

test("valor soma ticket vezes a taxa de cada serviço", () => {
  const servicos = [{ id: "s", nome: "Cirurgia de pterígio", preco: 2500 }, { id: "k", nome: "Consulta", preco: 170 }];
  const v = valorParado([ep({}), ep({}), ep({ servico_id: "k" }), ep({ agendou: true })], servicos, t(8, 9), e, 15);
  assert.deepEqual(v.linhas.map((l) => [l.servico.id, l.parados]), [["s", 2], ["k", 1]]);
  assert.deepEqual(v.total, [1568, 2102]);
});

test("listas saem às 8h e às 14h dos dias em que a clínica abre", () => {
  assert.equal(proximaLista(t(5, 14), e)?.getTime(), t(7, 8).getTime());
  assert.equal(proximaLista(t(7, 8), e)?.getTime(), t(7, 14).getTime());
  assert.equal(ultimaLista(t(7, 7, 59), e)?.getTime(), t(5, 14).getTime());
  assert.equal(ultimaLista(t(7, 14), e)?.getTime(), t(7, 14).getTime());
});

test("datas e valores na escrita da tela", () => {
  assert.equal(dataLonga(t(1, 23, 59)), "Terça, 1º de dezembro");
  assert.equal(ha(t(5, 23), t(8, 1)), "há 3 dias");
  assert.equal(faixa([29_100, 38_400]), "R$ 29 a 38 mil");
  assert.equal(faixa([6_324, 9_486]), "R$ 6,3 a 9,5 mil");
  assert.equal(faixa([340, 510]), "R$ 340 a 510");
});

test("gerador: um mês traz volume e variedade para o diagnóstico", () => {
  const c = { clinica: "Clínica Lumi", endereco: "Av. Um, 100", precos: { pterigio: "R$ 2.500", catarata: "R$ 4.000", consulta: "R$ 170" }, expediente: e };
  const mes = Array.from({ length: 30 }, (_, i) => conversasDoDia("x", inicioDoDia(t(16, 12), -i), c)).flat();
  assert.deepEqual(conversasDoDia("x", t(3, 9), c), conversasDoDia("x", t(3, 18), c));
  assert.ok(mes.length >= 130 && mes.length <= 220, String(mes.length));
  assert.ok(mes.every((x) => x.mensagens[0].de === "contato" && x.mensagens.every((m, i) => i === 0 || m.em >= x.mensagens[i - 1].em)));
  assert.ok(!mes.some((x) => x.mensagens.some((m) => /\{(?!oi\})|[—–]/.test(m.texto + m.leitura.mensagem + m.leitura.motivo))));
});
