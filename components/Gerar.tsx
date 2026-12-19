"use client";
import { useState } from "react";
import { gerarMensagem } from "@/acoes/mensagem";
import { Icone } from "./Icone";
import { Anel } from "./Pecas";

type Estado = "gerando" | "falhou" | "mudou" | undefined;

/** Mensagens escritas a pedido, por episódio. A escrita só começa no clique. */
export function useGerar() {
  const [geradas, setGeradas] = useState<Record<string, string>>({});
  const [estado, setEstado] = useState<Record<string, Estado>>({});
  const gerar = async (id: string) => {
    setEstado((e) => ({ ...e, [id]: "gerando" }));
    const texto = await gerarMensagem(id).catch(() => undefined);
    if (texto) setGeradas((g) => ({ ...g, [id]: texto }));
    setEstado((e) => ({ ...e, [id]: texto ? undefined : texto === null ? "mudou" : "falhou" }));
    return !!texto;
  };
  return { geradas, estado, gerar };
}
const AVISO = { falhou: "Não deu certo. Tente de novo.", mudou: "A conversa andou. Confira no WhatsApp antes de retomar." };

/** `principal` quando gerar é o próximo passo da tela. */
export function BotaoGerar({ estado, gerar, principal }: { estado: Estado; gerar: () => void; principal?: boolean }) {
  if (estado === "mudou") return <span className="mut" role="status" style={{ fontSize: 14, whiteSpace: "normal" }}>{AVISO.mudou}</span>;
  return (
    <span className="row" style={{ gap: 12 }}>
      <button type="button" className={principal ? "btn" : "act row"} style={principal ? undefined : { gap: 8, height: 40 }} disabled={estado === "gerando"} aria-busy={estado === "gerando"} onClick={gerar}>
        {estado === "gerando" ? <Anel tam={16} cor={principal ? "#55595F" : "#15171B"} /> : <Icone nome="balao" tam={principal ? 18 : 16} />}
        {estado === "gerando" ? "Escrevendo" : "Gerar mensagem"}
      </button>
      {estado === "falhou" && <span role="alert" style={{ fontSize: 14, color: "#B3261E", whiteSpace: "normal" }}>{AVISO.falhou}</span>}
    </span>
  );
}
