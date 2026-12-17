export function iniciais(nome: string) {
  const p = nome.split(/\s+/).filter((x) => /^\p{L}/u.test(x) && !/^(d[aeo]s?|e)$/i.test(x));
  return ((p[0]?.[0] ?? "?") + (p.length > 1 ? p[p.length - 1][0] : (p[0]?.[1] ?? ""))).toUpperCase();
}

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

export function mascaraTelefone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  const meio = d.length > 10 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}${d.length > meio ? `-${d.slice(meio)}` : ""}`;
}

/** Como o número aparece nos filtros. O histórico enviado por arquivo não tem telefone. */
export const nomeDoNumero = (n: { origem: string; telefone: string }) => (n.origem === "arquivo" ? "Arquivo" : mascaraTelefone(n.telefone));

export function mascaraCnpj(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
}

export function mascaraCpf(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** CPF até 11 dígitos, CNPJ daí em diante. */
export const mascaraDocumento = (v: string) => (v.replace(/\D/g, "").length <= 11 ? mascaraCpf(v) : mascaraCnpj(v));
