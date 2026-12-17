import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { reenviarConvite } from "@/acoes/clinica";
import { BotaoAnalisar, UltimaAnalise } from "@/components/Analisar";
import { Enviar } from "@/components/Enviar";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Barra, Colunas, Legenda, Selo, contaDoValor } from "@/components/Partes";
import { AvisoRecusado, Pausada } from "@/components/Pausada";
import { AvisoDesconectado } from "@/components/Reconectar";
import { Tela } from "@/components/Tela";
import { sql } from "@/lib/banco.ts";
import { faixa, valorCurto } from "@/lib/dinheiro.ts";
import { expedienteDoDia } from "@/lib/motor.ts";
import { primeiroNome } from "@/lib/nomes.ts";
import { coberturaDosNumeros, contarLista, finalDe, lerDiagnostico, listaDeHoje, nomeDe, numerosDoInicio, porcento, previa, resumir } from "@/lib/painel.ts";
import { prepararGestao } from "@/lib/rotina.ts";
import { analiseDe, expediente, lerNumeros, lerServicos, usoDoMes } from "@/lib/sincronia.ts";
import { DIA, chaveDia, dataCurta, dataLonga, desdeQuando, diaDoMes, duracao, fimDeAno, ha, inicioDoDia, inicioDoMes, nomeDoMes, partes, saudacao } from "@/lib/tempo.ts";
import { type Clinica, DIAS_ATE_PAUSAR, LIMITE, type Numero } from "@/lib/tipos.ts";
import { Andamento, PreviaDoDiagnostico, SemHistorico } from "./Andamento";

export const metadata: Metadata = { title: "Início" };
export const maxDuration = 300;

const mil = (n: number) => n.toLocaleString("pt-BR");

export default async function Inicio() {
  const { clinica: c, usuario, agora } = await prepararGestao();
  if (c.plano === "diagnostico") redirect("/diagnostico");
  const recusada = c.recusada_em ?? agora;
  if (c.assinatura === "pausada") return <Pausada dia={diaDoMes(recusada)} mes={nomeDoMes(recusada)} gestao email={usuario.email} />;

  const [numero] = await lerNumeros(c.id);
  if (!numero) redirect("/comecar");
  const oi = `${saudacao(agora)}, ${primeiroNome(usuario.nome)}`;
  const chegando = numero.historico === "recebendo" || numero.historico === "parado" || (numero.historico === "recusado" && !numero.sem_historico_em);
  if (c.plano === "gratis" || chegando) return <Primeira c={c} numero={numero} oi={oi} agora={agora} />;

  const avisos = (
    <>
      <AvisoRecusado recusado={c.assinatura === "recusada"} cartao={c.cartao && `${c.cartao.bandeira} final ${c.cartao.final}`} dias={Math.ceil((recusada.getTime() + DIAS_ATE_PAUSAR * DIA - agora.getTime()) / DIA)} mes={nomeDoMes(recusada)} email={usuario.email} />
      <AvisoDesconectado numeroId={numero.conectado ? null : numero.id} desde={numero.desconectado_em ? desdeQuando(numero.desconectado_em, agora) : ""} />
    </>
  );
  const conexao =
    numero.origem === "arquivo" ? (
      <span className="chip neu">Conversas do arquivo</span>
    ) : numero.conectado ? (
      <span className="chip ok"><Icone nome="ok" tam={14} />WhatsApp conectado</span>
    ) : (
      <span className="chip bad"><Icone nome="desconectado" tam={14} />WhatsApp desconectado</span>
    );
  const dias = (agora.getTime() - (c.assinada_em ?? agora).getTime()) / DIA;
  const analise = analiseDe(c, agora);
  const [conversa] = await sql`select 1 from episodios where clinica_id = ${c.id} limit 1`;
  if (!conversa)
    return (
      <Tela titulo={oi} sub={dataLonga(agora)} lado={conexao} avisos={avisos}>
        <div className="panel col" style={{ flex: 1, gap: 24, alignItems: "center", justifyContent: "center", textAlign: "center", padding: "64px 40px" }}>
          <Ilustra nome="vazio" altura={160} centro />
          <div className="col" style={{ gap: 10, alignItems: "center", maxWidth: 520 }}>
            <h2 className="h2">Nenhuma conversa no WhatsApp ainda</h2>
            <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>Quando os pacientes escreverem para o número da clínica, peça a análise e a lista de quem retomar aparece aqui.</span>
          </div>
          <div className="col" style={{ gap: 12, alignItems: "center" }}>
            <BotaoAnalisar {...analise} />
            {analise.ultima && !analise.rodando && <span className="mut" style={{ fontSize: 14 }}>Nenhuma conversa nova até {analise.ultima}</span>}
          </div>
        </div>
      </Tela>
    );
  return (
    <Tela titulo={oi} sub={dataLonga(agora)} lado={<>{conexao}<span style={{ width: 0 }} /><UltimaAnalise {...analise} /><BotaoAnalisar {...analise} /></>} avisos={avisos}>
      {dias < 7 ? <Comeco c={c} usuarioId={usuario.id} agora={agora} /> : <MeioDoMes c={c} agora={agora} />}
    </Tela>
  );
}

