import { type Analise, type Chance, ehCirurgia, type Mensagem, type Servico } from "./motor.ts";
import { preco } from "./dinheiro.ts";
import { veioDeAnuncio } from "./whatsapp.ts";

// Leitura de uma conversa por regras: palavras, ordem das falas e quem ficou devendo resposta. Nada sai do servidor.
// As regras nasceram de conversas reais de uma clínica de olhos. Serviço novo é reconhecido pelo nome que a clínica cadastrou.

export type DadosDaClinica = { nome: string; endereco: string; cidade: string };

/** Minúsculas, sem acento e sem letra enfeitada. Cumprimento sai, para "boa tarde" não virar pedido de horário. */
const simples = (t: string) =>
  t
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/(bom|boa)s? (dia|tarde|noite)s?\w*/g, " ")
    .replace(/<?mensagem (editada|apagada)>?/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(o+i+e?|ola|opa)\b[\s!,.]+(?=\S)/, "");

const DIA_DITO = /\b(segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje)\b|\bdia \d{1,2}\b|\b\d{1,2}\/\d{1,2}\b/;
const HORA = /\b\d{1,2} ?(h|hs|hrs|horas?)\b|\b\d{1,2}h\d{2}\b|\b\d{1,2}:\d{2}\b|\bmeio[- ]dia\b|\b[aà]s \d{1,2}\b/;
const PERIODO = /\b(manha|tarde|noite)\b/;
const MIDIA = /^(\[midia\]|\[mensagem indisponivel\]|<video note omitted>)$/;
const CORTESIA = /^(muito )?(ok+ )?(obrigad[oa]|brigad[oa]|obg|valeu|agradeco|gratidao|amem|deus (te |lhe )?abencoe)( \S+){0,3}$/;
const VAZIA = /^(o+i+e?|ola|opa|e ai|alo|tudo bem|tudo bom|como vai)*[\s!?.,]*(tudo (bem|bom))?$/;

const NAO_E_PACIENTE: [RegExp, string][] = [
  [/\b(exames?|laudo|resultado|receita)\b.*\b(pront[oa]s?|saiu|sairam|buscar|pegar|retirar)\b|\b(buscar|pegar|retirar)\b.*\b(exames?|laudo|resultado|receita)\b/, "Resultado de exame"],
  [/\b(fornecedor|representante (comercial|de)|material hospitalar|setor de compras|sobre compras|curriculo|vaga de (emprego|trabalho)|proposta comercial)\b/, "Fornecedor"],
  [/\b(nota fiscal|segunda via|comprovante|reembolso|atestado|declaracao)\b/, "Documento"],
];
const REMARCAR = /\b(remarcar|desmarcar|reagendar|cancelar|adiar|nao (vou|vai|poderei|posso) (poder |conseguir )?(ir|comparecer)|trocar o horario)\b/;

const PERGUNTA: [NonNullable<Analise["pergunta"]>, RegExp][] = [
  ["convenio", /\b(convenios?|planos?|unimed|bradesco|amil|hapvida|cassi|geap|sulamerica|ipam|sus)\b/],
  ["pagamento", /\b(parcel\w*|cartao|pix|a vista|forma de pagamento|divide\w*)\b/],
  ["onde", /\b(a?onde (e|fica\w*|voces|vcs|esta\w*)|fica\w* (a?onde|localizad\w*|em qual)|endereco|localizacao|qual (a )?cidade|que cidade|ponto de referencia|como chego)\b/],
  ["preco", /\b(quanto|preco|valor(es)?|custa|custo|orcamento|cobra\w*)\b/],
  ["horario", /\b(que dia|q dia|qual (o )?(dia|horario)|quais horarios|tem (vaga|horario|agenda|consulta)|quando (tem|posso|atende\w*)|dia e horario|essa semana|semana que vem tem|atende\w* (aos?|no|de|a) (sabado|domingo|noite)|hora (abre|atende))\b/],
];
const QUER_MARCAR = /\b(marcar|agendar|marca|agenda|encaixe|fazer (a|uma|minha) (avaliacao|consulta)|queria (um horario|uma consulta|passar))\b/;
const ACEITE = /^(sim|s|quero|pode|podemos|vamos|claro|certo|serve|combinado|fechado|perfeito|otimo|beleza|blz|ok|ta bom|tudo bem|isso|confirmo|confirmado|faz|pronto|da certo)\b/;
const PRECO_ACEITO = /\b(valor|preco)\b.*\b(da certo|ok|bom|otimo|cabe|tranquilo)\b|\bfaz sentido\b|\bcabe no (meu )?bolso\b/;

