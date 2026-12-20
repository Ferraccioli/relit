import assert from "node:assert/strict";
import { test } from "node:test";
import { cnpjValido, mascaraCnpj, mascaraDocumento } from "../lib/nomes.ts";

test("CNPJ ganha a pontuação enquanto é escrito, com ou sem letras", () => {
  for (const [v, com] of [["", ""], ["11", "11"], ["112", "11.2"], ["112223", "11.222.3"], ["112223330", "11.222.333/0"], ["11222333000181", "11.222.333/0001-81"], ["11.222.333/0001-81999", "11.222.333/0001-81"], ["12abc34501de35", "12.ABC.345/01DE-35"]])
    assert.equal(mascaraCnpj(v), com);
});

test("só passa CNPJ com os dígitos certos", () => {
  for (const v of ["11.222.333/0001-81", "00000000000191", "12.ABC.345/01DE-35"]) assert.ok(cnpjValido(v), v);
  for (const v of ["", "11.222.333/0001-80", "11.222.333/0001", "11111111111111", "00000000000000", "12.ABC.345/01DE-36", "12.ABC.345/01DE-3A"]) assert.ok(!cnpjValido(v), v);
});

test("documento do titular aceita CPF e CNPJ", () => {
  assert.equal(mascaraDocumento("12345678909"), "123.456.789-09");
  assert.equal(mascaraDocumento("11222333000181"), "11.222.333/0001-81");
});