async function Primeira({ c, numero, oi, agora }: { c: Clinica; numero: Numero; oi: string; agora: Date }) {
  const d = await lerDiagnostico(c.id, "gratis");
  const [leitura] =
    d && !d.pronto_em
      ? await sql<{ feitas: number; total: number }[]>`
          select count(*) filter (where e.analisadas >= e.mensagens)::int as feitas, count(*)::int as total
          from diagnosticos d join episodios e on e.id = any(d.episodios) where d.id = ${d.id}`
      : [];
  return (
    <Tela titulo={oi} sub={`Primeira análise da ${c.nome}`}>
      <div style={{ display: "grid", gridTemplateColumns: "420px 1fr", gap: 16, alignItems: "start" }}>
        <Andamento numero={numero} leitura={leitura ?? null} erro={d?.erro ?? null} pronto={!!d?.pronto_em} agora={agora} />
        {d?.retrato ? <Pronto c={c} retrato={d.retrato} ate={d.ate} /> : numero.historico === "recusado" ? <SemHistorico seguiu={!!numero.sem_historico_em} /> : <PreviaDoDiagnostico p={await previa(c, await lerServicos(c.id), agora)} numero={numero} />}
      </div>
    </Tela>
  );
}

async function Pronto({ c, retrato, ate }: { c: Clinica; retrato: Parameters<typeof resumir>[0]; ate: Date }) {
  const r = resumir(retrato, c, await lerServicos(c.id), ate);
  const numeros = [
    [faixa(r.valor.total), "podem voltar com quem quase marcou", "#A0560E"],
    [mil(r.parados.length), `com chance de marcar${r.maisChance ? `, ${mil(r.maisChance)} com mais chance` : ""}`, "#15171B"],
    [duracao(r.resposta.fora), "de espera fora do horário", "#15171B"],
  ];
  return (
    <div className="panel col" style={{ gap: 36, padding: 36 }}>
      <Ilustra nome="relatorio" altura={120} />
      <div className="col" style={{ gap: 8 }}>
        <h2 className="h2">Seu diagnóstico está pronto</h2>
        <span className="mut" style={{ fontSize: 15 }}>{mil(r.conversas)} conversas, até {diaDoMes(ate)}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr 1fr", gap: 40 }}>
        {numeros.map(([valor, texto, color]) => (
          <div key={texto} className="col" style={{ gap: 6 }}>
            <span className="big" style={{ whiteSpace: "nowrap", color }}>{valor}</span>
            <span className="mut" style={{ fontSize: 14, lineHeight: 1.4 }}>{texto}</span>
          </div>
        ))}
      </div>
      <Link href="/diagnostico" className="btn" style={{ alignSelf: "flex-start" }}>Abrir diagnóstico</Link>
    </div>
  );
}