const RECUSA: [NonNullable<Analise["causa"]>, RegExp][] = [
  ["concorrente", /\bja (marquei|operei|agendei|resolvi|fechei)\b|\b(em )?outr[oa] (clinica|medic[oa]|lugar)\b.*\b(marquei|fiz|vou|fechei)\b|\b(marquei|fiz|fechei)\b.*\boutr[oa] (clinica|medic[oa]|lugar)\b/],
  ["preco", /\b(achei|muito|ta|esta|ficou) caro\b|\bnao tenho (condicoes|esse (valor|dinheiro)|como pagar)\b|\bfora do (meu )?orcamento\b|\bsem condicoes\b/],
  ["agenda", /\bnao consigo\b.*\b(trabalho|horario|nesse|nenhum)\b|\b(horario|dia) nao (da|serve)\b.*\b(deixa|obrigad)/],
  ["outro", /\b(nao (quero|tenho interesse|vou (querer|marcar|fazer|operar))|desisti|deixa (pra la|quieto)|sem interesse|foi engano|numero errado)\b/],
];
const ADIOU = /\b(te aviso|aviso (depois|voce|quando)|(te|lhe) falo|(entro|entrarei) em contato|vou (ver|falar|conversar|confirmar|pensar|me organizar|me programar|viajar)|depois (eu )?(marco|vejo|falo|te)|mais (pra|para) frente|(outro|proximo|nesse) mes|semana que vem|proxima semana|quando (eu )?(puder|receber|voltar)|deixar (para|pra) depois|no momento nao)\b/;

const CONFIRMOU = /\b(re)?(agendamento|consulta|avaliacao|horario|atendimento)\b[^.?!]{0,40}\b(realizad[oa] com sucesso|(re)?(agendad|marcad|confirmad)[oa])\b|^\W*(re)?(agendad|marcad|remarcad|reagendad|confirmad)[oa]\b|\b(re)?(agendad|marcad|remarcad|reagendad)[oa] com sucesso\b|\bfic(ou|a) (re)?(agendad|marcad|confirmad)[oa]\b|\b(lembrar|lembrete) d[oae] (seu|sua) (atendimento|consulta|avaliacao|horario)\b|\bte esper(o|amos) (na|no|dia|amanha|segunda|terca|quarta|quinta|sexta|sabado)\b/;
const HORARIO_MARCADO_E_REGRA = /\b(mediante|por|com) (horario|hora) (agendad|marcad)[oa]\b/;
const FECHOU_CURTO = /^\W*(combinado|perfeito|otimo|maravilha|certo|fechado|tudo certo)\b/;
const OFERTA = /\b(tenho|temos|disponibilidade|disponivel|horarios?|pode ser|podemos|serve|prefere|melhor|consegue|encaix\w*)\b/;
const PEDIU_DADOS = /\b(nome completo|data de nascimento|cpf|seus dados|preencha)\b/;
const PEDIU_PERIODO = /\b(manha|tarde)\b[^?]{0,40}\b(ou|e)\b[^?]{0,30}\b(manha|tarde)\b/;
const DEU_PRECO = /r\$ ?\d|\b\d+ reais\b/;
const DEU_ENDERECO = /\b(ficamos|estamos localizados|nosso endereco|av\.|avenida|rua)\b|\bsala \d/;
const SEM_CONVENIO = /\b(nao (atende|aceita|trabalha)\w*[^.]{0,30}(convenio|plano)|atendimento e (so |somente |apenas )?particular|somente particular|so particular|apenas particular)\b/;

