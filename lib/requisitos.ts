export const REQUISITOS: [rotulo: string, cumpre: (s: string) => boolean][] = [
  ["8 caracteres ou mais", (s) => s.length >= 8],
  ["Uma letra maiúscula", (s) => /[A-ZÀ-Ý]/.test(s)],
  ["Um número", (s) => /[0-9]/.test(s)],
  ["Um símbolo, como ! ou @", (s) => /[^A-Za-zÀ-ÿ0-9\s]/.test(s)],
];

export const senhaForte = (s: string) => REQUISITOS.every(([, cumpre]) => cumpre(s));
