const reais = (v: number, casas = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const mil = (v: number) => (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** "R$ 1.500" */
export const preco = (v: number) => `R$ ${reais(v)}`;
/** "R$ 1.500,00" */
export const precoCheio = (v: number) => `R$ ${reais(v, 2)}`;

/** "R$ 20,9 mil", ou o valor cheio abaixo de mil. */
export const valorCurto = (v: number) => (v < 1000 ? preco(v) : `R$ ${mil(v)} mil`);

/** "R$ 29 a 38 mil". A partir de 10 mil arredonda para mil inteiro, salvo quando `fino`. */
export function faixa([de, ate]: [number, number], fino = false) {
  if (ate < 1000) return `R$ ${reais(de)} a ${reais(ate)}`;
  const passo = fino || ate < 10_000 ? 100 : 1000;
  const a = Math.round(de / passo) * passo;
  const b = Math.round(ate / passo) * passo;
  if (a < 1000) return `R$ ${reais(a)} a ${reais(b)}`;
  return `R$ ${mil(a)} a ${mil(b)} mil`;
}

/** Linha da conta de valor em texto: serviço, quantos pararam, taxa, quanto vale quem marca e quanto pode entrar. */
export const contaDaLinha = (l: { servico: { nome: string }; parados: number; taxa: { de: number; ate: number }; vale: number; valor: [number, number] }) => [l.servico.nome, reais(l.parados), `${l.taxa.de} a ${l.taxa.ate} em 10`, preco(Math.round(l.vale)), faixa(l.valor, true)];