const COMUNS = new Set("cirurgia consulta completa completo avaliacao procedimento tratamento aplicacao sessao exame retorno primeira particular geral para com dos das".split(" "));
/** Como as pessoas escrevem, para o nome que a fala traz de um jeito que a distância entre letras não pega. */
const APELIDOS: [RegExp, RegExp][] = [
  [/pterig/, /\bp[ie]?t[ei]r[ie]+[gjd]\w*|\bterigio\b|\bcarn(?:e|inh)\w* (n?[do]o? )?(meu |olho)|\bcarnosidade|\bpelezinha/],
  [/catarat/, /\bcatarat\w*|\bcataras?ta\b/],
  [/botox|toxina/, /\bbotox\b|\btoxina\b/],
];

function distancia(a: string, b: string) {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    linha = nova;
  }
  return linha[b.length];
}

/** Reconhece de que serviço uma fala trata. Só o que tem nome próprio conta: "consulta" e "cirurgia" sozinhas não dizem qual. */
function reconhecedor(servicos: Servico[]) {
  const chaves = servicos.map((s) => {
    const nome = simples(s.nome);
    return { s, palavras: nome.split(/\W+/).filter((p) => p.length > 3 && !COMUNS.has(p)), apelido: APELIDOS.find(([n]) => n.test(nome))?.[1] };
  });
  return (texto: string) => {
    const palavras = texto.split(/\W+/);
    const parece = (p: string) => palavras.some((x) => x === p || (p.length > 5 && x[0] === p[0] && Math.abs(x.length - p.length) < 3 && distancia(x, p) <= (p.length > 7 ? 2 : 1)));
    return chaves.filter((c) => c.apelido?.test(texto) || c.palavras.some(parece)).map((c) => c.s);
  };
}

const nomeCurto = (s: Servico) => {
  const n = s.nome.replace(/^(cirurgia|consulta|procedimento|tratamento) (de|da|do|para) /i, "").replace(/ complet[oa]$/i, "");
  return n[0].toUpperCase() + n.slice(1);
};
const minusculo = (t: string) => t[0].toLowerCase() + t.slice(1);
const cortar = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);

/** Onde a conversa parou: o que a tela mostra, o que aconteceu e o que a recepção manda para retomar. */
type Ponto = { onde: string; motivo: string; mensagem: string; causa: Analise["causa"]; chance: Chance; certeza: Analise["confianca"] };

