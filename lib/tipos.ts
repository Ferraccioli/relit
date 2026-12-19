import type { Especiais, Horario } from "./motor.ts";

export type Papel = "gestao" | "recepcao";
export type Plano = "gratis" | "diagnostico" | "acompanhamento";
export type Cartao = { final: string; bandeira: string; validade: string; token?: string };
export type TipoAviso = "analise" | "semana" | "mes" | "uso";
/** Lembrete quando ninguém pede a análise: depois de `dias` úteis, se chegaram `conversas` novas, para quem está em `para`. */
export type Lembrete = { ligado: boolean; dias: number; conversas: number; para: "todos" | "gestao" | "recepcao" };

export type Usuario = { id: string; email: string; nome: string; celular: string; foto: string | null; senha_hash: string | null; senha_em: Date | null; google_sub: string | null };

export type Clinica = {
  id: string;
  nome: string;
  cnpj: string;
  telefone: string;
  especialidade: string;
  endereco: string;
  cidade: string;
  logo: string | null;
  /** Passo do primeiro acesso, de 0 a 2. 5 quer dizer que o WhatsApp já foi conectado uma vez. */
  passo: number;
  horario: Horario;
  especiais: Especiais;
  janela_min: number;
  /** Dias úteis para retomar quem parou. */
  prazo_dias: number;
  lembrete: Lembrete;
  /** Último aviso de uso do plano, como "2026-12:80". */
  uso_avisado: string | null;
  avisos: Record<TipoAviso, { email: boolean; tela: boolean }>;
  plano: Plano;
  assinatura: "ativa" | "recusada" | "pausada" | "cancelada" | null;
  assinada_em: Date | null;
  /** Dia da próxima cobrança ou, com a assinatura cancelada, o último dia de acesso. */
  vale_ate: Date | null;
  recusada_em: Date | null;
  cartao: Cartao | null;
  agencia_id: string | null;
  agencia_ativa: boolean;
  analisada_em: Date | null;
  /** Preenchida enquanto a análise pedida não termina. */
  analise_pedida_em: Date | null;
  analise_pedida_por: string | null;
  trava_em: Date | null;
  sincronizada_em: Date | null;
  criada_em: Date;
};

export type Numero = {
  id: string;
  clinica_id: string;
  telefone: string;
  rotulo: string;
  origem: "simulado" | "arquivo" | "oficial";
  semente: string;
  historico_dias: number;
  conectado: boolean;
  conectado_em: Date;
  desconectado_em: Date | null;
  aberto_em: Date;
  historico: "recebendo" | "parado" | "recusado" | "completo";
  total: number;
  recebidas: number;
  sem_historico_em: Date | null;
  ate: Date | null;
  /** Só no número oficial: ids da Meta, e quando ela conferiu o endereço e mandou o último evento. */
  waba_id: string | null;
  telefone_id: string | null;
  verificado_em: Date | null;
  ultimo_evento_em: Date | null;
  historico_em: Date | null;
  automaticos: string[];
};

export type Agencia = { id: string; nome: string; email: string };

export const PRECO = { diagnostico: 799.9, acompanhamento: 499.9 } as const;
export const LIMITE = { gratis: 100, completo: 1000, mes: 1500 } as const;
/** Dias sem abrir o WhatsApp no celular até o aparelho conectado cair. */
export const DIAS_SEM_ABRIR = 13;
/** Dias entre a cobrança recusada e a pausa da análise. */
export const DIAS_ATE_PAUSAR = 3;
