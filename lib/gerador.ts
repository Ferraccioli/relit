import { DIA, MIN, dataCurta, inicioDoDia, partes, saudacao } from "./tempo.ts";
import { estaAberta, expedienteDoDia, type Analise, type Expediente, type Mensagem } from "./motor.ts";

// Conversas fictícias de uma clínica de oftalmologia. A mesma semente e o mesmo dia dão sempre as mesmas conversas,
// então o WhatsApp simulado continua recebendo mensagens com o passar dos dias.

type Assunto = "pterígio" | "catarata" | "consulta" | null;
type Nota = Partial<Analise> & { ondeParou: string; motivo: string; mensagem: string };
/** Quem fala, o que fala e a leitura da conversa depois desta fala. Sem leitura própria, vale a anterior. */
type Fala = [de: "p" | "c", texto: string, nota?: Nota];
type Roteiro = { peso: number; assunto: Assunto; pedido: string; falas: Fala[] };

export type Leitura = Analise & { assunto: Assunto };
export type ConversaFicticia = { chave: string; nome: string; anuncio: boolean; mensagens: (Mensagem & { leitura: Leitura })[] };

const OI = "{oi}! Aqui é da {clinica}.";
const PTERIGIO = "O pterígio é aquela pelezinha que cresce no olho. Vamos marcar sua avaliação?";

