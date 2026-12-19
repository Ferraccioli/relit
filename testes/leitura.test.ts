import assert from "node:assert/strict";
import { test } from "node:test";
import { lerEpisodio, ultimaDe } from "../lib/leitura.ts";
import { type Mensagem, primeiraResposta, separarEpisodios } from "../lib/motor.ts";

const servico = (id: string, nome: string, preco: number) => ({ id, nome, preco, taxa: 3, cirurgia: null });
const OLHOS = [servico("k", "Consulta completa", 170), servico("p", "Cirurgia de pterígio", 2500), servico("c", "Cirurgia de catarata", 4000)];
const CLINICA = { nome: "Visão Norte", endereco: "Rua das Flores, 100", cidade: "" };
/** "p:" é o paciente, "c:" a clínica e "a:" a resposta automática. Uma fala por hora. */
const conversa = (...falas: string[]): Mensagem[] => falas.map((f, i) => ({ de: f[0] === "p" ? "contato" : "clinica", automatica: f[0] === "a", em: new Date(Date.UTC(2026, 11, 1, 12 + i)), texto: f.slice(2) }));
const ler = (...falas: string[]) => {
  const { analise, servico_id } = lerEpisodio(conversa(...falas), CLINICA, OLHOS);
  return { ...analise, servico: servico_id };
};

test("serviço é achado com erro de escrita, apelido e letra enfeitada", () => {
  for (const t of ["Vocês operam pitérideo?", "Tenho carne no olho, quanto é?", "Quero saber do 𝑝𝑡𝑒𝑟𝑖́𝑔𝑖𝑜", "operação de pterijo"]) assert.equal(ler(`p:${t}`).servico, "p", t);
  assert.equal(lerEpisodio(conversa("p:Quanto é o clariamento?"), CLINICA, [servico("x", "Clareamento dental", 900)]).servico_id, "x");
  assert.equal(ler("p:Quanto é a consulta e a cirurgia?").servico, "k");
  assert.equal(ler("a:Anúncio do Instagram Quero agendar uma consulta de Catarata!", "p:Posso ter mais informações?").servico, "c");
});

test("boa tarde não é pedido de horário", () => {
  const a = ler("p:Boa tarde");
  assert.deepEqual([a.comercial, a.indefinida, a.chance], [false, true, "baixa"]);
  assert.equal(ler("p:Boa tarde, quero saber da catarata").chance, "media");
});

test("agendou só com confirmação da clínica, no horário que a pessoa escolheu", () => {
  const ate = ["p:Quero marcar avaliação de pterígio", "c:Tenho horário terça às 14h ou quarta às 15h40. Qual fica melhor?", "p:Na quarta", "c:Ótimo! Preencha nome completo e data de nascimento"];
  assert.deepEqual([ler(...ate).agendou, ler(...ate).chance, ler(...ate).ondeParou], [false, "alta", "Escolheu o horário e parou nos dados"]);
  const fim = ler(...ate, "p:Fulana, 01/02/1960", "c:Agendamento realizado com sucesso!");
  assert.deepEqual([fim.agendou, fim.agendadoPara, fim.mensagem], [true, "quarta, 15h40", ""]);
  assert.equal(ler("p:Quanto é a consulta?", "c:O atendimento é feito mediante horário agendado.").agendou, false);
  assert.equal(ler(...ate, "c:Agendamento realizado com sucesso!", "p:Preciso remarcar").agendou, false);
});

test("onde a conversa parou, pelo que a clínica disse por último", () => {
  assert.deepEqual([ler("p:Quanto é a cirurgia de catarata?", "c:A cirurgia fica R$ 4.000").causa, ler("p:Quero consulta", "c:Tenho quinta às 9h. Pode ser?").causa], ["preco", "agenda"]);
  const plano = ler("p:Vocês atendem plano? É catarata", "c:Nosso atendimento é particular.");
  assert.deepEqual([plano.causa, plano.chance], ["convenio", "baixa"]);
  assert.equal(ler("p:Quero ver a catarata", "c:Seria quando?", "p:Semana que vem te aviso").ondeParou, "Ficou de avisar");
  const sim = ler("p:Quanto é o pterígio?", "c:Fica R$ 2.500. Esse valor faz sentido para você?", "p:Sim", "p:Onde fica?");
  assert.deepEqual([sim.chance, sim.pergunta, sim.ondeParou], ["alta", "onde", "Aceitou o preço e perguntou onde fica"]);
});

test("quem recusou sai com o motivo e sem mensagem, e quem já fez avaliação não recusou", () => {
  const caro = ler("p:Quanto é a catarata?", "c:R$ 4.000", "p:Achei caro, vou deixar para depois");
  assert.deepEqual([caro.naoVaiMarcar, caro.causa, caro.mensagem], [true, "preco", ""]);
  assert.equal(ler("p:Catarata", "c:Ainda quer marcar?", "p:Já marquei em outra clínica").causa, "concorrente");
  assert.equal(ler("p:Quero operar pterígio", "c:Já tem diagnóstico?", "p:Já fui avaliada por outro médico").naoVaiMarcar, false);
});

test("texto de outro procedimento é apontado e a correção zera", () => {
  const a = ler("p:Quero consulta para catarata", "c:A cirurgia de pterígio é nossa especialidade.");
  assert.deepEqual([a.textoErrado, a.servico], [true, "c"]);
  assert.equal(ler("p:Quero consulta para catarata", "c:A cirurgia de pterígio é nossa especialidade.", "c:Desculpe, catarata também.").textoErrado, false);
});

test("exame, fornecedor e remarcação não contam como quem quer marcar", () => {
  for (const t of ["Meu exame já ficou pronto?", "Trabalho com material hospitalar, com quem falo sobre compras?", "Preciso remarcar minha consulta de amanhã"]) {
    const a = ler(`p:${t}`);
    assert.deepEqual([a.comercial, a.indefinida, a.mensagem], [false, false, ""], t);
  }
});

test("aviso automático e agradecimento não mudam quem deve a resposta", () => {
  assert.equal(ultimaDe(conversa("p:Quanto é?", "a:Estamos fechados")), "contato");
  assert.equal(ultimaDe(conversa("p:Onde fica?", "c:Rua das Flores", "p:Obrigada!")), "clinica");
  assert.equal(ultimaDe(conversa("p:Tem terça?", "c:Tenho às 14h", "p:Pode ser")), "contato");
});

test("saudação do anúncio antes da primeira mensagem não esconde a conversa nem a volta dela", () => {
  const ms = conversa("a:Anúncio do Facebook Bem-vindo", "p:Oi", "c:Olá", "a:Anúncio do Facebook Bem-vindo", "p:Quero marcar");
  for (const m of ms.slice(3)) m.em = new Date(m.em.getTime() + 30 * 86_400_000);
  const eps = separarEpisodios(ms);
  assert.deepEqual(eps.map((e) => e.map((m) => m.texto)), [["Oi", "Olá"], ["Quero marcar"]]);
  assert.equal(primeiraResposta(eps[1]), null);
});
