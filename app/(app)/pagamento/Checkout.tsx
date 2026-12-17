"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { conferirPagamento, type Falha, gerarCobranca, pagarBoletoDeTeste, pagarComCartao } from "@/acoes/pagamento";
import { CamposDoCartao, CARTAO_VAZIO, DicaDeTeste } from "@/components/Cartao";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Botao, Campo, Copiar, Erro } from "@/components/Pecas";
import { Qr } from "@/components/Qr";
import type { Pagamento, Produto } from "@/lib/cobranca.ts";
import { precoCheio } from "@/lib/dinheiro.ts";
import { mascaraCnpj, mascaraDocumento } from "@/lib/nomes.ts";
import { diaDoMes } from "@/lib/tempo.ts";
import { PRECO } from "@/lib/tipos.ts";

type Metodo = "pix" | "cartao" | "boleto";
type Props = { produto: Produto; cnpj: string; email: string; nome: string; telefone: string; asaas: boolean; dia: number; pago: boolean };

const ITEM = { diagnostico: { nome: "Diagnóstico completo", valor: precoCheio(PRECO.diagnostico), cobranca: "uma vez" }, acompanhamento: { nome: "Acompanhamento", valor: precoCheio(PRECO.acompanhamento), cobranca: "todo mês" } };

export function Checkout(p: Props) {
  const { replace } = useRouter();
  const item = ITEM[p.produto];
  const [metodo, setMetodo] = useState<Metodo>("pix");
  const [cobranca, setCobranca] = useState<Partial<Record<"pix" | "boleto", Pagamento>>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [cartao, setCartao] = useState({ ...CARTAO_VAZIO, nome: p.nome.toUpperCase(), documento: p.cnpj, email: p.email, telefone: p.telefone });
  const [falha, setFalha] = useState<Falha | null>(null);
  const [boleto, setBoleto] = useState({ documento: p.cnpj, email: p.email });
  const [ocupado, comecar] = useTransition();
  const [venceu, setVenceu] = useState(false);
  const pendente = metodo === "cartao" ? undefined : cobranca[metodo];
  const pago = () => replace(`/pagamento?produto=${p.produto}&pago=1`);

  const gerar = (m: "pix" | "boleto") =>
    comecar(async () => {
      setErro(null);
      setVenceu(false);
      const r = await gerarCobranca(p.produto, m, m === "boleto" ? boleto : undefined);
      if (r.pagamento) setCobranca((c) => ({ ...c, [m]: r.pagamento }));
      setErro(r.erro ?? null);
    });

  // O Pix nasce quando a tela abre; o boleto espera o botão.
  useEffect(() => {
    if (!p.pago) gerar("pix");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendente || p.pago) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      if (metodo === "pix" && pendente.vence_em && new Date(pendente.vence_em) < new Date()) return setVenceu(true);
      if ((await conferirPagamento(pendente.id)) === "pago") pago();
    }, metodo === "pix" ? 4000 : 15_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendente?.id, metodo, p.pago]);

  if (p.pago)
    return (
      <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <div className="panel col" style={{ width: 520, padding: 44, gap: 24 }}>
          <Ilustra nome="pago" altura={130} />
          <div className="col" style={{ gap: 10 }}>
            <h2 className="h2">Pagamento confirmado</h2>
            <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>
              {p.produto === "diagnostico" ? "Estamos lendo as conversas dos últimos 30 dias. O diagnóstico abre em alguns minutos." : "O acompanhamento já está ativo. A lista de quem retomar aparece na Recepção em alguns minutos."}
            </span>
          </div>
          <Link href={p.produto === "diagnostico" ? "/diagnostico" : "/inicio"} className="btn" style={{ width: "100%" }}>{p.produto === "diagnostico" ? "Abrir diagnóstico" : "Ir para o início"}</Link>
        </div>
      </div>
    );

  const pagarCartao = () =>
    comecar(async () => {
      const f = await pagarComCartao(p.produto, cartao);
      setFalha(f);
      if (!f) pago();
    });

  return (
    <div className="row" style={{ gap: 16, alignItems: "flex-start" }}>
      <div className="panel col" style={{ flex: 1, gap: 28 }}>
        <span className="h3">Como você quer pagar?</span>
        <div className="seg" style={{ maxWidth: 420 }}>
          {([["pix", "Pix"], ["cartao", "Cartão"], ["boleto", "Boleto"]] as const).map(([m, nome]) => (
            <button key={m} type="button" aria-pressed={metodo === m} className={metodo === m ? "on" : ""} disabled={ocupado && metodo === "cartao"} onClick={() => (setMetodo(m), setErro(null))}>{nome}</button>
          ))}
        </div>
        {metodo === "pix" && (
          <div className="row" style={{ gap: 28, alignItems: "flex-start" }}>
            <div style={{ width: 200, height: 200, flex: "none", borderRadius: 18, boxShadow: "inset 0 0 0 1px #E2E1DC", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", opacity: venceu ? 0.25 : 1 }}>
              {cobranca.pix?.pix ? <ImagemPix pix={cobranca.pix.pix} /> : <span className="sk" style={{ width: "100%", height: "100%" }} />}
            </div>
            <div className="col" style={{ gap: 16, flex: 1 }}>
              <span style={{ fontSize: 16, lineHeight: 1.5 }}>{p.asaas ? "Aponte a câmera do app do banco ou copie o código." : "Código de demonstração. O pagamento se confirma sozinho em alguns segundos."}</span>
              {venceu ? (
                <button type="button" className="btn2" onClick={() => gerar("pix")} style={{ alignSelf: "flex-start" }}><Icone nome="recarregar" tam={16} />Gerar outro código</button>
              ) : (
                cobranca.pix?.pix && <Copiar texto={cobranca.pix.pix.codigo} icone feito="Código copiado" estilo={{ alignSelf: "flex-start" }}>Copiar código Pix</Copiar>
              )}
              {cobranca.pix && <span className="row mut" style={{ gap: 8, fontSize: 14 }}><Icone nome="relogio" tam={16} />{venceu ? "O código venceu" : "Esperando o pagamento · vale por 30 min"}</span>}
            </div>
          </div>
        )}
        {metodo === "cartao" && (
          <form id="cartao" className="col" style={{ gap: 16 }} onSubmit={(e) => (e.preventDefault(), pagarCartao())}>
            <DicaDeTeste />
            <fieldset className="col" disabled={ocupado} style={{ border: "none", padding: 0, margin: 0, gap: 16, opacity: ocupado ? 0.5 : 1 }}>
              <CamposDoCartao valor={cartao} mudar={(d) => (setCartao(d), setFalha(null))} falha={falha} />
            </fieldset>
            {falha?.mensagem && <Erro>{falha.mensagem}</Erro>}
          </form>
        )}
        {metodo === "boleto" &&
          (cobranca.boleto?.boleto ? (
            <div className="col" style={{ gap: 18 }}>
              <div className="row" style={{ gap: 10 }}>
                <span className="chip warn"><Icone nome="relogio" tam={14} />Esperando o pagamento</span>
                {cobranca.boleto.vence_em && <span className="mut" style={{ fontSize: 14 }}>Vence em {diaDoMes(new Date(cobranca.boleto.vence_em))}</span>}
              </div>
              <div className="col" style={{ gap: 8 }}>
                <span className="lbl">Linha digitável</span>
                <div className="in" style={{ fontVariantNumeric: "tabular-nums", letterSpacing: 0.3 }}>{cobranca.boleto.boleto.linha}</div>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <Copiar texto={cobranca.boleto.boleto.linha} icone feito="Linha copiada">Copiar linha</Copiar>
                <a className="btn2" href={cobranca.boleto.boleto.url ?? `/api/baixar/boleto?id=${cobranca.boleto.id}`} target="_blank" rel="noopener"><Icone nome="baixar" tam={16} />Baixar PDF</a>
                {!p.asaas && <Botao type="button" className="btn3" ocupado={ocupado} onClick={() => comecar(async () => (await pagarBoletoDeTeste(cobranca.boleto!.id), pago()))}>Simular pagamento</Botao>}
              </div>
              <span className="row mut" style={{ gap: 8, fontSize: 14 }}><Icone nome="email" tam={16} />Enviado para {boleto.email}</span>
            </div>
          ) : (
            <div className="col" style={{ gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <Campo rotulo="CNPJ da clínica" value={boleto.documento} inputMode="numeric" placeholder="00.000.000/0001-00" onChange={(e) => setBoleto({ ...boleto, documento: p.cnpj ? mascaraCnpj(e.target.value) : mascaraDocumento(e.target.value) })} />
                <Campo rotulo="Enviar para" type="email" value={boleto.email} onChange={(e) => setBoleto({ ...boleto, email: e.target.value })} />
              </div>
              <span className="row mut" style={{ gap: 8, fontSize: 14 }}><Icone nome="relogio" tam={16} />Vence em 3 dias. O acesso libera quando o banco confirmar, em até 2 dias úteis.</span>
            </div>
          ))}
        {erro && metodo !== "cartao" && <Erro>{erro}</Erro>}
      </div>
      <div className="panel col" style={{ width: 380, gap: 20 }}>
        <span className="h3">Resumo</span>
        <div className="row" style={{ justifyContent: "space-between", fontSize: 15 }}><span>{item.nome}</span><span>{item.valor}</span></div>
        <div className="row mut" style={{ justifyContent: "space-between", fontSize: 14 }}><span>Cobrança</span><span>{p.produto === "acompanhamento" ? `todo dia ${p.dia === 1 ? "1º" : p.dia}` : item.cobranca}</span></div>
        <div className="row" style={{ justifyContent: "space-between", paddingTop: 16, borderTop: "1px solid #ECECE8" }}><span style={{ fontSize: 16 }}>Hoje</span><span style={{ fontSize: 28, fontWeight: 300, letterSpacing: -0.8 }}>{item.valor}</span></div>
        {metodo === "cartao" && (
          <div className="col" style={{ gap: 8 }}>
            <Botao form="cartao" ocupado={ocupado} style={{ width: "100%" }}>{ocupado ? "Confirmando com o banco" : `Pagar ${item.valor}`}</Botao>
            {ocupado && <span className="mut" style={{ fontSize: 14, textAlign: "center" }}>Não feche esta página</span>}
          </div>
        )}
        {metodo === "boleto" && !cobranca.boleto && (
          <Botao type="button" ocupado={ocupado} onClick={() => gerar("boleto")} style={{ width: "100%" }}>{!ocupado && <Icone nome="boleto" tam={16} />}Gerar boleto</Botao>
        )}
        <span className="row mut" style={{ gap: 8, fontSize: 13, lineHeight: 1.4 }}><Icone nome="escudo" tam={16} />{p.asaas ? "Pagamento de teste processado pelo Asaas." : "Ambiente de teste: nenhuma cobrança é feita."}{p.produto === "acompanhamento" ? " Cancele quando quiser." : ""}</span>
      </div>
    </div>
  );
}

// eslint-disable-next-line @next/next/no-img-element
const ImagemPix = ({ pix }: { pix: { codigo: string; imagem: string | null } }) => (pix.imagem ? <img src={pix.imagem} alt="Código Pix" style={{ width: 184, height: 184 }} /> : <span className="qr" aria-label="Código Pix de demonstração" role="img" style={{ width: 200, height: 200 }}><Qr /></span>);
