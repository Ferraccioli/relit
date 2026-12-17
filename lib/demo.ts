import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { json, sql } from "./banco.ts";
import { somarMeses } from "./cobranca.ts";
import { type Episodio, HORARIO_PADRAO, expedienteDoDia, paradoSemMarcar, situacao } from "./motor.ts";
import { trabalhar } from "./rotina.ts";
import { expediente, lerClinica, lerEpisodios, lerServicos } from "./sincronia.ts";
import { DIA, MIN, inicioDoDia, inicioDoMes } from "./tempo.ts";

const SERVICOS = [["Consulta completa", 170], ["Cirurgia de pterígio", 2500], ["Cirurgia de catarata", 4000]] as const;
const RAZOES = ["Parou de responder", "Achou caro", "Parou de responder", "Horário não serviu", "Marcou em outro lugar"];
/** Episódios que pararam há menos que isso ficam para a lista de hoje. */
const DIAS_EM_ABERTO = 3;

/** Número de 0 a 1 que é sempre o mesmo para o mesmo texto. */
const sorte = (s: string) => createHash("sha256").update(s).digest().readUInt32BE(0) / 2 ** 32;

/** Cria uma clínica fictícia com dois meses de acompanhamento: diagnósticos, retomadas com desfecho, relatórios e a lista de hoje. */
export async function montarDemonstracao(usuarioId: string) {
  const agora = new Date();
  const conectou = new Date(inicioDoMes(agora, -2).getTime() + 10 * 60 * MIN);
  const valeAte = somarMeses(conectou, 3);
  const cartao = json({ bandeira: "Visa", final: "4242", validade: "08/29" });
  const [c] = await sql<{ id: string }[]>`
    insert into clinicas ${sql({ nome: "Clínica Lumi", cnpj: "", telefone: "(98) 98100-2040", endereco: "Av. Um, 1600, sala 123, Paço do Lumiar, MA", horario: json(HORARIO_PADRAO), passo: 5, plano: "acompanhamento", assinatura: "ativa", assinada_em: conectou, vale_ate: valeAte, cartao, agencia_nome: "Agência Up", agencia_email: "agencia@example.com", agencia_ativa: true, trava_em: agora })} returning id`;
  try {
    await encher(c.id, conectou, agora, cartao);
  } catch (erro) {
    await sql`delete from clinicas where id = ${c.id}`;
    throw erro;
  }
  // Quem pediu só entra no fim: antes disso a clínica está pela metade.
  await sql`insert into membros (clinica_id, usuario_id, papel) values (${c.id}, ${usuarioId}, 'gestao')`;
}

async function encher(clinicaId: string, conectou: Date, agora: Date, cartao: ReturnType<typeof json>) {
  await sql`insert into servicos ${sql(SERVICOS.map(([nome, preco], ordem) => ({ clinica_id: clinicaId, nome, preco, ordem })))}`;
  await sql`
    insert into numeros ${sql({ clinica_id: clinicaId, telefone: "(98) 98100-2040", origem: "simulado", semente: `demo-${randomUUID()}`, conectado_em: conectou, aberto_em: new Date(agora.getTime() - 4 * DIA) })}`;
  await sql`
    insert into pagamentos ${sql([
      { clinica_id: clinicaId, produto: "diagnostico", valor: 1497, metodo: "cartao", estado: "pago", cartao, criado_em: conectou, pago_em: conectou },
      { clinica_id: clinicaId, produto: "acompanhamento", valor: 0, metodo: "credito", estado: "pago", cartao: null, criado_em: conectou, pago_em: conectou },
    ])}`;
  await equipe(clinicaId, conectou);
  // Com `listas_ate` no futuro a lista de hoje espera as retomadas passadas. A primeira volta recebe o histórico; a segunda, as conversas até hoje.
  await sql`update clinicas set trava_em = null, listas_ate = ${new Date(agora.getTime() + DIA)} where id = ${clinicaId}`;
  await trabalhar(clinicaId, 0);
  await trabalhar(clinicaId, 0);
  // A rotina normal só lê os últimos 31 dias; a demonstração precisa de todos.
  const antigos = await sql<{ id: string }[]>`select id from episodios where clinica_id = ${clinicaId} and analisadas < mensagens`;
  await lerEpisodios(antigos.map((x) => x.id), await lerClinica(clinicaId), await lerServicos(clinicaId), async () => {});
  await diagnosticosDaEpoca(clinicaId, conectou);
  await retomadasPassadas(clinicaId, conectou, agora);
  await sql`update clinicas set listas_ate = null where id = ${clinicaId}`;
  await trabalhar(clinicaId, 0);
}

