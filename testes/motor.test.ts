import assert from "node:assert/strict";
import { test } from "node:test";
import { faixa } from "../lib/dinheiro.ts";
import { continuar, conversasDoDia } from "../lib/gerador.ts";
import { type Analise, type Episodio, type Expediente, type Mensagem, diasUteisDepois, estaAberta, faixaDaTaxa, HORARIO_PADRAO, minutosUteis, nivelDe, porPotencial, prazoDeRetorno, primeirasRespostas, primeiraResposta, separarEpisodios, situacao, desfecho, valeDoServico, valorDoPaciente, valorParado } from "../lib/motor.ts";
import { chaveDia, dataLonga, diaComAno, ha, instante, inicioDoDia, proximosFeriados } from "../lib/tempo.ts";

// Dezembro de 2026: dia 1 é terça, 5 é sábado, 6 é domingo, 7 é segunda.
const t = (dia: number, h: number, min = 0) => instante(2026, 11, dia, h * 60 + min);
const e: Expediente = { horario: HORARIO_PADRAO, especiais: { "2026-12-24": "ate12", "2026-12-25": "fechado" } };
const analise: Analise = { comercial: true, indefinida: false, pedido: "", agendou: false, agendadoPara: null, naoVaiMarcar: false, chance: "media", causa: null, trecho: null, confianca: "alta", ondeParou: "", motivo: "", mensagem: "", pergunta: null, textoErrado: false };
const ep = (x: Partial<Episodio>): Episodio => ({ id: "e", conversa_id: "c", numero_id: "n", anuncio: false, inicio: t(1, 9), primeira_resposta_em: t(1, 9, 10), ultima_em: t(1, 9, 10), ultima_de: "clinica", mensagens: 2, servico_id: "s", comercial: true, agendou: false, analise, ...x });

test("expediente respeita dia da semana, data especial e fronteiras", () => {
  assert.equal(estaAberta(t(1, 8), e), true);
  assert.equal(estaAberta(t(1, 17), e), false);
  assert.equal(estaAberta(t(5, 11, 59), e), true);
  assert.equal(estaAberta(t(5, 12), e), false);
  assert.equal(estaAberta(t(6, 10), e), false);
  assert.equal(estaAberta(t(24, 13), e), false);
  assert.equal(estaAberta(t(25, 10), e), false);
});

test("feriado com horário próprio abre até em dia que normalmente fecha", () => {
  const f: Expediente = { horario: HORARIO_PADRAO, especiais: { "2026-12-06": { abre: "09:00", fecha: "11:00" }, "2026-12-07": { abre: "10:00", fecha: "12:00" } } };
  assert.equal(estaAberta(t(6, 9, 30), f), true);
  assert.equal(estaAberta(t(6, 11), f), false);
  assert.equal(estaAberta(t(7, 9), f), false);
  assert.equal(estaAberta(t(7, 11), f), true);
});

test("próximos feriados nacionais contam a partir de hoje e atravessam o ano", () => {
  assert.deepEqual(proximosFeriados(t(18, 15), 4).map((f) => `${f.nome} ${diaComAno(f.dia)}`), ["Natal Sex, 25/12/2026", "Ano Novo Sex, 01/01/2027", "Sexta-feira Santa Sex, 26/03/2027", "Tiradentes Qua, 21/04/2027"]);
  assert.equal(proximosFeriados(t(25, 23), 1)[0].nome, "Natal");
  assert.deepEqual(["2026", "2028", "2030"].map((a) => chaveDia(proximosFeriados(instante(Number(a), 0, 2), 1)[0].dia)), ["2026-04-03", "2028-04-14", "2030-04-19"]);
});

test("minutos úteis atravessam noite e fim de semana", () => {
  assert.equal(minutosUteis(t(1, 16, 30), t(2, 8, 20), e), 50);
  assert.equal(minutosUteis(t(5, 11), t(7, 9), e), 120);
  assert.equal(minutosUteis(t(6, 9), t(6, 18), e), 0);
});