const ROTEIROS: Roteiro[] = [
  {
    peso: 11, assunto: "pterígio", pedido: "Pterígio",
    falas: [
      ["p", "Boa tarde, vocês operam pterígio?", { ondeParou: "Perguntou se opera pterígio", motivo: "Perguntou se a clínica opera pterígio.", mensagem: `${OI} Operamos, sim. O primeiro passo é a avaliação com o médico. Prefere manhã ou tarde?`, causa: "demora" }],
      ["c", "Operamos, sim! A cirurgia é {pterigio}, em até 12x. Quer marcar a avaliação?", { ondeParou: "Recebeu o preço e parou", motivo: "Perguntou de pterígio e parou depois do preço.", mensagem: `${OI} Conseguiu ver o valor da cirurgia de pterígio? Dá para dividir em até 12x. Quer marcar a avaliação?`, causa: "preco", pergunta: "preco" }],
      ["p", "Quero sim. Tem essa semana?"],
      ["c", "Tenho {d1} às 14h20. Pode ser?", { chance: "alta", ondeParou: "Faltou confirmar o horário", motivo: "Pediu horário e não confirmou o que a clínica ofereceu.", mensagem: `${OI} Ficou faltando confirmar sua avaliação de pterígio. Ainda quer marcar? Me diz o melhor dia.`, causa: "agenda" }],
      ["p", "Pode marcar"],
      ["c", "Marcado! {d1}, às 14h20. Chegue 10 minutos antes.", { ondeParou: "Agendou", motivo: "Avaliação de pterígio marcada.", mensagem: "", agendou: true, agendadoPara: "{d1}, 14h20", causa: null }],
    ],
  },
  {
    peso: 9, assunto: "pterígio", pedido: "Preço da cirurgia",
    falas: [
      ["p", "Oi, quanto custa a cirurgia de pterígio?", { ondeParou: "Perguntou o preço e não teve resposta", motivo: "Perguntou o preço da cirurgia de pterígio e não teve resposta.", mensagem: `${OI} Desculpe a demora. A cirurgia de pterígio é {pterigio}, em até 12x. Quer marcar a avaliação?`, causa: "demora", pergunta: "preco" }],
      ["c", "Olá! A cirurgia é {pterigio}, em até 12x no cartão. Quer marcar a avaliação?", { ondeParou: "Recebeu o preço e parou", motivo: "Perguntou o preço da cirurgia de pterígio e parou depois do valor.", mensagem: `${OI} Vi que você perguntou da cirurgia de pterígio. Dá para dividir em até 12x. Ficou alguma dúvida sobre o valor?`, causa: "preco", pergunta: "preco" }],
    ],
  },
  {
    peso: 6, assunto: "pterígio", pedido: "Pterígio",
    falas: [["p", "Quero fazer a avaliação do pterígio", { chance: "alta", ondeParou: "Pediu a avaliação e não teve resposta", motivo: "Pediu avaliação de pterígio e não teve resposta.", mensagem: `${OI} Desculpe a demora. Vamos marcar sua avaliação de pterígio? Fica melhor de manhã ou à tarde?`, causa: "demora" }]],
  },
  {
    peso: 6, assunto: "pterígio", pedido: "Pterígio",
    falas: [
      ["p", "Bom dia, quero marcar avaliação do pterígio", { chance: "alta", ondeParou: "Pediu a avaliação e não teve resposta", motivo: "Pediu avaliação de pterígio e não teve resposta.", mensagem: `${OI} Desculpe a demora. Vamos marcar sua avaliação de pterígio? Fica melhor de manhã ou à tarde?`, causa: "demora" }],
      ["c", "Bom dia! Tenho {d1} às 15h20 ou {d2} às 9h. Qual prefere?", { chance: "alta", ondeParou: "Não escolheu o horário", motivo: "Pediu avaliação de pterígio e não escolheu o horário.", mensagem: `${OI} Ainda quer marcar a avaliação de pterígio? Me diz o melhor dia que eu procuro um horário.`, causa: "agenda" }],
      ["p", "{d1} às 15h20"],
      ["c", "Ótimo. Para confirmar, me manda nome completo e data de nascimento?", { chance: "alta", ondeParou: "Escolheu o horário e parou nos dados", motivo: "Escolheu {d1} e parou no pedido de dados.", mensagem: `${OI} Para confirmar sua avaliação de pterígio, só falta nome completo e data de nascimento. Me manda por aqui?`, causa: "sem-retorno" }],
    ],
  },
  {
    peso: 4, assunto: "pterígio", pedido: "Pterígio",
    falas: [
      ["p", "Boa tarde, qual o valor da cirurgia de pterígio?", { ondeParou: "Perguntou o preço e não teve resposta", motivo: "Perguntou o preço da cirurgia de pterígio e não teve resposta.", mensagem: `${OI} Desculpe a demora. A cirurgia de pterígio é {pterigio}, em até 12x. Quer marcar a avaliação?`, causa: "demora", pergunta: "preco" }],
      ["c", "Boa tarde! Fica {pterigio}, em até 12x.", { ondeParou: "Recebeu o preço e parou", motivo: "Perguntou o preço da cirurgia de pterígio e parou depois do valor.", mensagem: `${OI} Vi que você perguntou da cirurgia de pterígio. Dá para dividir em até 12x. Ficou alguma dúvida sobre o valor?`, causa: "preco", pergunta: "preco" }],
      ["p", "Esse valor dá certo. Onde fica?", { chance: "alta", ondeParou: "Aceitou o preço e perguntou onde fica", motivo: "Aceitou o valor, perguntou onde fica e ficou sem resposta.", mensagem: `${OI} Ficamos em {endereco}. Quer marcar a avaliação? Manhã ou tarde?`, causa: "demora", pergunta: "onde" }],
    ],
  },
  {
    peso: 2, assunto: "pterígio", pedido: "Pterígio",
    falas: [
      ["p", "Moro no interior, vocês fazem pterígio?", { ondeParou: "Perguntou se opera pterígio", motivo: "Mora no interior e perguntou se a clínica opera pterígio.", mensagem: `${OI} Operamos, sim. Como você vem de fora, posso encaixar a avaliação no dia da sua viagem. Quando você vem?`, causa: "demora" }],
      ["c", "Fazemos! Quando você consegue vir?"],
      ["p", "Vou semana que vem, te aviso"],
      ["c", "Combinado, fico no aguardo.", { chance: "baixa", ondeParou: "Ficou de avisar quando vem", motivo: "Vem do interior e ficou de avisar o dia.", mensagem: `${OI} Já sabe que dia você vem? Posso deixar sua avaliação de pterígio reservada.`, causa: "sem-retorno" }],
    ],
  },
  {
    peso: 7, assunto: "catarata", pedido: "Catarata",
    falas: [
      ["p", "Bom dia, gostaria de marcar consulta para catarata", { ondeParou: "Pediu consulta e não teve resposta", motivo: "Pediu consulta de catarata e não teve resposta.", mensagem: `${OI} Desculpe a demora. Vamos marcar a consulta de catarata? Fica melhor de manhã ou à tarde?`, causa: "demora" }],
      ["c", "Bom dia! Tenho {d1} às 9h40. Serve?", { chance: "alta", ondeParou: "Faltou confirmar o horário", motivo: "Pediu consulta de catarata e não confirmou o horário.", mensagem: `${OI} Ainda quer marcar a consulta de catarata? Me diz o melhor dia que eu procuro um horário.`, causa: "agenda" }],
      ["p", "Serve sim"],
      ["c", "Agendado: {d1}, às 9h40. Traga os óculos e os exames que tiver.", { ondeParou: "Agendou", motivo: "Consulta de catarata marcada.", mensagem: "", agendou: true, agendadoPara: "{d1}, 9h40", causa: null }],
    ],
  },
  {
    peso: 5, assunto: "catarata", pedido: "Catarata",
    falas: [
      ["p", "Vocês tratam catarata?", { ondeParou: "Perguntou de catarata e não teve resposta", motivo: "Perguntou se a clínica trata catarata e não teve resposta.", mensagem: `${OI} Tratamos, sim. O primeiro passo é a consulta. Seria para você ou para um familiar?`, causa: "demora" }],
      ["c", "Tratamos, sim. A consulta é para o senhor ou para um familiar?", { ondeParou: "Parou em \"para o senhor?\"", motivo: "Catarata. Parou na pergunta \"para o senhor ou para um familiar?\".", mensagem: `${OI} Passando para saber se a consulta de catarata seria para o senhor ou para um familiar. Qual período fica melhor?`, causa: "sem-retorno" }],
    ],
  },
  {
    peso: 4, assunto: "catarata", pedido: "Catarata",
    falas: [
      ["p", "Meu pai precisa operar catarata, como funciona?", { ondeParou: "Perguntou de catarata e não teve resposta", motivo: "Perguntou da cirurgia de catarata do pai e não teve resposta.", mensagem: `${OI} O primeiro passo é a consulta do seu pai. Ele já tem diagnóstico de outro médico?`, causa: "demora" }],
      ["c", PTERIGIO, { ondeParou: "Recebeu o texto de pterígio", motivo: "Pediu catarata e recebeu o texto de pterígio.", mensagem: `${OI} Corrigindo minha mensagem: vi que o caso do seu pai é catarata. Ele já tem diagnóstico ou seria a primeira avaliação?`, causa: "outro", textoErrado: true }],
    ],
  },
  {
    peso: 4, assunto: "catarata", pedido: "Catarata",
    falas: [
      ["p", "Vocês atendem plano? É para cirurgia de catarata", { chance: "baixa", ondeParou: "Perguntou do plano e não teve resposta", motivo: "Perguntou se aceita plano para catarata e não teve resposta.", mensagem: `${OI} O atendimento é particular. A consulta é {consulta}, em até 6x. Quer marcar?`, causa: "demora", pergunta: "convenio" }],
      ["c", "Olá! Nosso atendimento é particular. A consulta é {consulta}.", { chance: "baixa", ondeParou: "Perguntou se aceita plano", motivo: "Queria usar o plano na cirurgia de catarata e parou quando soube que é particular.", mensagem: `${OI} Sobre a catarata: o atendimento é particular, mas a consulta sai por {consulta} em até 6x. Quer que eu veja um horário?`, causa: "convenio", pergunta: "convenio" }],
    ],
  },
  {
    peso: 3, assunto: "catarata", pedido: "Catarata",
    falas: [
      ["p", "Boa noite. Queria um horário para minha mãe, ela está com catarata", { chance: "alta", ondeParou: "Pediu horário para a mãe", motivo: "Pediu horário de catarata para a mãe e não teve resposta.", mensagem: `${OI} Desculpe a demora. Vamos marcar a consulta da sua mãe? Fica melhor de manhã ou à tarde?`, causa: "demora", pergunta: "horario" }],
    ],
  },
  {
    peso: 10, assunto: "consulta", pedido: "Consulta",
    falas: [
      ["p", "Oi, quero marcar uma consulta", { ondeParou: "Pediu consulta e não teve resposta", motivo: "Pediu uma consulta e não teve resposta.", mensagem: `${OI} Desculpe a demora. A consulta completa é {consulta}, em até 6x. Prefere manhã ou tarde?`, causa: "demora" }],
      ["c", "Oi! A consulta completa é {consulta}. Prefere manhã ou tarde?", { ondeParou: "Não escolheu o período", motivo: "Pediu consulta e não escolheu manhã ou tarde.", mensagem: `${OI} Ainda quer marcar sua consulta? Me diz se prefere manhã ou tarde.`, causa: "sem-retorno" }],
      ["p", "De manhã"],
      ["c", "Tenho {d1} às 10h, pode ser?", { chance: "alta", ondeParou: "Faltou confirmar o horário", motivo: "Pediu consulta de manhã e não confirmou o horário.", mensagem: `${OI} Faltou confirmar sua consulta de manhã. Qual dia fica melhor?`, causa: "agenda" }],
      ["p", "Pode"],
      ["c", "Combinado, {d1} às 10h. Até lá!", { ondeParou: "Agendou", motivo: "Consulta marcada.", mensagem: "", agendou: true, agendadoPara: "{d1}, 10h", causa: null }],
    ],
  },
  {
    peso: 6, assunto: "consulta", pedido: "Preço da consulta",
    falas: [
      ["p", "Quanto é a consulta?", { ondeParou: "Perguntou o preço e não teve resposta", motivo: "Perguntou o preço da consulta e não teve resposta.", mensagem: `${OI} Desculpe a demora. A consulta completa é {consulta}, em até 6x. Prefere manhã ou tarde?`, causa: "demora", pergunta: "preco" }],
      ["c", "A consulta completa é {consulta}, em até 6x.", { ondeParou: "Recebeu o preço e parou", motivo: "Perguntou o preço da consulta e parou depois do valor.", mensagem: `${OI} A consulta de {consulta} pode ser dividida em até 6x. Quer que eu veja um horário?`, causa: "preco", pergunta: "preco" }],
    ],
  },
  {
    peso: 6, assunto: "consulta", pedido: "Consulta",
    falas: [
      ["p", "Vocês ficam onde?", { ondeParou: "Perguntou onde fica", motivo: "Perguntou onde a clínica fica e não teve resposta.", mensagem: `${OI} Ficamos em {endereco}. Quer marcar uma consulta?`, causa: "demora", pergunta: "onde" }],
      ["c", "Ficamos em {endereco}. Quer marcar uma consulta?", { chance: "baixa", ondeParou: "Recebeu o endereço e parou", motivo: "Perguntou onde a clínica fica e parou depois do endereço.", mensagem: `${OI} Conseguiu ver onde ficamos? Se quiser, já marco sua consulta. Manhã ou tarde?`, causa: "sem-retorno", pergunta: "onde" }],
    ],
  },
  {
    peso: 3, assunto: "consulta", pedido: "Consulta",
    falas: [
      ["p", "Tem consulta hoje à tarde?", { chance: "alta", ondeParou: "Pediu horário à tarde", motivo: "Pediu consulta à tarde e não teve resposta.", mensagem: `${OI} Desculpe a demora. Vamos marcar sua consulta à tarde? Qual dia fica melhor?`, causa: "demora", pergunta: "horario" }],
      ["c", "Hoje não tenho mais, só {d2}.", { ondeParou: "Não tinha horário no dia", motivo: "Queria consulta à tarde no mesmo dia e não tinha vaga.", mensagem: `${OI} No dia que você pediu não tinha vaga. Ainda quer marcar sua consulta à tarde? Me diz o melhor dia.`, causa: "agenda", pergunta: "horario" }],
    ],
  },
  {
    peso: 4, assunto: null, pedido: "Só cumprimentou",
    falas: [["p", "Boa tarde", { chance: "baixa", ondeParou: "Mandou só boa tarde", motivo: "Mandou só boa tarde e não teve resposta.", mensagem: `${OI} Como posso te ajudar? É sobre pterígio, catarata ou uma consulta de rotina?`, indefinida: true, comercial: false, causa: "demora" }]],
  },
  {
    peso: 5, assunto: null, pedido: "Resultado de exame",
    falas: [
      ["p", "Bom dia, meu exame já ficou pronto?", { ondeParou: "Perguntou do exame", motivo: "Perguntou do resultado de um exame.", mensagem: "", comercial: false, causa: null }],
      ["c", "Bom dia! Já está pronto, pode buscar na recepção."],
      ["p", "Obrigada"],
    ],
  },
  {
    peso: 3, assunto: null, pedido: "Remarcação",
    falas: [
      ["p", "Preciso remarcar minha consulta de amanhã", { ondeParou: "Pediu para remarcar", motivo: "Já é paciente e pediu para remarcar.", mensagem: "", comercial: false, causa: null }],
      ["c", "Sem problema. Passei para {d2} às 11h, tudo bem?"],
      ["p", "Tudo bem"],
    ],
  },
  {
    peso: 2, assunto: null, pedido: "Fornecedor",
    falas: [
      ["p", "Olá, trabalho com material hospitalar, com quem falo sobre compras?", { ondeParou: "Fornecedor", motivo: "Oferta de fornecedor.", mensagem: "", comercial: false, causa: null }],
      ["c", "Pode mandar a apresentação por e-mail, por favor."],
    ],
  },
];
const PESO_TOTAL = ROTEIROS.reduce((s, r) => s + r.peso, 0);