/** Lê um episódio. As mensagens vêm em ordem; as automáticas não contam como fala da clínica. */
export function lerEpisodio(mensagens: Mensagem[], clinica: DadosDaClinica, servicos: Servico[]): { analise: Analise; servico_id: string | null } {
  const falas = mensagens.filter((m) => !m.automatica).map((m) => ({ de: m.de, original: m.texto.trim(), t: simples(m.texto) }));
  const doServico = reconhecedor(servicos);
  const cirurgias = servicos.filter((s) => ehCirurgia(s.nome));
  const consulta = servicos.find((s) => /consult|avalia/i.test(s.nome)) ?? null;

  // O que se sabe até cada fala. A conversa é relida do começo, porque um "sim" só vale pelo que veio antes dele.
  let pedido: Servico | null = null;
  const doAnuncio = doServico(mensagens.filter((m) => m.automatica && veioDeAnuncio(m.texto)).map((m) => simples(m.texto)).join(" "));
  if (doAnuncio.length === 1) pedido = doAnuncio[0];
  let daClinica: Servico | null = null;
  let acertou = false;
  let pergunta: Analise["pergunta"] = null;
  let quisMarcar = false;
  let falouDeHorario = false;
  let ofereceu = false;
  let escolheu = false;
  let aceitouPreco = false;
  let semConvenio = false;
  let marcado = false;
  let jaMarcou = false;
  let quando: string | null = null;
  let opcoes: string[] = [];
  let recusa: NonNullable<Analise["causa"]> | null = null;
  let adiou = false;
  let remarca = false;
  let mandouDados = false;
  let pediuDados = false;
  let perguntouPreco = false;
  let convidou = false;
  let querMesmo = false;
  let naoEPaciente: string | null = null;
  let disseAlgo = false;

  for (const [i, f] of falas.entries()) {
    if (!f.t || MIDIA.test(f.t)) continue;
    if (f.de === "clinica") {
      const citados = doServico(f.t);
      if (citados.length === 1) daClinica = citados[0];
      if (pedido && citados.includes(pedido)) acertou = true;
      const pergunta = f.original.includes("?");
      const temHora = HORA.test(f.t) || DIA_DITO.test(f.t);
      const confirmou = !HORARIO_MARCADO_E_REGRA.test(f.t) && CONFIRMOU.test(f.t) && !/\b(podemos|posso|deseja|gostaria|quer|vamos)\b/.test(f.t);
      if (confirmou || (escolheu && !pediuDados && temHora && FECHOU_CURTO.test(f.t) && !pergunta)) {
        marcado = jaMarcou = true;
        quando = horariosDe(f.t)[0] ?? quando;
        recusa = null;
        adiou = remarca = ofereceu = escolheu = pediuDados = mandouDados = false;
      } else {
        if (PEDIU_DADOS.test(f.t)) pediuDados = true;
        const ditos = horariosDe(f.t);
        if (ditos.length === 1 && ditos[0].includes(",")) quando = ditos[0];
        if (temHora && OFERTA.test(f.t)) {
          ofereceu = true;
          opcoes = ditos;
          quando = opcoes.length === 1 ? opcoes[0] : null;
        }
      }
      if (SEM_CONVENIO.test(f.t)) semConvenio = true;
      convidou = (pergunta && QUER_MARCAR.test(f.t)) || (convidou && falas[i - 1]?.de === "clinica");
      perguntouPreco = (pergunta && /\b(valor|preco|faz sentido)\b/.test(f.t)) || (perguntouPreco && falas[i - 1]?.de === "clinica");
      continue;
    }
    if (VAZIA.test(f.t)) continue;
    if (soAgradece(f.original)) {
      disseAlgo ||= f.t.length > 12;
      continue;
    }
    disseAlgo = true;
    naoEPaciente ??= NAO_E_PACIENTE.find(([r]) => r.test(f.t))?.[1] ?? null;
    const citados = doServico(f.t);
    if (citados.length) {
      if (pedido !== citados[0]) acertou = false;
      pedido = citados[0];
    }
    pergunta = PERGUNTA.find(([, r]) => r.test(f.t))?.[0] ?? pergunta;
    const recusou = RECUSA.find(([, r]) => r.test(f.t))?.[0];
    const temHora = DIA_DITO.test(f.t) || HORA.test(f.t) || PERIODO.test(f.t);
    if (recusou) recusa = recusou;
    if (REMARCAR.test(f.t)) {
      marcado = false;
      remarca = true;
      falouDeHorario = true;
      continue;
    }
    if (recusou) {
      if (ADIOU.test(f.t)) adiou = true;
      continue;
    }
    const aceite = ACEITE.test(f.t);
    if (ADIOU.test(f.t)) adiou = true;
    else if (aceite || QUER_MARCAR.test(f.t)) adiou = false;
    if (QUER_MARCAR.test(f.t) || aceite) {
      if (recusa && QUER_MARCAR.test(f.t)) recusa = null;
      quisMarcar = true;
    }
    if (aceite && convidou) querMesmo = true;
    if ((aceite && perguntouPreco) || PRECO_ACEITO.test(f.t)) aceitouPreco = true;
    if (ofereceu && !marcado && (aceite || temHora) && !ADIOU.test(f.t) && !/\bnao\b/.test(f.t)) {
      escolheu = true;
      adiou = false;
      const [dele] = horariosDe(f.t);
      if (dele && !pediuDados) quando = opcoes.find((o) => dele.split(", ").some((x) => o.split(", ").includes(x))) ?? dele;
    }
    if (temHora || /\b(um|algum|outro) horario\b/.test(f.t) || PERGUNTA[4][1].test(f.t)) falouDeHorario = true;
    if (/\b\d{3}\.?\d{3}\.?\d{3}[-_ ]?\d{2}\b/.test(f.t) || (pediuDados && /\b\d{2}\/\d{2}\/\d{4}\b/.test(f.t))) mandouDados = true;
  }

  const textoErrado = !!pedido && !acertou && !!daClinica && daClinica !== pedido && !marcado;
  // Sem dizer qual cirurgia, conta como consulta, que é o primeiro passo e o menor valor.
  const dito = falas.filter((f) => f.de === "contato").map((f) => f.t).join(" ");
  const soCirurgia = /\bcirurgia\b/.test(dito) && !/\bconsulta\b/.test(dito);
  const generico = quisMarcar || pergunta || jaMarcou ? (soCirurgia && cirurgias.length === 1 ? cirurgias[0] : consulta) : null;
  const servico = (marcado && !acertou ? daClinica : null) ?? pedido ?? daClinica ?? generico;
  const soRemarca = remarca && !jaMarcou && !pedido && pergunta === null;
  const comercial = !naoEPaciente && !soRemarca && disseAlgo && !!(servico || quisMarcar || pergunta || jaMarcou);
  const indefinida = !naoEPaciente && !soRemarca && !comercial;

  const ehConsulta = !servico || servico === consulta;
  const sobre = ehConsulta ? "consulta" : `avaliação de ${minusculo(nomeCurto(servico))}`;
  const tema = ehConsulta ? "a consulta" : minusculo(nomeCurto(servico));
  const ultima = ultimaDe(mensagens);
  const vez = ultimoTurno(falas, ultima);
  const texto = vez.map((f) => f.t).join(" \n ");

  const base: Analise = {
    comercial, indefinida, agendou: marcado, agendadoPara: marcado ? quando : null, naoVaiMarcar: !!recusa && !marcado, chance: "media", causa: null, pergunta, textoErrado,
    pedido: naoEPaciente ?? (soRemarca ? "Remarcação" : indefinida ? "Só cumprimentou" : pergunta === "preco" ? `Preço da ${ehConsulta ? "consulta" : ehCirurgia(servico.nome) ? "cirurgia" : "sessão"}` : servico ? nomeCurto(servico) : "Consulta"),
    trecho: cortar([...vez].reverse().find((f) => !MIDIA.test(f.t))?.original.replace(/\s+/g, " ") ?? "", 160) || null,
    confianca: "alta", ondeParou: "", motivo: "", mensagem: "",
  };
  const pronto = (p: Partial<Analise>) => ({ analise: { ...base, ...p }, servico_id: comercial ? (servico?.id ?? null) : null });

  if (naoEPaciente) return pronto({ ondeParou: naoEPaciente, motivo: `Assunto: ${minusculo(naoEPaciente)}.` });
  if (soRemarca) return pronto({ ondeParou: "Pediu para remarcar", motivo: "Já é paciente e pediu para mudar a consulta." });
  if (marcado) return pronto({ ondeParou: "Agendou", motivo: `${ehConsulta ? "Consulta" : `Avaliação de ${minusculo(nomeCurto(servico))}`} marcada.` });
  if (recusa) {
    const como = { concorrente: ["Marcou em outro lugar", "Já marcou em outro lugar."], preco: ["Achou caro", "Achou caro e não vai marcar agora."], agenda: ["O horário não serviu", "Não conseguiu nos horários da clínica."], outro: ["Disse que não vai marcar", "Disse que não vai marcar."] }[recusa as "outro"];
    return pronto({ ondeParou: como[0], motivo: como[1], causa: recusa, chance: "baixa" });
  }

  const p = ultima === "contato" ? esperandoClinica() : esperandoPaciente();
  return pronto({ ondeParou: p.onde, motivo: p.motivo, mensagem: `{oi}! Aqui é da ${clinica.nome}. ${p.mensagem}`, causa: p.causa, chance: p.chance, confianca: p.certeza });

  /** O contato falou por último: a clínica deve a resposta. */
  function esperandoClinica(): Ponto {
    const quente: Chance = escolheu || aceitouPreco || querMesmo || falouDeHorario || mandouDados ? "alta" : "media";
    const espera = (onde: string, motivo: string, mensagem: string, chance: Chance = quente, certeza: Ponto["certeza"] = "alta"): Ponto => ({ onde, motivo: `${motivo} e ficou sem resposta.`, mensagem, causa: "demora", chance, certeza });
    const agora = PERGUNTA.find(([, r]) => r.test(texto))?.[0];
    if (indefinida) return { ...espera(disseAlgo ? "Escreveu e não teve resposta" : "Só cumprimentou", disseAlgo ? "Mandou uma mensagem" : "Mandou só um cumprimento", "Desculpe a demora. Como posso te ajudar?", "baixa"), certeza: disseAlgo ? "baixa" : "alta" };
    if (textoErrado) return errado();
    if (mandouDados) return espera("Mandou os dados e ficou esperando", "Mandou os dados para marcar", `Recebemos seus dados, desculpe a demora. Posso confirmar sua ${sobre}?`);
    if (agora === "convenio") return espera("Perguntou do plano", "Perguntou se a clínica aceita plano", "Desculpe a demora. Qual é o seu plano? Assim eu já te respondo certinho.", "baixa");
    if (agora === "onde") {
      const lugar = clinica.endereco || clinica.cidade;
      return espera(aceitouPreco ? "Aceitou o preço e perguntou onde fica" : "Perguntou onde fica", `${aceitouPreco ? "Aceitou o valor, perguntou" : "Perguntou"} onde a clínica fica`, `${lugar ? `Desculpe a demora. Ficamos em ${lugar}.` : "Desculpe a demora. Já te mando a localização."} Quer marcar sua ${sobre}? Manhã ou tarde?`);
    }
    if (agora === "preco") {
      const valor = servico && servico.preco > 0 ? ` ${ehConsulta ? "A consulta" : servico.nome.match(/^cirurgia/i) ? `A ${minusculo(servico.nome)}` : servico.nome} é ${preco(servico.preco)}.` : "";
      return espera("Perguntou o preço", `Perguntou o preço de ${tema}`.replace("de a ", "da "), `Desculpe a demora.${valor || " Vou te passar os valores."} Quer marcar sua ${sobre}? Manhã ou tarde?`);
    }
    if (agora === "pagamento") return espera("Perguntou do pagamento", "Perguntou como dá para pagar", `Desculpe a demora. Vou te explicar as formas de pagamento. Como você prefere pagar sua ${sobre}?`);
    if (escolheu) return espera("Escolheu o horário e ficou esperando", "Aceitou o horário que a clínica ofereceu", `Desculpe a demora. O dia que você escolheu ainda serve para sua ${sobre}?`);
    if (adiou) return { onde: "Ficou de avisar", motivo: "Ficou de avisar quando pode vir.", mensagem: `Já sabe que dia você pode vir? Vejo um horário para sua ${sobre}.`, causa: "sem-retorno", chance: "baixa", certeza: "media" };
    if (remarca) return espera("Pediu para remarcar", "Pediu para mudar a data", `Desculpe a demora. Vamos remarcar sua ${sobre}? Qual dia fica melhor?`, "alta");
    if (agora === "horario" || DIA_DITO.test(texto) || HORA.test(texto) || PERIODO.test(texto)) return espera("Pediu horário", "Pediu um horário", `Desculpe a demora. Vamos marcar sua ${sobre}? Qual dia e período ficam melhores?`, "alta");
    if (vez.length && vez.every((f) => !f.t || MIDIA.test(f.t))) return espera("Mandou áudio ou foto", "Mandou áudio ou foto", `Desculpe a demora, recebi o que você mandou. Vamos marcar sua ${sobre}? Fica melhor de manhã ou à tarde?`, quente, "media");
    if (QUER_MARCAR.test(texto)) return espera(ehConsulta ? "Pediu consulta" : `Pediu avaliação de ${minusculo(nomeCurto(servico))}`, `Pediu ${ehConsulta ? "uma consulta" : `avaliação de ${minusculo(nomeCurto(servico))}`}`, `Desculpe a demora. Vamos marcar sua ${sobre}? Fica melhor de manhã ou à tarde?`);
    return espera(`Escreveu sobre ${tema}`, `Escreveu sobre ${tema}`, `Desculpe a demora. Vamos marcar sua ${sobre}? Fica melhor de manhã ou à tarde?`, quente, "media");
  }

  /** A clínica falou por último e o contato parou. Vale o passo mais adiantado do que ela disse por último. */
  function esperandoPaciente(): Ponto {
    const quente: Chance = escolheu || aceitouPreco || querMesmo || falouDeHorario ? "alta" : "media";
    const parou = (onde: string, motivo: string, mensagem: string, causa: Ponto["causa"], chance: Chance, certeza: Ponto["certeza"] = "alta"): Ponto => ({ onde, motivo, mensagem, causa, chance, certeza });
    if (indefinida) return parou("Não disse o que precisa", "Escreveu, a clínica respondeu e a conversa parou antes do assunto.", "Ainda posso te ajudar? Me conta o que você precisa.", "sem-retorno", "baixa", "baixa");
    if (textoErrado) return errado();
    if (adiou && !escolheu) return parou("Ficou de avisar", "Ficou de avisar quando pode vir.", `Já sabe que dia você pode vir? Vejo um horário para sua ${sobre}.`, "sem-retorno", "baixa");
    if (pediuDados && !mandouDados && PEDIU_DADOS.test(texto)) return parou("Escolheu o horário e parou nos dados", "Escolheu o horário e parou quando a clínica pediu os dados.", `Para confirmar sua ${sobre}, só faltam os seus dados. Me manda por aqui?`, "sem-retorno", "alta");
    if (semConvenio && pergunta === "convenio") return parou("Queria usar o plano", "Queria usar o plano e parou quando soube que é particular.", `O atendimento é particular, mas posso te explicar como funciona a ${sobre}. Quer que eu veja um horário?`, "convenio", "baixa");
    if ((DIA_DITO.test(texto) || HORA.test(texto)) && OFERTA.test(texto))
      return parou("Não confirmou o horário", `A clínica ofereceu horário para ${ehConsulta ? "a consulta" : `a avaliação de ${minusculo(nomeCurto(servico))}`} e a pessoa não confirmou.`, `Ainda quer marcar sua ${sobre}? Me diz o melhor dia que eu procuro um horário.`, "agenda", "alta");
    if (PEDIU_PERIODO.test(texto)) return parou("Não escolheu manhã ou tarde", `Parou quando a clínica perguntou se prefere manhã ou tarde.`, `Ainda quer marcar sua ${sobre}? Me diz se prefere manhã ou tarde.`, "sem-retorno", quente);
    if (DEU_PRECO.test(texto)) return parou("Recebeu o preço e parou", `Recebeu o preço de ${tema} e parou.`.replace("de a ", "da "), `Conseguiu ver o valor de ${tema}? Se ficou alguma dúvida, me fala. Quer marcar sua ${sobre}?`.replace("de a ", "da "), "preco", quente);
    if (DEU_ENDERECO.test(texto)) return parou("Recebeu o endereço e parou", "Perguntou onde a clínica fica e parou depois do endereço.", `Conseguiu ver onde ficamos? Se quiser, já marco sua ${sobre}. Manhã ou tarde?`, "sem-retorno", quente === "alta" ? "alta" : ehConsulta ? "baixa" : "media");
    const ultimaPergunta = [...vez].reverse().find((f) => f.original.includes("?"));
    if (ultimaPergunta) {
      const q = cortar(ultimaPergunta.original.replace(/\s+/g, " ").match(/[^.!?]*\?/g)?.pop()?.trim() ?? "", 90);
      return parou("Parou numa pergunta da clínica", `Parou na pergunta "${q}".`, `Ainda quer marcar sua ${sobre}? Posso te ajudar com o que faltou. Fica melhor de manhã ou à tarde?`, "sem-retorno", quente);
    }
    return parou("Parou de responder", `Falava de ${tema} e parou de responder.`.replace("de a ", "da "), `Ainda quer marcar sua ${sobre}? Fica melhor de manhã ou à tarde?`, "sem-retorno", quente, "media");
  }

  function errado(): Ponto {
    const certo = minusculo(nomeCurto(pedido!));
    const veio = minusculo(nomeCurto(daClinica!));
    return { onde: `Recebeu o texto de ${veio}`, motivo: `Pediu ${certo} e recebeu o texto de ${veio}.`, mensagem: `Corrigindo minha mensagem: vi que você procura ${certo}. Quer marcar sua consulta? Fica melhor de manhã ou à tarde?`, causa: "outro", chance: "media", certeza: "alta" };
  }
}

