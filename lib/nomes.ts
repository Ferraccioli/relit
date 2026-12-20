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

/** CPF ou CNPJ sem pontuação. Desde julho de 2026 o CNPJ novo pode ter letras. */
export const soDocumento = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, "");

export function mascaraCnpj(v: string) {
  const d = soDocumento(v).slice(0, 14);
  return [d.slice(0, 2), d.slice(2, 5) && `.${d.slice(2, 5)}`, d.slice(5, 8) && `.${d.slice(5, 8)}`, d.slice(8, 12) && `/${d.slice(8, 12)}`, d.slice(12) && `-${d.slice(12)}`].join("");
}

/** Confere os dois dígitos verificadores. Letra vale o código ASCII menos 48, como a Receita define. */
export function cnpjValido(v: string) {
  const d = soDocumento(v);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(.)\1+$/.test(d)) return false;
  const digito = (base: string) => {
    const resto = [...base].reduce((s, x, i) => s + (x.charCodeAt(0) - 48) * (2 + ((base.length - 1 - i) % 8)), 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const primeiro = digito(d.slice(0, 12));
  return d.endsWith(`${primeiro}${digito(d.slice(0, 12) + primeiro)}`);
}

export function mascaraCpf(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** CPF até 11 dígitos, CNPJ daí em diante ou quando tem letra. */
export const mascaraDocumento = (v: string) => (/^\d{0,11}$/.test(soDocumento(v)) ? mascaraCpf(v) : mascaraCnpj(v));
