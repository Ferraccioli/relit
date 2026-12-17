import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { json, sql } from "./banco.ts";
import { somarMeses } from "./cobranca.ts";
import { type Episodio, HORARIO_PADRAO, cirurgiaPadrao, expedienteDoDia, paradoSemMarcar, situacao, taxaPadrao, valorDoPaciente } from "./motor.ts";
import { trabalhar } from "./rotina.ts";
import { EPISODIOS, expediente, lerClinica, lerDesfechos, lerEpisodios, lerServicos } from "./sincronia.ts";
import { DIA, MIN, inicioDoDia, inicioDoMes } from "./tempo.ts";
import { PRECO } from "./tipos.ts";

const SERVICOS = [["Consulta completa", 170], ["Cirurgia de pterígio", 2500], ["Cirurgia de catarata", 4000]] as const;
const CLINICAS = [["Clínica Lumi", "São Luís, MA"], ["Visão Norte", "Imperatriz, MA"], ["Olhar Saúde", "Teresina, PI"], ["Vista Clara", "Belém, PA"]] as const;
/** Episódios que pararam há menos que isso ficam para a análise de hoje. */
const DIAS_EM_ABERTO = 3;

/** Número de 0 a 1 que é sempre o mesmo para o mesmo texto. */
const sorte = (s: string) => createHash("sha256").update(s).digest().readUInt32BE(0) / 2 ** 32;

