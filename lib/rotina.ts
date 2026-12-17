import "server-only";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "./banco.ts";
import { girarAssinatura } from "./cobranca.ts";
import { ultimaLista } from "./motor.ts";
import { acesso } from "./sessao.ts";
import { acompanhando, cenarioDa, expediente, fecharDiagnosticos, lerClinica, lerNumeros, lerPendentes, lerServicos, montarLista, receberHistorico, receberNovas } from "./sincronia.ts";
import type { Clinica } from "./tipos.ts";

/**
 * Faz o trabalho pendente da clínica, do começo ao fim: anda a cobrança, recebe o histórico, traz mensagens novas,
 * lê as conversas, fecha o diagnóstico e monta a lista da recepção. Só uma execução por clínica; a segunda volta na hora.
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
    for (const n of await lerNumeros(clinicaId)) {
      if (n.origem !== "simulado") continue;
      if (n.historico === "recebendo") await receberHistorico(n, cenario, ritmo, renovar);
      else if (n.conectado && (n.historico === "completo" || n.sem_historico_em)) await receberNovas(n, cenario, new Date());
    }
    await fecharDiagnosticos(clinica, servicos, renovar);
    if (acompanhando(clinica)) {
      await lerPendentes(clinica, servicos, renovar);
      await montarLista(clinica, new Date());
    }
    await sql`update clinicas set sincronizada_em = now() where id = ${clinicaId}`;
  } finally {
    await sql`update clinicas set trava_em = null where id = ${clinicaId}`;
  }
}

/** Há o que fazer agora: passou um minuto da última vez, ou saiu uma lista que ainda não foi montada. */
function atrasada(c: Clinica, agora: Date) {
  if (!c.sincronizada_em || agora.getTime() - c.sincronizada_em.getTime() > 60_000) return true;
  const turno = acompanhando(c, agora) ? ultimaLista(agora, expediente(c)) : null;
  return !!turno && (!c.listas_ate || c.listas_ate < turno);
}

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
