import assert from "node:assert/strict";
import { test } from "node:test";
import { lerEpisodio } from "../lib/leitura.ts";
import { conferir, conversaParaIa, dadosDaClinica } from "../lib/mensagem.ts";
import type { Mensagem } from "../lib/motor.ts";

const SERVICOS = [{ id: "k", nome: "Consulta completa", preco: 170, taxa: 5, cirurgia: null }, { id: "c", nome: "Cirurgia de catarata", preco: 4000, taxa: 3, cirurgia: null }];
const CLINICA = { nome: "Clínica Dr. Teste", endereco: "Rua das Flores, 1200-1300", cidade: "São Luís", especialidade: "Oftalmologia" };
const recusa = (t: string) => { const r = conferir(t, CLINICA, SERVICOS); return "recusa" in r ? r.recusa : null; };

test("texto bom ganha a abertura da clínica, sem travessão nem emoji", () => {
  assert.deepEqual(conferir("Desculpe a demora — a consulta é R$ 170,00 😊. Prefere de manhã ou à tarde?", CLINICA, SERVICOS), {
    mensagem: "{oi}! Aqui é da Clínica Dr. Teste. Desculpe a demora, a consulta é R$ 170,00. Prefere de manhã ou à tarde?",
  });
  assert.equal(recusa("A cirurgia é R$ 4.000. Quer marcar sua avaliação?"), null);
  assert.equal(recusa("Ficamos na Rua das Flores, 1200-1300. Quer marcar sua consulta?"), null);
});

test("texto que inventa ou expõe é recusado", () => {
  for (const [t, por] of [
    ["A consulta sai por R$ 150. Quer marcar agora?", "preço fora da tabela"],
    ["A cirurgia fica em 3 mil reais. Quer marcar a avaliação?", "preço fora da tabela"],
    ["Tenho vaga às 14h para sua consulta. Pode ser?", "dia ou hora"],
    ["Tenho vaga na terça para a sua consulta. Pode ser?", "dia ou hora"],
    ["Temos um desconto para sua consulta. Quer marcar?", "promessa"],
    ["Olá [CONTATO], ainda quer marcar sua consulta?", "marca"],
    ["Me chama no 98877-1020 para marcar sua consulta?", "link ou telefone"],
    ["Desculpe a demora. Estamos à disposição para ajudar.", "sem pergunta no fim"],
    ["Quer marcar?", "tamanho"],
  ]) assert.equal(recusa(t), por, t);
});

test("a IA recebe o histórico inteiro com datas, mascarado, sem resposta automática, com o serviço e o modelo", () => {
  const ms: Mensagem[] = Array.from({ length: 20 }, (_, i) => ({ de: i % 2 ? "clinica" : "contato", em: new Date(2026, 11, 1, 10, i), texto: `fala ${i}` }));
  ms.push({ de: "clinica", em: new Date(2026, 11, 1, 11), texto: "Estamos fechados", automatica: true }, { de: "contato", em: new Date(2026, 11, 1, 12), texto: "Sou a Joana, quanto é a catarata? CPF 123.456.789-09" });
  ms.unshift({ de: "contato", em: new Date(2026, 8, 1, 10), texto: "Sou a Joana, quero consulta para minha mãe" });
  const { analise, servico_id } = lerEpisodio(ms, CLINICA, SERVICOS);
  assert.equal(servico_id, "c");
  const t = conversaParaIa({ contato: "Joana Prado", atendentes: [], mensagens: ms, analise, servico: "Cirurgia de catarata" }, CLINICA, new Date(2026, 11, 2));
  assert.doesNotMatch(t, /Joana|123\.456|Estamos fechados|\{oi\}|Aqui é da/);
  assert.match(t, /\(1º de setembro, há \d+ dias\)\nPaciente: .*minha mãe\n\(1º de dezembro, ontem\)\nPaciente: fala 0\n/);
  assert.match(t, /fala 19/);
  assert.match(t, /assunto: Cirurgia de catarata/);
  assert.match(t, /Modelo: Recebemos seus dados, desculpe a demora\./);
  assert.match(dadosDaClinica(CLINICA, SERVICOS, ["menos formal"]), /R\$ 4\.000[\s\S]*menos formal/);
});