const NOMES = "Rosilene Antônio Josué Raimundo Lucinete Edivaldo Marlene Domingos Cícero Terezinha Neide Benedito Francisca Cleide Sebastião Ivone Ribamar Creuza Valdir Socorro Conceição Osvaldo Iracema Nilton Dalva Geraldo Luzia Jandira Adalberto Zuleide Celso Aparecida Edson Marta Joana Roberto Sueli Wagner Vera Leandro Patrícia Renan Tânia Jorge Elza Hamilton Graça Nonato Regina Fábio".split(" ");
const SOBRENOMES = "Araújo Reis Pinheiro Barros Costa Diniz Aires Amorim Porto Fontes Lopes Melo Ramos Meireles Lima Cardoso Matos Sousa Ferreira Nogueira Cutrim Viana Serra Pacheco Moraes Bezerra Galvão Teles Brandão Coelho Rabelo Mendes Furtado Pereira Garcês Muniz Santos Correia Rocha Frazão".split(" ");

/** Conversas por hora, de 7h a 22h, num dia de semana e no fim de semana. */
const PESO_HORA = { semana: [3, 5, 8, 9, 7, 5, 4, 4, 4, 5, 6, 8, 10, 9, 6, 3], sabado: [1, 2, 3, 4, 6, 8, 9, 10, 10, 9, 8, 6, 4, 3, 2, 1], domingo: [1, 1, 1, 1, 2, 3, 4, 5, 6, 6, 6, 6, 5, 4, 3, 2] };

