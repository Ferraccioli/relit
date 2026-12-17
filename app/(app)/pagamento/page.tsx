import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icone } from "@/components/Icone";
import { Tela } from "@/components/Tela";
import { asaasLigado, temMesGratis } from "@/lib/cobranca.ts";
import { mascaraCnpj } from "@/lib/nomes.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { partes } from "@/lib/tempo.ts";
import { Checkout } from "./Checkout";

export const metadata: Metadata = { title: "Pagamento" };
export const maxDuration = 300;

export default async function PaginaPagamento({ searchParams }: PageProps<"/pagamento">) {
  const { clinica: c, usuario, agora } = await prepararGestao();
  const { produto, pago } = await searchParams;
  if (produto !== "diagnostico" && produto !== "acompanhamento") redirect("/planos");
  // Depois de pagar, a própria tela mostra a confirmação; sem isto ela sumiria ao se atualizar.
  if (!pago) {
    if (produto === "diagnostico" && c.plano !== "gratis") redirect("/diagnostico");
    if (produto === "acompanhamento" && c.plano === "acompanhamento" && (c.assinatura === "ativa" || c.assinatura === "cancelada")) redirect("/plano");
    if (produto === "acompanhamento" && (await temMesGratis(c.id))) redirect("/planos");
  }
  return (
    <Tela titulo="Pagamento" lado={<Link href="/planos" className="btn2"><Icone nome="voltar" tam={16} />Planos</Link>}>
      <Checkout produto={produto} cnpj={mascaraCnpj(c.cnpj)} email={usuario.email} nome={usuario.nome} telefone={usuario.celular} asaas={asaasLigado()} dia={partes(agora).dia} pago={!!pago} />
    </Tela>
  );
}