async function equipe(clinicaId: string, desde: Date) {
  const pessoas = [["Lívia Rocha", "livia.rocha@example.com"], ["Paulo Souza", "paulo.souza@example.com"]];
  for (const [nome, email] of pessoas) {
    const [u] = await sql<{ id: string }[]>`insert into usuarios (nome, email) values (${nome}, ${email}) on conflict (email) do update set nome = excluded.nome returning id`;
    await sql`insert into membros (clinica_id, usuario_id, papel, criado_em) values (${clinicaId}, ${u.id}, 'recepcao', ${desde})`;
  }
  await sql`insert into links (token_hash, tipo, email, clinica_id, papel, expira_em) values (${randomUUID()}, 'convite', 'renata.teles@example.com', ${clinicaId}, 'recepcao', now() + interval '7 days')`;
}

/** Refaz os dois diagnósticos como se tivessem saído no dia da conexão, com os 30 dias anteriores a ela. */
async function diagnosticosDaEpoca(clinicaId: string, conectou: Date) {
  await sql`delete from diagnosticos where clinica_id = ${clinicaId}`;
  const eps = await sql<Episodio[]>`
    select id, conversa_id, inicio, primeira_resposta_em, ultima_em, ultima_de, mensagens, servico_id, comercial, agendou, analise
    from episodios where clinica_id = ${clinicaId} and ultima_em < ${conectou} and analise is not null order by inicio desc`;
  for (const [tipo, limite] of [["gratis", 100], ["completo", 1000]] as const) {
    const alvo = eps.slice(0, limite);
    await sql`insert into diagnosticos ${sql({ clinica_id: clinicaId, tipo, de: alvo[alvo.length - 1].inicio, ate: conectou, episodios: alvo.map((e) => e.id), retrato: json(alvo), criado_em: conectou, pronto_em: conectou })}`;
  }
}

/** Marca como retomado quem parou desde a conexão, no dia seguinte de atendimento, e sorteia como terminou. */
async function retomadasPassadas(clinicaId: string, conectou: Date, agora: Date) {
  const c = await lerClinica(clinicaId);
  const e = expediente(c);
  const eps = await sql<Episodio[]>`select * from episodios where clinica_id = ${clinicaId} and ultima_em between ${conectou} and ${inicioDoDia(agora, -DIAS_EM_ABERTO)} and analise is not null and not agendou`;
  const aba = { textoErrado: "errados", semResposta: "novos", parou: "parados" } as const;
  const itens = eps.flatMap((ep) => {
    const s = situacao(ep, agora, e, c.janela_min);
    if (!paradoSemMarcar(s)) return [];
    let dia = inicioDoDia(ep.ultima_em, 2);
    while (!expedienteDoDia(dia, e)) dia = inicioDoDia(dia, 1);
    const feito = new Date(dia.getTime() + (8.2 + sorte(`h${ep.id}`) * 3.5) * 60 * MIN);
    if (feito >= inicioDoDia(agora)) return [];
    const r = sorte(ep.id);
    const recente = agora.getTime() - feito.getTime() < 5 * DIA;
    const visto = recente && r > 0.5 ? null : r < 0.36 ? "agendou" : "nao";
    return [{
      clinica_id: clinicaId, episodio_id: ep.id, aba: aba[s as keyof typeof aba], mensagens: ep.mensagens, mensagem: ep.analise!.mensagem, entrou_em: new Date(dia.getTime() + 8 * 60 * MIN),
      estado: "mandado", feito_em: feito, desfecho: visto, razao: visto === "nao" ? RAZOES[Math.floor(sorte(`r${ep.id}`) * RAZOES.length)] : null, desfecho_em: visto ? new Date(Math.min(feito.getTime() + DIA, agora.getTime() - DIA)) : null,
    }];
  });
  for (let i = 0; i < itens.length; i += 200) await sql`insert into itens ${sql(itens.slice(i, i + 200))} on conflict do nothing`;
}