function sorteador(texto: string) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function porPeso(pesos: number[], r: number) {
  let alvo = r * pesos.reduce((a, b) => a + b, 0);
  return Math.max(0, pesos.findIndex((p) => (alvo -= p) < 0));
}

export type Cenario = { clinica: string; endereco: string; precos: { pterigio: string; catarata: string; consulta: string }; expediente: Expediente };

/** Conversas que começam no dia de `dia`, com todas as mensagens delas, inclusive as que ainda vão acontecer. */
export function conversasDoDia(semente: string, dia: Date, c: Cenario): ConversaFicticia[] {
  const zero = inicioDoDia(dia);
  const s = partes(zero).semana;
  const sorte = sorteador(`${semente}:${zero.toISOString()}`);
  const quantas = (s === 0 ? 3 : s === 6 ? 6 : 6) + Math.floor(sorte() * 3) - 1;
  const horas = s === 0 ? PESO_HORA.domingo : s === 6 ? PESO_HORA.sabado : PESO_HORA.semana;
  return Array.from({ length: quantas }, (_, i) => {
    const inicio = new Date(zero.getTime() + (7 + porPeso(horas, sorte())) * 60 * MIN + Math.floor(sorte() * 60) * MIN);
    const roteiro = ROTEIROS[porPeso(ROTEIROS.map((r) => r.peso / PESO_TOTAL), sorte())];
    const semNome = sorte() < 0.06;
    const nome = `${NOMES[Math.floor(sorte() * NOMES.length)]} ${SOBRENOMES[Math.floor(sorte() * SOBRENOMES.length)]}`;
    const final = String(Math.floor(sorte() * 9000) + 1000);
    const anuncio = roteiro.assunto !== null && Number(final) % 10 < 6;
    return { chave: `${zero.toISOString().slice(0, 10)}-${i}-${final}`, anuncio, nome: semNome ? `Final ${final}` : nome, mensagens: encenar(roteiro, inicio, sorte, c) };
  });
}

