"use client";
import { useState, useTransition } from "react";
import type { Falha } from "@/acoes/pagamento";
import type { DadosDoCartao } from "@/lib/cobranca.ts";
import { mascaraDocumento, mascaraTelefone } from "@/lib/nomes.ts";
import { Botao, Campo, Erro, Janela } from "./Pecas";

export const CARTAO_VAZIO: DadosDoCartao = { numero: "", validade: "", codigo: "", nome: "", documento: "", email: "", telefone: "", cep: "", numeroEndereco: "", complemento: "" };

const so = (v: string, n: number) => v.replace(/\D/g, "").slice(0, n);
const mascaras: Partial<Record<keyof DadosDoCartao, (v: string) => string>> = {
  numero: (v) => so(v, 19).replace(/(\d{4})(?=\d)/g, "$1 "),
  validade: (v) => so(v, 4).replace(/^(\d{2})(\d)/, "$1/$2"),
  codigo: (v) => so(v, 4),
  nome: (v) => v.toUpperCase(),
  documento: mascaraDocumento,
  telefone: mascaraTelefone,
  cep: (v) => so(v, 8).replace(/^(\d{5})(\d)/, "$1-$2"),
};

const duas = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, alignItems: "start" } as const;

export function CamposDoCartao({ valor, mudar, falha }: { valor: DadosDoCartao; mudar: (d: DadosDoCartao) => void; falha: Falha | null }) {
  const campo = (k: keyof DadosDoCartao, rotulo: string, resto: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Campo rotulo={rotulo} value={valor[k]} erro={falha?.campos?.includes(k) ? "Confira este campo" : null} onChange={(e) => mudar({ ...valor, [k]: (mascaras[k] ?? ((v: string) => v))(e.target.value) })} {...resto} />
  );
  return (
    <div className="col" style={{ gap: 16 }}>
      {campo("numero", "Número do cartão", { inputMode: "numeric", autoComplete: "off", placeholder: "0000 0000 0000 0000" })}
      <div style={duas}>
        {campo("validade", "Validade", { inputMode: "numeric", autoComplete: "off", placeholder: "MM/AA" })}
        {campo("codigo", "Código de segurança", { inputMode: "numeric", autoComplete: "off", type: "password", placeholder: "000" })}
      </div>
      <div style={duas}>
        {campo("nome", "Nome no cartão", { autoComplete: "off" })}
        {campo("documento", "CPF ou CNPJ do titular", { inputMode: "numeric" })}
      </div>
      <div style={duas}>
        {campo("email", "E-mail do titular", { type: "email" })}
        {campo("telefone", "Telefone com DDD", { inputMode: "tel" })}
      </div>
      <div style={{ ...duas, gridTemplateColumns: "1fr 120px 1fr" }}>
        {campo("cep", "CEP", { inputMode: "numeric", placeholder: "00000-000" })}
        {campo("numeroEndereco", "Número")}
        {campo("complemento", "Complemento", { placeholder: "opcional" })}
      </div>
    </div>
  );
}

export function DicaDeTeste() {
  return (
    <span className="chip warn" style={{ height: "auto", padding: "8px 14px", whiteSpace: "normal", alignSelf: "flex-start" }}>
      Ambiente de teste: use o cartão 4242 4242 4242 4242, nunca um cartão de verdade.
    </span>
  );
}

type Props = { titulo: string; sub: string; botao: string; inicial?: Partial<DadosDoCartao>; pagar: (d: DadosDoCartao) => Promise<Falha | null>; fechar: (pagou: boolean) => void };

export function JanelaCartao({ titulo, sub, botao, inicial, pagar, fechar }: Props) {
  const [dados, setDados] = useState({ ...CARTAO_VAZIO, ...inicial });
  const [falha, setFalha] = useState<Falha | null>(null);
  const [ocupado, comecar] = useTransition();
  const confirmar = () =>
    comecar(async () => {
      const f = await pagar(dados);
      setFalha(f);
      if (!f) fechar(true);
    });
  return (
    <Janela titulo={titulo} sub={sub} largura={640} fechar={() => !ocupado && fechar(false)}>
      <form className="col" style={{ gap: 24 }} onSubmit={(e) => (e.preventDefault(), confirmar())}>
        <DicaDeTeste />
        <CamposDoCartao valor={dados} mudar={(d) => (setDados(d), setFalha(null))} falha={falha} />
        {falha?.mensagem && <Erro>{falha.mensagem}</Erro>}
        <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn2" onClick={() => fechar(false)} disabled={ocupado}>Cancelar</button>
          <Botao ocupado={ocupado}>{ocupado ? "Confirmando com o banco" : botao}</Botao>
        </div>
      </form>
    </Janela>
  );
}
