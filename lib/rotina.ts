import "server-only";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "./banco.ts";
import { girarAssinatura } from "./cobranca.ts";
import { enviar } from "./correio.ts";
import { esvaziarFila } from "./oficial.ts";
import { acesso } from "./sessao.ts";
import { analisar, cenarioDa, fecharDiagnosticos, lerClinica, lerEpisodios, lerNumeros, lerServicos, notificar, podeAnalisar, receberHistorico, receberNovas } from "./sincronia.ts";
import { type Clinica, LIMITE } from "./tipos.ts";

/**
 * Faz o trabalho pendente da clínica, do começo ao fim: anda a cobrança, recebe o histórico, traz mensagens novas,
 * fecha o diagnóstico e faz a análise que alguém pediu. Só uma execução por clínica; a segunda volta na hora.
 * `ritmo` é a pausa entre blocos do histórico simulado, para a tela mostrar o andamento.
 */
export async function trabalhar(clinicaId: string, ritmo = 900) {
  const [minha] = await sql`update clinicas set trava_em = now() where id = ${clinicaId} and (trava_em is null or trava_em < now() - interval '90 seconds') returning id`;
  if (!minha) return;
  const renovar = () => sql`update clinicas set trava_em = now() where id = ${clinicaId}`;
  try {
    const clinica = await girarAssinatura(await lerClinica(clinicaId));
    const servicos = await lerServicos(clinicaId);
    const cenario = cenarioDa(clinica, servicos);
    // Lê as conversas do diagnóstico enquanto o histórico chega, para a prévia já ter valor.
    const lerChegadas = async () => {
      await renovar();
      const recentes = await sql<{ id: string }[]>`select id from episodios where clinica_id = ${clinicaId} order by inicio desc limit ${LIMITE.gratis}`;
      await lerEpisodios(recentes.map((e) => e.id), clinica, servicos, renovar);
    };
    for (const n of await lerNumeros(clinicaId)) {
      if (n.origem === "oficial") await esvaziarFila(n.id);
      if (n.origem !== "simulado") continue;
      if (n.historico === "recebendo") await receberHistorico(n, cenario, ritmo, lerChegadas);
      else if (n.conectado && (n.historico === "completo" || n.sem_historico_em)) await receberNovas(n, cenario, new Date());
    }
    await fecharDiagnosticos(clinica, servicos, renovar);
    // Lido de novo: o pedido pode ter chegado enquanto o histórico entrava.
    const agora = await lerClinica(clinicaId);
    if (agora.analise_pedida_em && podeAnalisar(agora)) await avisarAnalise(agora, await analisar(agora, servicos, renovar));
    await sql`update clinicas set sincronizada_em = now() where id = ${clinicaId}`;
  } finally {
    await sql`update clinicas set trava_em = null where id = ${clinicaId}`;
  }
}

async function avisarAnalise(c: Clinica, { n, alta }: { n: number; alta: number }) {
  const texto = n === 0 ? "Análise pronta: ninguém para retomar" : `Análise pronta: ${n} para retomar${alta ? `, ${alta} ${alta === 1 ? "quente" : "quentes"}` : ""}`;
  if (c.avisos.analise.tela) await notificar(c.id, null, texto, "/recepcao");
  if (!c.avisos.analise.email || !c.analise_pedida_por) return;
  const [quem] = await sql<{ email: string }[]>`select email from usuarios where id = ${c.analise_pedida_por}`;
  if (quem) await enviar({ para: quem.email, assunto: "Sua análise ficou pronta", corpo: `${texto}.` });
}

/** Há o que fazer agora: passou um minuto da última vez, ou tem uma análise pedida. */
const atrasada = (c: Clinica, agora: Date) => !c.sincronizada_em || agora.getTime() - c.sincronizada_em.getTime() > 60_000 || (!!c.analise_pedida_em && podeAnalisar(c, agora));

/** Acesso de uma tela do produto. Dispara o trabalho pendente depois da resposta; `trabalhando` avisa que a tela vai mudar. */
export const preparar = cache(async () => {
  const a = await acesso();
  if (a.clinica.passo < 5) redirect("/comecar");
  const agora = new Date();
  const atrasou = atrasada(a.clinica, agora);
  if (atrasou) after(() => trabalhar(a.clinica.id));
  return { ...a, agora, trabalhando: atrasou || !!a.clinica.trava_em };
});

/** Como `preparar`, para telas só da gestão. A recepção volta para a lista. */
export async function prepararGestao() {
  const a = await preparar();
  if (a.papel !== "gestao") redirect("/recepcao");
  return a;
}