/** Dia em que a conversa fictícia começou, lido da chave dela. */
export const diaDaChave = (chave: string) => new Date(`${chave.slice(0, 10)}T12:00:00-03:00`);

const SEGUE = { indefinida: false, comercial: true, mensagem: "" };
/** Como o paciente responde à retomada, com o peso de cada jeito. `null` é quem não responde. */
const RESPOSTAS: { peso: number; falas: Fala[] | null }[] = [
  {
    peso: 34,
    falas: [
      ["p", "Oi! Quero sim, ainda não marquei", { ...SEGUE, chance: "alta", causa: "demora", mensagem: `${OI} Que bom que você ainda quer marcar! Fica melhor de manhã ou à tarde?`, ondeParou: "Disse que ainda quer marcar", motivo: "Respondeu à retomada e disse que ainda quer marcar." }],
      ["c", "Que bom! Tenho {d1} às 9h. Pode ser?", { ...SEGUE, chance: "alta", causa: "agenda", ondeParou: "Faltou confirmar o horário", motivo: "Respondeu à retomada e não confirmou o horário." }],
      ["p", "Pode marcar"],
      ["c", "Marcado: {d1}, às 9h. Até lá!", { ...SEGUE, agendou: true, agendadoPara: "{d1}, 9h", causa: null, ondeParou: "Agendou", motivo: "Marcou depois da retomada." }],
    ],
  },
  {
    peso: 14,
    falas: [
      ["p", "Obrigado, mas achei caro. Vou deixar para depois", { ...SEGUE, naoVaiMarcar: true, chance: "baixa", causa: "preco", pergunta: "preco", ondeParou: "Achou caro", motivo: "Achou caro e deixou para depois." }],
      ["c", "Entendo. Se mudar de ideia, é só chamar por aqui."],
    ],
  },
  {
    peso: 9,
    falas: [
      ["p", "Só consigo ir à noite, vocês atendem?", { ...SEGUE, causa: "agenda", pergunta: "horario", mensagem: `${OI} À noite a gente não atende. De manhã cedo dá para você?`, ondeParou: "Pediu horário à noite", motivo: "Só consegue ir à noite." }],
      ["c", "À noite a gente não atende. De manhã cedo dá para você?"],
      ["p", "Não consigo, trabalho o dia todo", { ...SEGUE, naoVaiMarcar: true, chance: "baixa", causa: "agenda", pergunta: "horario", ondeParou: "O horário não serviu", motivo: "Só conseguia ir à noite." }],
    ],
  },
  {
    peso: 9,
    falas: [
      ["p", "Já marquei em outra clínica, obrigado", { ...SEGUE, naoVaiMarcar: true, chance: "baixa", causa: "concorrente", ondeParou: "Marcou em outro lugar", motivo: "Já tinha marcado em outra clínica." }],
      ["c", "Tudo bem! Se precisar, estamos por aqui."],
    ],
  },
  {
    peso: 12,
    falas: [
      ["p", "Vou ver com a família e te falo", { ...SEGUE, causa: "sem-retorno", ondeParou: "Ficou de falar com a família", motivo: "Ficou de falar com a família e avisar." }],
      ["c", "Combinado, fico no aguardo."],
    ],
  },
  { peso: 22, falas: null },
];