/** Cria uma clínica fictícia com dois meses de acompanhamento: diagnósticos, retomadas com desfecho, relatórios e a lista de hoje. Quem pede vira também a agência dela. */
export async function montarDemonstracao(usuario: { id: string; email: string }) {
  const agora = new Date();
  const conectou = new Date(inicioDoMes(agora, -2).getTime() + 10 * 60 * MIN);
  const valeAte = somarMeses(conectou, 3);
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from membros where usuario_id = ${usuario.id}`;
  const [nome, cidade] = CLINICAS[n % CLINICAS.length];
  const [agencia] = await sql<{ id: string }[]>`insert into agencias (nome, email) values ('Agência Up', ${usuario.email}) on conflict (email) do update set nome = agencias.nome returning id`;
  const cartao = json({ bandeira: "Visa", final: "4242", validade: "08/29" });
  const [c] = await sql<{ id: string }[]>`
    insert into clinicas ${sql({ nome, cidade, cnpj: "", telefone: "(98) 98100-2040", endereco: `Av. Um, 1600, sala 123, ${cidade}`, horario: json(HORARIO_PADRAO), passo: 5, plano: "acompanhamento", assinatura: "ativa", assinada_em: conectou, vale_ate: valeAte, cartao, agencia_id: agencia.id, agencia_ativa: true, trava_em: agora })} returning id`;
  try {
    await encher(c.id, conectou, agora, cartao);
  } catch (erro) {
    await sql`delete from clinicas where id = ${c.id}`;
    throw erro;
  }
  // Quem pediu só entra no fim: antes disso a clínica está pela metade.
  await sql`insert into membros (clinica_id, usuario_id, papel) values (${c.id}, ${usuario.id}, 'gestao')`;
}

async function encher(clinicaId: string, conectou: Date, agora: Date, cartao: ReturnType<typeof json>) {
  await sql`insert into servicos ${sql(SERVICOS.map(([nome, preco], ordem) => ({ clinica_id: clinicaId, nome, preco, taxa: taxaPadrao(nome), cirurgia: cirurgiaPadrao(nome), ordem })))}`;
  await sql`
    insert into numeros ${sql({ clinica_id: clinicaId, telefone: "(98) 98100-2040", origem: "simulado", semente: `demo-${randomUUID()}`, conectado_em: conectou, aberto_em: new Date(agora.getTime() - 4 * DIA) })}`;
  await sql`
    insert into pagamentos ${sql([
      { clinica_id: clinicaId, produto: "diagnostico", valor: PRECO.diagnostico, metodo: "cartao", estado: "pago", cartao, criado_em: conectou, pago_em: conectou },
      { clinica_id: clinicaId, produto: "acompanhamento", valor: 0, metodo: "credito", estado: "pago", cartao: null, criado_em: conectou, pago_em: conectou },
    ])}`;
  await equipe(clinicaId, conectou);
  // A primeira volta recebe o histórico; a segunda, as conversas até hoje.
  await sql`update clinicas set trava_em = null where id = ${clinicaId}`;
  await trabalhar(clinicaId, 0);
  await trabalhar(clinicaId, 0);
  await lerTudo(clinicaId);
  await diagnosticosDaEpoca(clinicaId, conectou);
  await retomadasPassadas(clinicaId, conectou, agora);
  // Recebe de novo desde a conexão: agora as conversas retomadas seguem com a resposta do paciente.
  await sql`update numeros set ate = ${conectou} where clinica_id = ${clinicaId}`;
  await trabalhar(clinicaId, 0);
  await lerTudo(clinicaId);
  await lerDesfechos(await lerClinica(clinicaId), conectou, agora);
  await sql`update clinicas set analise_pedida_em = now() where id = ${clinicaId}`;
  await trabalhar(clinicaId, 0);
  // Como se a recepção pedisse a análise todo dia: cada paciente entrou na lista no dia seguinte ao que parou, e o prazo de retorno conta dali.
  // Um em cada três está na lista há mais tempo, para a demonstração ter prazo vencido.
  await sql`
    update itens i set entrou_em = least(i.entrou_em, date_trunc('day', e.ultima_em) + interval '1 day 11 hours' - case when abs(hashtext(i.id::text)) % 3 = 0 then interval '3 days' else interval '0' end)
    from episodios e where e.id = i.episodio_id and i.clinica_id = ${clinicaId} and i.estado = 'aberto'`;
}

/** A análise normal só lê os últimos 31 dias; a demonstração precisa de todos. */
async function lerTudo(clinicaId: string) {
  const alvo = await sql<{ id: string }[]>`select id from episodios where clinica_id = ${clinicaId} and analisadas < mensagens`;
  await lerEpisodios(alvo.map((x) => x.id), await lerClinica(clinicaId), await lerServicos(clinicaId), async () => {});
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
  const eps = await sql<Episodio[]>`${EPISODIOS} where e.clinica_id = ${clinicaId} and e.ultima_em < ${conectou} and e.analise is not null order by e.inicio desc`;
  for (const [tipo, limite] of [["gratis", 100], ["completo", 1000]] as const) {
    const alvo = eps.slice(0, limite);
    await sql`insert into diagnosticos ${sql({ clinica_id: clinicaId, tipo, de: alvo[alvo.length - 1].inicio, ate: conectou, episodios: alvo.map((e) => e.id), retrato: json(alvo), criado_em: conectou, pronto_em: conectou })}`;
  }
}

/** Marca como retomado quem parou desde a conexão. No mês atual a recepção retoma mais rápido que no anterior, para o plano de ação ter o antes e o agora. */
async function retomadasPassadas(clinicaId: string, conectou: Date, agora: Date) {
  const c = await lerClinica(clinicaId);
  const e = expediente(c);
  const eps = await sql<Episodio[]>`select * from episodios where clinica_id = ${clinicaId} and ultima_em between ${conectou} and ${inicioDoDia(agora, -DIAS_EM_ABERTO)} and analise is not null and not agendou`;
  const servicos = await lerServicos(clinicaId);
  const itens = eps.flatMap((ep) => {
    if (!paradoSemMarcar(situacao(ep, agora, e, c.janela_min)) || !ep.analise!.mensagem) return [];
    let dia = inicioDoDia(ep.ultima_em, 2);
    while (!expedienteDoDia(dia, e)) dia = inicioDoDia(dia, 1);
    const entrou = new Date(dia.getTime() + 8 * 60 * MIN);
    const x = sorte(`d${ep.id}`);
    const atraso = ep.ultima_em >= inicioDoMes(agora) ? (x < 0.6 ? 0 : x < 0.85 ? 1 : 2) : x < 0.3 ? 0 : x < 0.5 ? 1 : x < 0.75 ? 2 : 3;
    for (let n = 0; n < atraso; n++) do dia = inicioDoDia(dia, 1); while (!expedienteDoDia(dia, e));
    const feito = new Date(dia.getTime() + (8.2 + sorte(`h${ep.id}`) * 3.5) * 60 * MIN);
    if (feito >= inicioDoDia(agora)) return [];
    return [{
      clinica_id: clinicaId, episodio_id: ep.id, mensagens: ep.mensagens, mensagem: ep.analise!.mensagem, chance: ep.analise!.chance, valor: valorDoPaciente(ep.servico_id, servicos),
      entrou_em: entrou, visto_em: feito, estado: "mandado", feito_em: feito,
    }];
  });
  for (let i = 0; i < itens.length; i += 200) await sql`insert into itens ${sql(itens.slice(i, i + 200))} on conflict do nothing`;
}
