import Link from "next/link";
import { type Anuncios, type LinhaDeAnuncio, PLATAFORMAS, type Plataforma, leituraDosAnuncios } from "@/lib/anuncios.ts";
import { preco } from "@/lib/dinheiro.ts";
import { porcentagem } from "@/lib/painel.ts";
import { duracao } from "@/lib/tempo.ts";
import { Marca } from "./Marca";

const mil = (n: number) => n.toLocaleString("pt-BR");
const custo = (v: number | null) => (v === null ? "-" : preco(v));

/** Uma linha por campanha ou por plataforma, com o que ela gastou e o que as conversas dela renderam. */
export function TabelaDeAnuncios({ titulo, linhas }: { titulo: string; linhas: LinhaDeAnuncio[] }) {
  return (
    <table className="tbl2 anuncios">
      <thead><tr><th>{titulo}</th><th>Investimento</th><th>Conversas</th><th>Custo por conversa</th><th>Agendaram</th><th>Custo por agendamento</th><th>Primeira resposta</th></tr></thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.id}>
            <td><span className="row" style={{ gap: 12 }}><span role="img" aria-label={PLATAFORMAS[l.plataforma]} style={{ display: "flex" }}><Marca de={l.plataforma} /></span>{l.nome}</span></td>
            <td>{preco(l.investimento)}</td>
            <td>{mil(l.conversas)}</td>
            <td>{custo(l.porConversa)}</td>
            <td>{mil(l.agendaram)}{l.taxa !== null && <span className="mut"> · {porcentagem(l.taxa)}</span>}</td>
            <td><b style={{ fontWeight: 500 }}>{custo(l.porAgendamento)}</b></td>
            <td>{duracao(l.resposta)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Quanto os anúncios custaram e o que renderam no mês. Sem `verCampanhas`, já mostra campanha por campanha. */
export function PainelDeAnuncios({ a, verCampanhas }: { a: Anuncios; verCampanhas?: string }) {
  const { total } = a;
  const leitura = leituraDosAnuncios(a);
  const linhas = verCampanhas ? a.plataformas : a.campanhas;
  const notas = [
    !a.faltam.length && a.semCampanha > 0 && (a.semCampanha === 1 ? "1 conversa de anúncio sem campanha identificada ficou fora da conta." : `${mil(a.semCampanha)} conversas de anúncio sem campanha identificada ficaram fora da conta.`),
    linhas.some((l) => l.plataforma === "google") && "No Google Ads a campanha é estimada, porque o clique não chega junto com a mensagem.",
  ].filter(Boolean);
  return (
    <div className="panel col" style={{ gap: 24 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 16 }}>
        <span className="h3">Anúncios</span>
        {verCampanhas && <Link href={verCampanhas} scroll={false} className="btn3" style={{ height: 24, fontSize: 14 }}>Ver por campanha</Link>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
        {[["Investimento", preco(total.investimento)], ["Conversas de anúncio", mil(total.conversas)], ["Custo por conversa", custo(total.porConversa)], ["Custo por agendamento", custo(total.porAgendamento)]].map(([nome, valor]) => (
          <div key={nome} className="col" style={{ gap: 8 }}>
            <span className="mut" style={{ fontSize: 14 }}>{nome}</span>
            <span style={{ fontSize: 32, lineHeight: 1, fontWeight: 300, letterSpacing: -1, whiteSpace: "nowrap" }}>{valor}</span>
          </div>
        ))}
      </div>
      {linhas.length > 0 && <TabelaDeAnuncios titulo={verCampanhas ? "Plataforma" : "Campanha"} linhas={linhas} />}
      {(leitura || notas.length > 0) && (
        <div className="col" style={{ gap: 8 }}>
          {leitura && <span className="sub" style={{ fontSize: 15, lineHeight: 1.5 }}>{leitura}</span>}
          {notas.length > 0 && <span className="mut" style={{ fontSize: 13, lineHeight: 1.5 }}>{notas.join(" ")}</span>}
        </div>
      )}
    </div>
  );
}

/** Faixa no topo do relatório enquanto faltar conta para conectar. `semCusto` são as conversas de anúncio que ainda não têm investimento. */
export function FaixaDeConexao({ faltam, semCusto }: { faltam: Plataforma[]; semCusto: number }) {
  return (
    <div className="panel row" style={{ gap: 16, padding: "14px 14px 14px 24px", borderRadius: 20 }}>
      <span className="row" style={{ gap: 10 }}>{faltam.map((p) => <Marca key={p} de={p} tam={22} />)}</span>
      <span style={{ flex: 1, fontSize: 15 }}>
        Conecte o {faltam.map((p) => PLATAFORMAS[p]).join(" e o ")} para ver quanto custa cada agendamento
        {semCusto > 1 && <span className="mut"> · {mil(semCusto)} conversas de anúncio sem custo</span>}
      </span>
      <Link href={faltam.length === 1 ? `/config/anuncios?conectar=${faltam[0]}` : "/config/anuncios"} className="btn" style={{ height: 40, fontSize: 14 }}>Conectar</Link>
    </div>
  );
}