/**
 * Continua a conversa depois da retomada da recepção: entra a mensagem enviada e, se o paciente responde, a resposta dele
 * em minutos. O mesmo item dá sempre a mesma resposta. O que o roteiro original previa para depois disso não acontece.
 */
export function continuar(x: ConversaFicticia, item: { id: string; feito_em: Date; mensagem: string }, c: Cenario): ConversaFicticia {
  const antes = x.mensagens.filter((m) => m.em <= item.feito_em);
  if (!antes.length) return x;
  const sorte = sorteador(item.id);
  const ultima = antes[antes.length - 1].leitura;
  const retomada = { de: "clinica" as const, em: item.feito_em, texto: item.mensagem.replace("{oi}", saudacao(item.feito_em)), leitura: ultima };
  const { falas } = RESPOSTAS[porPeso(RESPOSTAS.map((r) => r.peso), sorte())];
  if (!falas) return { ...x, mensagens: [...antes, retomada] };
  const responde = new Date(item.feito_em.getTime() + (3 + sorte() * 25) * MIN);
  const assunto = ultima.assunto ?? "consulta";
  const resposta = encenar({ peso: 0, assunto, pedido: ultima.assunto ? ultima.pedido : "Consulta", falas }, responde, sorte, c);
  return { ...x, mensagens: [...antes, retomada, ...resposta] };
}