test("sete dias de silêncio do contato abrem outro episódio, e a retomada da clínica continua o anterior", () => {
  const m = (dia: number, de: Mensagem["de"]): Mensagem => ({ de, em: t(dia, 10), texto: "x" });
  const b = separarEpisodios([m(1, "contato"), m(2, "clinica"), m(9, "clinica"), m(10, "contato"), m(17, "contato")]);
  assert.deepEqual(b.map((x) => x.length), [4, 1]);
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

const pterigio = { id: "s", nome: "Cirurgia de pterígio", preco: 2500, taxa: 3, cirurgia: 7 };
const consulta = { id: "k", nome: "Consulta completa", preco: 170, taxa: 5, cirurgia: null };

test("taxa vira faixa em volta do número que a clínica pôs", () => {
  assert.deepEqual([1, 3, 5, 7, 10].map(faixaDaTaxa), [{ de: 1, ate: 2 }, { de: 3, ate: 4 }, { de: 4, ate: 6 }, { de: 6, ate: 9 }, { de: 8, ate: 10 }]);
});

test("receita a recuperar soma quem parou vezes quantos marcam vezes quanto vale quem marca, sem contar quem recusou", () => {
  const recusou = ep({ analise: { ...analise, naoVaiMarcar: true } });
  const v = valorParado([ep({}), ep({}), ep({ servico_id: "k" }), ep({ agendou: true }), recusou], [pterigio, consulta], t(8, 9), e, 15);
  assert.deepEqual(v.linhas.map((l) => [l.servico.id, l.parados]), [["s", 2], ["k", 1]]);
  assert.deepEqual(v.linhas.map((l) => l.vale), [1920, 170]);
  assert.deepEqual(v.total, [1220, 1638]);
});

test("paciente de cirurgia rende a cirurgia e a consulta", () => {
  assert.equal(valorDoPaciente("s", [pterigio, consulta]), 2670);
  assert.equal(valorDoPaciente("k", [pterigio, consulta]), 170);
  assert.equal(valorDoPaciente(null, [pterigio, consulta]), 0);
});

test("quem marca cirurgia vale a consulta mais a parte das avaliações que vira cirurgia", () => {
  assert.equal(valeDoServico(pterigio, [pterigio, consulta]), 1920);
  assert.equal(valeDoServico(consulta, [pterigio, consulta]), 170);
  assert.equal(valeDoServico({ ...pterigio, cirurgia: null }, [pterigio, consulta]), 2670);
  assert.equal(valeDoServico(pterigio, [pterigio]), 1750);
});

test("lista ordena por potencial, chance vezes valor, depois quem falou por último", () => {
  const item = (id: string, chance: "alta" | "media" | "baixa", valor: number, dia: number) => ({ id, chance, valor, ultima_em: t(dia, 9) });
  const ordem = [item("a", "baixa", 9000, 8), item("b", "alta", 170, 7), item("c", "media", 170, 7), item("d", "media", 170, 8), item("e", "alta", 2670, 1)].sort(porPotencial);
  assert.equal(ordem.map((x) => x.id).join(""), "eabdc");
});

test("potencial alto a partir de R$ 1.500, médio a partir de R$ 500", () => {
  assert.equal(nivelDe({ chance: "alta", valor: 2670 }), "alto");
  assert.equal(nivelDe({ chance: "alta", valor: 2500 }), "alto");
  assert.equal(nivelDe({ chance: "media", valor: 2670 }), "medio");
  assert.equal(nivelDe({ chance: "baixa", valor: 4170 }), "medio");
  assert.equal(nivelDe({ chance: "alta", valor: 170 }), "baixo");
});

test("prazo de retorno conta dias de atendimento depois do dia em que parou", () => {
  const dia = (d: Date) => d.getTime();
  assert.equal(dia(prazoDeRetorno(t(1, 16), 2, e)), dia(t(3, 0)));
  assert.equal(dia(prazoDeRetorno(t(4, 9), 2, e)), dia(t(7, 0)));
  assert.equal(dia(prazoDeRetorno(t(23, 9), 2, e)), dia(t(26, 0)));
  assert.equal(dia(prazoDeRetorno(t(1, 9), 1, e)), dia(t(2, 0)));
});

test("desfecho da retomada é lido no que veio depois dela", () => {
  const depois = { ultima_em: t(7, 10) };
  const ver = (x: Partial<Episodio>, respondeu: boolean, agora: Date) => desfecho(ep(x), respondeu, t(7, 9), agora, e);
  assert.deepEqual(ver({ agendou: true }, true, t(7, 11)), { como: "agendou", razao: null });
  assert.equal(ver(depois, false, t(8, 9)), null);
  assert.deepEqual(ver(depois, false, t(9, 9)), { como: "nao", razao: "Parou de responder" });
  assert.deepEqual(ver({ ...depois, analise: { ...analise, naoVaiMarcar: true, causa: "concorrente" } }, true, t(7, 11)), { como: "nao", razao: "Marcou em outro lugar" });
  assert.deepEqual(ver({ ...depois, analise: { ...analise, causa: "preco" } }, true, t(9, 9)), { como: "nao", razao: "Achou caro" });
  // Quem espera resposta da clínica ainda conversa, por mais que demore.
  assert.equal(ver({ ...depois, ultima_de: "contato" }, true, t(15, 9)), null);
});

test("datas e valores na escrita da tela", () => {
  assert.equal(dataLonga(t(1, 23, 59)), "Terça, 1º de dezembro");
  assert.equal(ha(t(5, 23), t(8, 1)), "há 3 dias");
  assert.equal(faixa([29_100, 38_400]), "R$ 29 a 38 mil");
  assert.equal(faixa([6_324, 9_486]), "R$ 6,3 a 9,5 mil");
  assert.equal(faixa([10_900, 14_500]), "R$ 11 a 15 mil");
  assert.equal(faixa([8_300, 11_200]), "R$ 8 a 11 mil");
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

test("gerador: quem é retomado responde de um jeito só, e o roteiro antigo para ali", () => {
  const c = { clinica: "Clínica Lumi", endereco: "Av. Um, 100", precos: { pterigio: "R$ 2.500", catarata: "R$ 4.000", consulta: "R$ 170" }, expediente: e };
  const conversas = Array.from({ length: 30 }, (_, i) => conversasDoDia("x", inicioDoDia(t(1, 12), -i), c)).flat();
  const feito = t(7, 9);
  const depois = conversas.map((x, i) => continuar(x, { id: `item-${i}`, feito_em: feito, mensagem: "{oi}! Ainda quer marcar?" }, c));
  assert.deepEqual(depois[0], continuar(conversas[0], { id: "item-0", feito_em: feito, mensagem: "{oi}! Ainda quer marcar?" }, c));
  assert.ok(depois.every((x) => x.mensagens.every((m, i) => i === 0 || m.em >= x.mensagens[i - 1].em)));
  assert.ok(depois.every((x) => x.mensagens.some((m) => m.texto === "Bom dia! Ainda quer marcar?")));
  const fim = depois.map((x) => x.mensagens[x.mensagens.length - 1]);
  const marcaram = fim.filter((m) => m.leitura.agendou && m.em > feito).length / fim.length;
  assert.ok(marcaram > 0.2 && marcaram < 0.5, String(marcaram));
  assert.ok(fim.some((m) => m.leitura.naoVaiMarcar));
});
