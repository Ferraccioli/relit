// Troca o que identifica o paciente antes de a conversa sair para a IA, e desfaz a troca na resposta.

const CONTATO = "[CONTATO]";
const PALAVRA_COMUM = new Set(
  "Bom Boa Dia Tarde Noite Olá Oi Obrigado Obrigada Sim Não Ok Segunda Terça Quarta Quinta Sexta Sábado Domingo Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro Dr Dra Doutor Doutora Deus Pix Catarata Pterígio Consulta Cirurgia Unimed Bradesco Amil Hapvida Cassi Geap Sulamérica SUS Google Instagram WhatsApp Facebook Rua Avenida Av Centro Shopping Edifício Sala".split(" "),
);
const regex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Mascara as falas de uma conversa. `nomes` são os nomes já conhecidos (contato e atendentes).
 * `desfazer` devolve o primeiro nome do contato ao texto que a IA escreveu.
 */
export function mascarar(falas: string[], contato: string, atendentes: string[] = []) {
  const temNome = /\p{L}{2,}/u.test(contato) && !/^(final|contato)\b/i.test(contato);
  const partes = temNome ? contato.split(/\s+/).filter((p) => p.length > 2 && /^\p{Lu}/u.test(p)) : [];
  const outros = atendentes.flatMap((a) => a.split(/\s+/)).filter((p) => p.length > 2 && /^\p{Lu}/u.test(p) && !PALAVRA_COMUM.has(p));
  const trocar = (t: string) => {
    let s = t
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[EMAIL]")
      .replace(/https?:\/\/\S+/g, "[LINK]")
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF]")
      .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, "[CNPJ]")
      .replace(/(?:\+?55\s?)?\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g, "[TELEFONE]")
      .replace(/\b9?\d{4}-\d{4}\b/g, "[TELEFONE]")
      .replace(/\b\d{5}-?\d{3}\b/g, "[CEP]")
      .replace(/\b(0?[1-9]|[12]\d|3[01])[/.-](0?[1-9]|1[0-2])[/.-](19\d{2}|20[01]\d|[3-9]\d)\b/g, "[NASCIMENTO]")
      .replace(/\b\d{7,}\b/g, "[NÚMERO]");
    for (const p of partes) s = s.replace(new RegExp(`(?<!\\p{L})${regex(p)}(?!\\p{L})`, "giu"), CONTATO);
    for (const p of outros) s = s.replace(new RegExp(`(?<!\\p{L})${regex(p)}(?!\\p{L})`, "gu"), "[ATENDENTE]");
    s = s.replace(/((?:me chamo|meu nome é|meu nome e|aqui é (?:a|o)|sou (?:a|o)|nome completo:?|nome:|paciente:?|em nome de)\s+)((?:\p{L}+\s?){1,5})/giu, (tudo, antes: string, nome: string) =>
      /^\p{Lu}/u.test(nome) && !PALAVRA_COMUM.has(nome.split(/\s/)[0]) ? `${antes}[PESSOA]` : tudo,
    );
    // Duas ou mais palavras seguidas com inicial maiúscula costumam ser nome completo.
    s = s.replace(/\p{Lu}\p{Ll}+(?:\s+(?:d[aeo]s?\s+)?\p{Lu}\p{Ll}+)+/gu, (n) => (n.split(/\s+/).some((p) => PALAVRA_COMUM.has(p)) ? n : "[PESSOA]"));
    return s.replace(/(\[CONTATO\]\s*){2,}/g, `${CONTATO} `).trim();
  };
  const primeiro = partes[0] ?? "";
  const desfazer = (t: string) =>
    t
      .replaceAll(CONTATO, primeiro)
      .replace(/\[[A-ZÚÉ]+\]/g, "")
      .replace(/\s+([,.!?])/g, "$1")
      .replace(/ {2,}/g, " ")
      .trim();
  return { falas: falas.map(trocar), desfazer };
}