async function CartaoDaLista({ c }: { c: Clinica }) {
  const { n, alta, valor } = await contarLista(c.id);
  if (!n)
    return (
      <div className="quente col" style={{ gap: 20, justifyContent: "space-between" }}>
        <Ilustra nome="vazio" altura={84} />
        <div className="col" style={{ gap: 4 }}>
          <span style={{ fontSize: 22, letterSpacing: -0.5 }}>Ninguém esperando</span>
          <span style={{ fontSize: 15, color: "#6A4210" }}>Peça uma nova análise quando quiser</span>
        </div>
      </div>
    );
  return (
    <div className="quente col" style={{ gap: 28, justifyContent: "space-between" }}>
      <span style={{ fontSize: 15, color: "#6A4210" }}>Para retomar hoje</span>
      <div className="row" style={{ gap: 16, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div className="col" style={{ gap: 10 }}>
          <span style={{ fontSize: 96, lineHeight: 0.85, fontWeight: 300, letterSpacing: -4 }}>{n}</span>
          {alta > 0 && <span style={{ fontSize: 15, color: "#6A4210", textWrap: "balance" }}>{alta} com mais chance{valor > 0 && `\u00a0· até ${valorCurto(valor)}`}</span>}
        </div>
        <Link href="/recepcao" className="btn">Abrir a lista</Link>
      </div>
    </div>
  );
}

async function MaisChance({ c, usuarioId, agora }: { c: Clinica; usuarioId: string; agora: Date }) {
  const itens = (await listaDeHoje(c.id, usuarioId, agora)).filter((i) => i.estado === "aberto").slice(0, 3);
  return (
    <div className="panel col" style={{ gap: 6 }}>
      <div className="row" style={{ justifyContent: "space-between", paddingBottom: 10, minHeight: 46 }}>
        <span className="h3">Mais chance de marcar</span>
        {itens.length > 0 && <Link href="/recepcao" className="act lk">Ver a lista</Link>}
      </div>
      {itens.map((i) => (
        <Link key={i.id} href={`/recepcao?item=${i.id}`} className="row" style={{ gap: 14, padding: "14px 0", borderTop: "1px solid #ECECE8", minHeight: 72, color: "inherit" }}>
          <div className="col" style={{ gap: 2, flex: 1 }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>{nomeComFinal(i)}</span>
            <span className="mut" style={{ fontSize: 14 }}>{i.pedido}</span>
          </div>
          <Selo chance={i.chance} />
          <span style={{ fontSize: 15, minWidth: 72, textAlign: "right" }}>{i.valor > 0 && valorCurto(i.valor)}</span>
        </Link>
      ))}
      {!itens.length && (
        <div className="row" style={{ gap: 16, padding: "28px 0 8px", borderTop: "1px solid #ECECE8" }}>
          <Icone nome="ok" tam={22} cor="#1E6B3E" />
          <span style={{ fontSize: 16 }}>Ninguém esperando retomada</span>
        </div>
      )}
    </div>
  );
}

const nomeComFinal = (i: { nome: string; telefone: string | null; chave: string }) => {
  const [nome, final] = [nomeDe(i), finalDe(i)];
  return final && !nome.startsWith("Final ") ? `${nome} · final ${final}` : nome;
};

async function Comeco({ c, usuarioId, agora }: { c: Clinica; usuarioId: string; agora: Date }) {
  const servicos = await lerServicos(c.id);
  const [n, uso, numeros, cobertura] = await Promise.all([numerosDoInicio(c, servicos, agora), usoDoMes(c.id, agora), lerNumeros(c.id), coberturaDosNumeros(c.id)]);
  const lidas = [...cobertura.values()].flatMap((x) => (x.parte === null ? [] : [x.parte]));
  const ligados = numeros.filter((x) => x.conectado).length;
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 16 }}>
        <CartaoDaLista c={c} />
        <div className="panel col" style={{ gap: 20, justifyContent: "space-between" }}>
          <span className="sub" style={{ fontSize: 15 }}>Primeira resposta, últimos 7 dias</span>
          <div className="col" style={{ gap: 10 }}>
            {([["No horário", n.semana.resposta.dentro, "#15171B"], ["Fora do horário", n.semana.resposta.fora, "#A0560E"]] as const).map(([nome, min, color]) => (
              <div key={nome} className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="mut" style={{ fontSize: 14 }}>{nome}</span>
                <span style={{ fontSize: 32, fontWeight: 300, letterSpacing: -1, color }}>{duracao(min)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel col" style={{ gap: 20, justifyContent: "space-between" }}>
          <span className="sub" style={{ fontSize: 15 }}>Retomados nos últimos 7 dias</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontSize: 56, lineHeight: 1, fontWeight: 300, letterSpacing: -2 }}>{n.semana.retomados}</span>
            <span className="mut" style={{ fontSize: 14, lineHeight: 1.3 }}>{n.semana.valor > 0 && `valem ${valorCurto(n.semana.valor)}. `}Conta quando a mensagem é copiada</span>
          </div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
        <MaisChance c={c} usuarioId={usuarioId} agora={agora} />
        <div className="panel col" style={{ gap: 22 }}>
          <span className="h3">Uso do mês</span>
          <Barra forte nome="Conversas analisadas" valor={`${mil(uso)} de ${mil(LIMITE.mes)}`} parte={uso / LIMITE.mes} />
          <Barra forte nome="Números conectados" valor={`${ligados} de ${numeros.length}`} parte={ligados / numeros.length} />
          {lidas.length > 0 && (
            <div className="row" style={{ gap: 8, fontSize: 14 }} title="Mensagens lidas pelo Relit sobre as que chegaram no WhatsApp">
              <Icone nome="escudo" tam={16} cor="#1E6B3E" />
              <span className="sub">{porcento(Math.min(...lidas))} das mensagens analisadas</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

async function MeioDoMes({ c, agora }: { c: Clinica; agora: Date }) {
  const servicos = await lerServicos(c.id);
  const [n, lista, uso, [convite]] = await Promise.all([
    numerosDoInicio(c, servicos, agora),
    contarLista(c.id),
    usoDoMes(c.id, agora),
    sql<{ email: string; papel: string; criado_em: Date }[]>`select email, papel, criado_em from links where clinica_id = ${c.id} and tipo = 'convite' and usado_em is null order by criado_em limit 1`,
  ]);
  const mes = nomeDoMes(agora);
  const parados = n.mes.valor.linhas.reduce((s, l) => s + l.parados, 0);
  const resposta = n.mes.resposta;
  const naMeta = resposta !== null && resposta <= c.janela_min;
  const semHorario = partes(agora).mes === 11 ? fimDeAno(agora).filter((d) => d > agora && !(chaveDia(d) in c.especiais) && expedienteDoDia(d, expediente(c))) : [];
  const cheio = uso >= LIMITE.mes * 0.8;
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 16 }}>
        <CartaoDaLista c={c} />
        <div className="panel col" style={{ gap: 16, justifyContent: "space-between" }}>
          <span className="sub" style={{ fontSize: 15 }}>Pode voltar com quem quase marcou</span>
          <div className="col" style={{ gap: 6 }}>
            <span className="big" style={{ color: "#A0560E", whiteSpace: "nowrap" }} title={contaDoValor(n.mes.valor.linhas)}>{parados ? faixa(n.mes.valor.total) : "R$ 0"}</span>
            <span className="mut" style={{ fontSize: 14 }}>{parados === 1 ? "1 paciente parou" : `${mil(parados)} pacientes pararam`} em {mes}</span>
            {n.mes.voltou > 0 && <span className="sub" style={{ fontSize: 14 }}>{valorCurto(n.mes.voltou)} já voltaram para a agenda</span>}
          </div>
        </div>
        <div className="panel col" style={{ gap: 16, justifyContent: "space-between" }}>
          <span className="sub" style={{ fontSize: 15 }}>Primeira resposta no horário</span>
          <div className="col" style={{ gap: 8 }}>
            <span style={{ fontSize: 56, lineHeight: 1, fontWeight: 300, letterSpacing: -2 }}>{duracao(resposta)}</span>
            <span className="row" style={{ gap: 8 }}>
              <span className={naMeta ? "chip ok" : "chip warn"}>Meta: {c.janela_min} min</span>
              {n.mes.antes !== null && <span className="mut" style={{ fontSize: 14 }}>era {duracao(n.mes.antes)} em {nomeDoMes(inicioDoMes(agora, -1))}</span>}
            </span>
          </div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 16, flex: 1, minHeight: 420 }}>
        <div className="panel col" style={{ gap: 20 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="col" style={{ gap: 2 }}>
              <span className="h3">Retomados em {mes}</span>
              <span className="mut" style={{ fontSize: 13 }}>Desfecho lido nas conversas</span>
            </div>
            <Legenda {...n.mes.desfechos} />
          </div>
          {n.mes.desfechos.total ? (
            <Colunas fatias={n.mes.dias.map((d, i) => ({ ...d, hoje: i === n.mes.dias.length - 1, rotulo: i === n.mes.dias.length - 1 ? "hoje" : String(d.dia), titulo: `Dia ${d.dia}`, fechado: !d.aberto }))} />
          ) : (
            <div className="col" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
              <Ilustra nome="lista" altura={96} centro />
              <span style={{ fontSize: 16 }}>Ninguém retomado neste mês ainda</span>
            </div>
          )}
        </div>
        <div className="panel col" style={{ gap: 6 }}>
          <span className="h3" style={{ paddingBottom: 10 }}>Pendências</span>
          {lista.desde && lista.desde < inicioDoDia(agora) && (
            <div className="pend">
              <span className="pico w"><Icone nome="balao" tam={18} /></span>
              <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>{lista.alta} com mais chance {lista.alta === 1 ? "espera" : "esperam"} {ha(lista.desde, agora).replace("ontem", "desde ontem")}</span>
                {lista.valor > 0 && <span className="mut" style={{ fontSize: 13 }}>{lista.alta === 1 ? "Pode" : "Podem"} render até {valorCurto(lista.valor)}</span>}
              </div>
              <Link href="/recepcao" className="act lk">Abrir</Link>
            </div>
          )}
          {semHorario.length > 0 && (
            <div className="pend">
              <span className="pico w"><Icone nome="relogio" tam={18} /></span>
              <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 500 }}>Fim de ano sem horário</span>
                <span className="mut" style={{ fontSize: 13 }}>{new Intl.ListFormat("pt-BR").format(semHorario.map(dataCurta))} {semHorario.length > 1 ? "contam como dia normal" : "conta como dia normal"}</span>
              </div>
              <Link href="/config/horario" className="act lk">Ajustar</Link>
            </div>
          )}
          {convite && (
            <div className="pend">
              <span className="pico"><Icone nome="pessoa" tam={18} /></span>
              <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis" }}>{convite.email.split("@")[0]} ainda não entrou</span>
                <span className="mut" style={{ fontSize: 13 }}>Convite de {convite.papel === "gestao" ? "gestão" : "recepção"} enviado {ha(convite.criado_em, agora)}</span>
              </div>
              <Enviar acao={reenviarConvite.bind(null, convite.email)} feito="Reenviado">Reenviar</Enviar>
            </div>
          )}
          <div className="pend">
            <span className={cheio ? "pico w" : "pico"}><Icone nome="grafico" tam={18} /></span>
            <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>{mil(uso)} de {mil(LIMITE.mes)} conversas</span>
              <span className="mut" style={{ fontSize: 13 }}>{ritmo(uso, agora)}</span>
              <div className="bar" style={{ marginTop: 8 }}>
                <div style={{ width: `${Math.min(100, (uso / LIMITE.mes) * 100)}%`, background: cheio ? "#E8962E" : undefined }} />
              </div>
            </div>
            <Link href="/planos" className="act lk">Ver planos</Link>
          </div>
        </div>
      </div>
    </>
  );
}

/** O que esperar do limite do mês no ritmo de agora. */
function ritmo(uso: number, agora: Date) {
  if (uso >= LIMITE.mes) return "Limite atingido. Conversas novas voltam a ser lidas no dia 1º";
  const inicio = inicioDoMes(agora).getTime();
  const enche = uso ? inicio + ((agora.getTime() - inicio) * LIMITE.mes) / uso : Infinity;
  return enche < inicioDoMes(agora, 1).getTime() ? `No ritmo atual, o limite chega perto de ${dataCurta(new Date(enche))}` : "No ritmo atual, cabe no mês";
}
