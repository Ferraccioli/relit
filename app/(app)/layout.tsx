import { Casca } from "@/components/Casca";
import { contarLista } from "@/lib/painel.ts";
import { preparar } from "@/lib/rotina.ts";
import { acompanhando } from "@/lib/sincronia.ts";

const PLANO = { gratis: "Diagnóstico grátis", diagnostico: "Diagnóstico completo", acompanhamento: "Acompanhamento" };

export default async function Produto({ children }: { children: React.ReactNode }) {
  const { usuario, clinica, papel, agora } = await preparar();
  const ativa = acompanhando(clinica, agora);
  return (
    <div className="r">
      <div className="casca">
        <Casca
          clinica={{ nome: clinica.nome, logo: clinica.logo }}
          plano={PLANO[clinica.plano]}
          pessoa={{ nome: usuario.nome, foto: usuario.foto }}
          papel={papel}
          admin={usuario.admin}
          lista={ativa ? await contarLista(clinica.id) : 0}
          trancado={{ recepcao: !ativa, relatorios: !ativa && clinica.plano === "acompanhamento" }}
        />
        {children}
      </div>
    </div>
  );
}