/** Falas seguidas de quem falou por último. Agradecimento no fim não interrompe. */
function ultimoTurno(falas: { de: Mensagem["de"]; original: string; t: string }[], de: Mensagem["de"]) {
  const vez = [];
  for (let i = falas.length - 1; i >= 0; i--) {
    if (falas[i].de === de) vez.unshift(falas[i]);
    else if (vez.length) break;
  }
  return vez;
}

/** Horários escritos numa fala, um por opção: "terça às 14h ou quarta às 15h40" dá "terça, 14h" e "quarta, 15h40". */
function horariosDe(t: string) {
  const achados: string[] = [];
  let dia: string | null = null;
  let usado = true;
  for (const [x] of t.matchAll(/\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)\b|\b\d{1,2}\/\d{1,2}\b|\b\d{1,2}(?:h\d{2}|:\d{2}| ?h(?:oras?|s|rs)?)(?![\da-z])/g)) {
    if (/^\d{1,2}(h|:| )/.test(x)) {
      const hora = x.replace(":", "h").replace(/ ?h(oras?|s|rs)?$/, "h").replace(/^0/, "").replace("h00", "h");
      achados.push(dia ? `${dia}, ${hora}` : hora);
      usado = true;
    } else {
      // "quarta, 04/11" é um dia só.
      if (dia && usado === false && !x.includes("/")) achados.push(dia);
      if (!x.includes("/") || usado) dia = x.replace("terca", "terça").replace("sabado", "sábado");
      usado = false;
    }
  }
  if (dia && !usado) achados.push(dia);
  return achados;
}

const soAgradece = (texto: string) => CORTESIA.test(simples(texto).replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim());

/** De quem foi a última fala que pede resposta. Mensagem automática não responde ninguém, e só agradecer não deixa a clínica devendo. */
export function ultimaDe(episodio: Mensagem[]): Mensagem["de"] {
  return episodio.findLast((m) => !m.automatica && !(m.de === "contato" && soAgradece(m.texto)))?.de ?? "contato";
}