function encenar(r: Roteiro, inicio: Date, sorte: () => number, c: Cenario) {
  const [d1, d2] = diasDeAgenda(inicio, c.expediente);
  const texto = (t: string) =>
    t
      .replaceAll("{clinica}", c.clinica)
      .replaceAll("{endereco}", c.endereco)
      .replaceAll("{pterigio}", c.precos.pterigio)
      .replaceAll("{catarata}", c.precos.catarata)
      .replaceAll("{consulta}", c.precos.consulta)
      .replaceAll("{d1}", d1)
      .replaceAll("{d2}", d2);
  let em = inicio;
  let nota: Nota | null = null;
  return r.falas.map(([de, fala, n], i) => {
    if (i > 0) em = de === "c" ? respostaDaClinica(em, sorte, c.expediente) : new Date(em.getTime() + (2 + sorte() * 35) * MIN);
    nota = n ?? nota;
    const leitura: Leitura = {
      comercial: true, indefinida: false, agendou: false, agendadoPara: null, naoVaiMarcar: false, chance: "media", causa: null, pergunta: null, textoErrado: false, trecho: texto(fala), confianca: "alta",
      ...nota!, pedido: r.pedido, assunto: r.assunto,
      motivo: texto(nota!.motivo), mensagem: texto(nota!.mensagem),
    };
    if (leitura.agendadoPara) leitura.agendadoPara = texto(leitura.agendadoPara);
    return { de: de === "p" ? ("contato" as const) : ("clinica" as const), em, texto: texto(fala), leitura };
  });
}

/** Com a clínica aberta responde em minutos, quase sempre até uma hora. Fechada, responde depois de abrir. */
function respostaDaClinica(em: Date, sorte: () => number, e: Expediente) {
  const atraso = Math.exp(1.2 + sorte() * 3.1) * MIN;
  const alvo = new Date(em.getTime() + atraso);
  if (estaAberta(em, e) && estaAberta(alvo, e)) return alvo;
  for (let i = 0; i < 12; i++) {
    const x = expedienteDoDia(new Date(inicioDoDia(em).getTime() + i * DIA), e);
    if (x && x[0] > em) return new Date(x[0].getTime() + (8 + sorte() * 70) * MIN);
  }
  return alvo;
}

/** Os dois próximos dias de atendimento, como "quinta, 17/12". */
function diasDeAgenda(de: Date, e: Expediente) {
  const nomes = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const achados: string[] = [];
  for (let i = 2; achados.length < 2 && i < 30; i++) {
    const dia = new Date(inicioDoDia(de).getTime() + i * DIA);
    if (expedienteDoDia(dia, e)) achados.push(`${nomes[partes(dia).semana]}, ${dataCurta(dia)}`);
  }
  return achados;
}

