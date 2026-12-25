import assert from "node:assert/strict";
import test from "node:test";
import { type ContaDeAnuncio, leituraDosAnuncios, repartir } from "../lib/anuncios.ts";

const conta = (plataforma: "meta" | "google"): ContaDeAnuncio => ({ plataforma, desde: new Date("2026-10-01T12:00:00Z") });
const duas = [conta("meta"), conta("google")];

test("sem conta conectada não há análise de anúncio", () => {
  assert.equal(repartir({ conversas: 80, agendaram: 41, resposta: 15 }, []), null);
});

test("as campanhas e o que ficou sem campanha somam as conversas do relatório", () => {
  for (let n = 0; n <= 200; n++) {
    const a = repartir({ conversas: n, agendaram: Math.floor(n / 2), resposta: 15 }, duas)!;
    assert.equal(a.campanhas.reduce((s, c) => s + c.conversas, 0) + a.semCampanha, n);
    assert.ok(a.semCampanha >= 0);
    assert.ok(a.campanhas.every((c) => c.agendaram <= c.conversas));
    assert.equal(a.plataformas.reduce((s, c) => s + c.investimento, 0), a.total.investimento);
  }
});

test("com uma plataforma só, a outra aparece como pendente e fica fora do custo", () => {
  const a = repartir({ conversas: 80, agendaram: 41, resposta: 15 }, [conta("meta")])!;
  assert.deepEqual(a.faltam, ["google"]);
  assert.ok(a.campanhas.every((c) => c.plataforma === "meta"));
  assert.ok(a.semCampanha > 0);
});

test("a leitura aponta a resposta lenta antes da verba, e cala sem base", () => {
  assert.match(leituraDosAnuncios(repartir({ conversas: 80, agendaram: 41, resposta: 15 }, duas)!)!, /corrigir a resposta antes/);
  assert.equal(leituraDosAnuncios(repartir({ conversas: 6, agendaram: 1, resposta: 15 }, duas)!), null);
});
