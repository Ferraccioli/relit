// Datas do Relit. Tudo é gravado em UTC e lido no horário de Brasília, que não tem mais horário de verão (UTC-3 fixo).
const FUSO = -3 * 3600_000;
export const MIN = 60_000;
export const DIA = 24 * 60 * MIN;

const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Partes do instante em Brasília. `mes` vai de 0 a 11, `semana` de 0 (domingo) a 6 e `minuto` conta desde a meia-noite. */
export function partes(d: Date) {
  const l = new Date(d.getTime() + FUSO);
  return { ano: l.getUTCFullYear(), mes: l.getUTCMonth(), dia: l.getUTCDate(), semana: l.getUTCDay(), hora: l.getUTCHours(), minuto: l.getUTCHours() * 60 + l.getUTCMinutes() };
}

/** Instante de uma data de Brasília. Dia e mês fora da faixa transbordam, como em `Date.UTC`. */
export function instante(ano: number, mes: number, dia: number, minuto = 0) {
  return new Date(Date.UTC(ano, mes, dia, 0, minuto) - FUSO);
}

export function inicioDoDia(d: Date, mais = 0) {
  const p = partes(d);
  return instante(p.ano, p.mes, p.dia + mais);
}

export function inicioDoMes(d: Date, mais = 0) {
  const p = partes(d);
  return instante(p.ano, p.mes + mais, 1);
}

/** Dia de Brasília como `2026-12-16`. */
export function chaveDia(d: Date) {
  return new Date(d.getTime() + FUSO).toISOString().slice(0, 10);
}

const ordinal = (dia: number) => (dia === 1 ? "1º" : String(dia));

export function saudacao(d: Date) {
  const h = partes(d).hora;
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** "Terça, 1º de dezembro" */
export function dataLonga(d: Date) {
  return `${SEMANA[partes(d).semana]}, ${diaDoMes(d)}`;
}

/** "1º de dezembro" */
export function diaDoMes(d: Date) {
  const p = partes(d);
  return `${ordinal(p.dia)} de ${MESES[p.mes]}`;
}

/** "28/11" ou "1º/12" */
export function dataCurta(d: Date) {
  const p = partes(d);
  return `${ordinal(p.dia)}/${p.mes + 1}`;
}

export const nomeDoMes = (d: Date) => MESES[partes(d).mes];

export function hora(d: Date) {
  const p = partes(d);
  const m = p.minuto % 60;
  return `${p.hora}h${m ? String(m).padStart(2, "0") : ""}`;
}

/** "sáb, 14:52", ou com a data quando passou de seis dias: "28/11, 14:52" */
export function quando(d: Date, agora: Date) {
  const p = partes(d);
  const atras = [0, 1].find((n) => chaveDia(inicioDoDia(agora, -n)) === chaveDia(d));
  const dia = atras === 0 ? "hoje" : atras === 1 ? "ontem" : agora.getTime() - d.getTime() > 6 * DIA ? dataCurta(d) : CURTA[p.semana];
  return `${dia}, ${p.hora}:${String(p.minuto % 60).padStart(2, "0")}`;
}

/** "qui, 17/12" */
export const diaCurto = (d: Date) => `${CURTA[partes(d).semana]}, ${dataCurta(d)}`;

/** "há 3 dias", contando viradas de dia em Brasília. */
export function ha(d: Date, agora: Date) {
  const dias = Math.round((inicioDoDia(agora).getTime() - inicioDoDia(d).getTime()) / DIA);
  if (dias > 1) return `há ${dias} dias`;
  if (dias === 1) return "ontem";
  const min = Math.max(1, Math.floor((agora.getTime() - d.getTime()) / MIN));
  return min < 60 ? `há ${min} min` : `há ${Math.floor(min / 60)} h`;
}

/** Duração em minutos como "24 min", "12 h" ou "3 dias". Sem medida, um traço curto. */
export function duracao(min: number | null) {
  if (min === null) return "-";
  if (min < 1) return "1 min";
  if (min < 60) return `${Math.round(min)} min`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} dias`;
}

/** 24, 25 e 31 de dezembro e 1º de janeiro da próxima virada de ano. */
export function fimDeAno(agora: Date) {
  const ano = partes(agora).ano;
  return [instante(ano, 11, 24), instante(ano, 11, 25), instante(ano, 11, 31), instante(ano + 1, 0, 1)];
}

/** "às 7h40", "ontem às 7h40" ou "em 12/12 às 7h40" */
export function desdeQuando(d: Date, agora: Date) {
  const dia = chaveDia(d) === chaveDia(agora) ? "" : chaveDia(d) === chaveDia(inicioDoDia(agora, -1)) ? "ontem " : `em ${dataCurta(d)} `;
  return `${dia}às ${hora(d)}`;
}

/** "às 14h", "amanhã às 8h" ou "seg, 21/12, às 8h" */
export function quandoSai(t: Date, agora: Date) {
  const dia = chaveDia(t) === chaveDia(agora) ? "" : chaveDia(t) === chaveDia(inicioDoDia(agora, 1)) ? "amanhã " : `${diaCurto(t)}, `;
  return `${dia}às ${hora(t)}`;
}

/** "quinta, 17 de dezembro, às 10h30" */
export const horaMarcada = (d: Date) => `${dataLonga(d).toLowerCase()}, às ${hora(d)}`;
