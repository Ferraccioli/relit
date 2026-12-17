import { Atualiza } from "@/components/Atualiza";
import { Aviso, type AvisoNaTela } from "@/components/Aviso";
import { Casca } from "@/components/Casca";
import { sql } from "@/lib/banco.ts";
import { contarLista } from "@/lib/painel.ts";
import { preparar } from "@/lib/rotina.ts";
import { acompanhando } from "@/lib/sincronia.ts";

const PLANO = { gratis: "Diagnóstico grátis", diagnostico: "Diagnóstico completo", acompanhamento: "Acompanhamento" };

export default async function Produto({ children }: { children: React.ReactNode }) {
  const { usuario, clinica, papel, agora, trabalhando } = await preparar();
  const ativa = acompanhando(clinica, agora);
  const [lista, [aviso]] = await Promise.all([
    ativa ? contarLista(clinica.id) : null,
    sql<AvisoNaTela[]>`
      select n.id, n.texto, n.link from notificacoes n join membros m on m.clinica_id = n.clinica_id and m.usuario_id = ${usuario.id}
      where n.clinica_id = ${clinica.id} and (n.papel is null or n.papel = m.papel) and n.criada_em > greatest(m.avisos_vistos_em, now() - interval '12 hours') order by n.criada_em desc limit 1`,
  ]);
  return (
    <div className="r">
      <Atualiza ativo={trabalhando} />
      <Aviso novo={aviso ?? null} />
      <div className="casca">
        <Casca
          clinica={{ nome: clinica.nome, logo: clinica.logo }}
          plano={PLANO[clinica.plano]}
          pessoa={{ nome: usuario.nome, foto: usuario.foto }}
          papel={papel}
          admin={usuario.admin}
          lista={lista?.n ?? 0}
          trancado={{ recepcao: !ativa, relatorios: !ativa && clinica.plano === "acompanhamento" }}
        />
        {children}
      </div>
    </div>
  );
}
