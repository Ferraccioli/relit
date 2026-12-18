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

/** "quinta", "sábado" */
export const semanaDe = (d: Date) => SEMANA[partes(d).semana].toLowerCase().replace("-feira", "");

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

/** Domingo de Páscoa pelo cálculo gregoriano anônimo (Meeus/Jones/Butcher). */
function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return instante(ano, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** Feriados nacionais (Lei 662/1949, Lei 6.802/1980 e Lei 14.759/2023) e a Sexta-feira Santa, do dia de `agora` em diante, os `n` primeiros. */
export function proximosFeriados(agora: Date, n: number) {
  const doAno = (ano: number) => [
    { nome: "Ano Novo", dia: instante(ano, 0, 1) },
    { nome: "Sexta-feira Santa", dia: new Date(pascoa(ano).getTime() - 2 * DIA) },
    { nome: "Tiradentes", dia: instante(ano, 3, 21) },
    { nome: "Dia do Trabalho", dia: instante(ano, 4, 1) },
    { nome: "Independência", dia: instante(ano, 8, 7) },
    { nome: "Nossa Senhora Aparecida", dia: instante(ano, 9, 12) },
    { nome: "Finados", dia: instante(ano, 10, 2) },
    { nome: "Proclamação da República", dia: instante(ano, 10, 15) },
    { nome: "Consciência Negra", dia: instante(ano, 10, 20) },
    { nome: "Natal", dia: instante(ano, 11, 25) },
  ];
  const ano = partes(agora).ano;
  return [...doAno(ano), ...doAno(ano + 1)].filter((f) => f.dia >= inicioDoDia(agora)).slice(0, n);
}

const doisDigitos = (x: number) => String(x).padStart(2, "0");

/** "01/01" */
export const diaEMes = (d: Date) => `${doisDigitos(partes(d).dia)}/${doisDigitos(partes(d).mes + 1)}`;

/** "Sex, 01/01/2027" */
export const diaComAno = (d: Date) => `${SEMANA[partes(d).semana].slice(0, 3)}, ${diaEMes(d)}/${partes(d).ano}`;

/** "às 7h40", "ontem às 7h40" ou "em 12/12 às 7h40" */
export function desdeQuando(d: Date, agora: Date) {
  const dia = chaveDia(d) === chaveDia(agora) ? "" : chaveDia(d) === chaveDia(inicioDoDia(agora, -1)) ? "ontem " : `em ${dataCurta(d)} `;
  return `${dia}às ${hora(d)}`;
}

/** "hoje, 8h02", "ontem, 17h40" ou "há 6 dias" */
export function ultimaVez(d: Date, agora: Date) {
  if (chaveDia(d) === chaveDia(agora)) return `hoje, ${hora(d)}`;
  return chaveDia(d) === chaveDia(inicioDoDia(agora, -1)) ? `ontem, ${hora(d)}` : ha(d, agora);
}
