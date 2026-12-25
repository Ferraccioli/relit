import { preco } from "./dinheiro.ts";
import { duracao } from "./tempo.ts";

// Proposta de tela para Google Ads e Meta Ads. As campanhas e os custos daqui são fictícios e só aparecem em clínica
// de demonstração. Quando a integração existir, a API entrega `Anuncios` pronto e `repartir` sai.

export const PLATAFORMAS = { meta: "Meta Ads", google: "Google Ads" } as const;
export type Plataforma = keyof typeof PLATAFORMAS;
export type ContaDeAnuncio = { plataforma: Plataforma; desde: Date };

export type LinhaDeAnuncio = {
  id: string;
  nome: string;
  plataforma: Plataforma;
  investimento: number;
  conversas: number;
  agendaram: number;
  taxa: number | null;
  porConversa: number | null;
  porAgendamento: number | null;
  /** Primeira resposta no horário, em minutos. */
  resposta: number | null;
};
export type Anuncios = {
  campanhas: LinhaDeAnuncio[];
  plataformas: LinhaDeAnuncio[];
  total: Omit<LinhaDeAnuncio, "id" | "nome" | "plataforma">;
  /** Conversas de anúncio sem campanha identificada. */
  semCampanha: number;
  /** Plataformas que a clínica ainda não conectou. */
  faltam: Plataforma[];
};

/** `parte` é a fatia das conversas de anúncio; `marca` e `demora` comparam a campanha com a média delas. */
const CAMPANHAS: { id: string; nome: string; plataforma: Plataforma; parte: number; custo: number; marca: number; demora: number }[] = [
  { id: "m1", nome: "Pterígio, mensagem no WhatsApp", plataforma: "meta", parte: 0.3, custo: 14, marca: 1.25, demora: 0.8 },
  { id: "m2", nome: "Catarata, avaliação", plataforma: "meta", parte: 0.18, custo: 23, marca: 0.6, demora: 1.8 },
  { id: "m3", nome: "Consulta de rotina", plataforma: "meta", parte: 0.12, custo: 11, marca: 0.9, demora: 1 },
  { id: "g1", nome: "Pesquisa, cirurgia de pterígio", plataforma: "google", parte: 0.19, custo: 19, marca: 1.3, demora: 0.9 },
  { id: "g2", nome: "Pesquisa, cirurgia de catarata", plataforma: "google", parte: 0.14, custo: 31, marca: 0.8, demora: 1.1 },
];

/** Divide `total` pelos pesos em números inteiros que somam `total`. */
function dividir(total: number, pesos: number[]) {
  const soma = pesos.reduce((s, p) => s + p, 0);
  if (!soma) return pesos.map(() => 0);
  const exatos = pesos.map((p) => (total * p) / soma);
  const inteiros = exatos.map(Math.floor);
  const falta = total - inteiros.reduce((s, n) => s + n, 0);
  const ordem = exatos.map((x, i) => [x - inteiros[i], i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of ordem.slice(0, falta)) inteiros[i]++;
  return inteiros;
}

const custos = (l: { investimento: number; conversas: number; agendaram: number; resposta: number | null }) => ({
  ...l,
  taxa: l.conversas ? l.agendaram / l.conversas : null,
  porConversa: l.conversas ? l.investimento / l.conversas : null,
  porAgendamento: l.agendaram ? l.investimento / l.agendaram : null,
});

const juntar = (l: LinhaDeAnuncio[]) => {
  const soma = (f: (x: LinhaDeAnuncio) => number) => l.reduce((s, x) => s + f(x), 0);
  const conversas = soma((x) => x.conversas);
  const comResposta = l.some((x) => x.resposta !== null) && conversas > 0;
  return custos({ investimento: soma((x) => x.investimento), conversas, agendaram: soma((x) => x.agendaram), resposta: comResposta ? soma((x) => (x.resposta ?? 0) * x.conversas) / conversas : null });
};

/** Reparte as conversas de anúncio do mês, que são as do relatório, entre as campanhas fictícias. `null` sem conta conectada. */
export function repartir(o: { conversas: number; agendaram: number; resposta: number | null }, contas: ContaDeAnuncio[]): Anuncios | null {
  if (!contas.length) return null;
  const perdida = 1 - CAMPANHAS.reduce((s, c) => s + c.parte, 0);
  const conversas = dividir(o.conversas, [...CAMPANHAS.map((c) => c.parte), perdida]);
  const agendaram = dividir(o.agendaram, [...CAMPANHAS.map((c, i) => conversas[i] * c.marca), conversas[CAMPANHAS.length]]).map((n, i) => Math.min(n, conversas[i]));
  const ligadas = new Set(contas.map((c) => c.plataforma));
  const campanhas = CAMPANHAS.map((c, i) => ({
    id: c.id,
    nome: c.nome,
    plataforma: c.plataforma,
    ...custos({ investimento: conversas[i] * c.custo, conversas: conversas[i], agendaram: agendaram[i], resposta: conversas[i] && o.resposta !== null ? o.resposta * c.demora : null }),
  }))
    .filter((c) => ligadas.has(c.plataforma) && c.conversas)
    .sort((a, b) => b.investimento - a.investimento);
  const total = juntar(campanhas);
  const plataformas = Object.keys(PLATAFORMAS) as Plataforma[];
  return {
    campanhas,
    plataformas: plataformas.filter((p) => ligadas.has(p)).map((p) => ({ id: p, nome: PLATAFORMAS[p], plataforma: p, ...juntar(campanhas.filter((c) => c.plataforma === p)) })),
    total,
    semCampanha: o.conversas - total.conversas,
    faltam: plataformas.filter((p) => !ligadas.has(p)),
  };
}

/** Menos que isso é pouco para comparar uma campanha com outra. */
const MINIMO = 5;

/** A campanha que mais foge da média da clínica, e se o que pesa é a resposta. `null` sem base para comparar. */
export function leituraDosAnuncios({ campanhas, total }: Anuncios) {
  const base = campanhas.filter((c) => c.conversas >= MINIMO);
  const nenhuma = base.find((c) => !c.agendaram);
  if (nenhuma) return `Nenhuma das ${nenhuma.conversas} conversas de “${nenhuma.nome}” virou agendamento. Vale ler onde elas pararam antes de investir mais.`;
  const media = total.porAgendamento;
  if (base.length < 2 || media === null) return null;
  const caras = base.filter((c) => c.porAgendamento! >= media * 1.5).sort((a, b) => b.porAgendamento! - a.porAgendamento!);
  if (!caras.length) return "As campanhas trazem agendamento a um custo parecido.";
  const conta = (c: LinhaDeAnuncio) => `Cada agendamento de “${c.nome}” custa ${preco(c.porAgendamento!)}, contra ${preco(media)} na média.`;
  const lenta = caras.find((c) => c.resposta !== null && total.resposta !== null && c.resposta > total.resposta * 1.5);
  return lenta
    ? `${conta(lenta)} A primeira resposta também demora mais: ${duracao(lenta.resposta)}, contra ${duracao(total.resposta)}. Vale corrigir a resposta antes de mexer na verba.`
    : `${conta(caras[0])} Vale comparar com o valor do serviço antes de mexer na verba.`;
}
