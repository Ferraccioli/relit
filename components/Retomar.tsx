"use client";
import { useState } from "react";
import type { Retomar } from "@/lib/painel.ts";
import { BotaoGerar, useGerar } from "./Gerar";
import { Icone } from "./Icone";
import { Selo } from "./Partes";
import { Copiar } from "./Pecas";

const POR_PAGINA = 6;

/** Tabela paginada de quem retomar, com a mensagem que a clínica pede, copia ou abre no WhatsApp Web. */
export function TabelaRetomar({ pessoas }: { pessoas: Retomar[] }) {
  const [pagina, setPagina] = useState(0);
  const { geradas, estado, gerar } = useGerar();
  const de = pagina * POR_PAGINA;
  const ultima = Math.ceil(pessoas.length / POR_PAGINA) - 1;
  return (
    <>
      <div className="pt hd">
        <span>Paciente</span>
        <span>Chance</span>
        <span>Pedido</span>
        <span>Onde parou</span>
        <span>Mensagem pronta</span>
        <span />
      </div>
      {pessoas.slice(de, de + POR_PAGINA).map((x) => ({ ...x, mensagem: geradas[x.id] ?? x.mensagem })).map((p) => (
        <div key={p.id} className="pt">
          <div className="col" style={{ gap: 2, minWidth: 0 }}>
            <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis" }}>{p.nome}</span>
            {p.final && !p.nome.startsWith("Final ") && <span className="mut" style={{ fontSize: 13 }}>final {p.final}</span>}
          </div>
          <span><Selo chance={p.chance} /></span>
          <span>{p.pedido}</span>
          <span className="mut">{p.parou}</span>
          {p.mensagem ? <span className="msg" title={p.mensagem}>{p.mensagem}</span> : <BotaoGerar estado={estado[p.id]} gerar={() => void gerar(p.id)} />}
          <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
            {p.mensagem && <Copiar texto={p.mensagem} className="cp" icone feito="Mensagem copiada" />}
            <a className="wa" href={`https://web.whatsapp.com/send?${new URLSearchParams({ ...(p.telefone ? { phone: p.telefone } : {}), text: p.mensagem })}`} target="_blank" rel="noopener" aria-label={`Abrir ${p.nome} no WhatsApp Web`} title="Abrir no WhatsApp Web">
              <Icone nome="whatsapp" />
            </a>
          </div>
        </div>
      ))}
      <div className="row" style={{ justifyContent: "space-between", paddingTop: 16, borderTop: "1px solid #ECECE8" }}>
        <span className="mut" style={{ fontSize: 14 }}>{de + 1} a {Math.min(pessoas.length, de + POR_PAGINA)} de {pessoas.length}</span>
        {ultima > 0 && (
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className={pagina ? "cp" : "cp dim"} disabled={!pagina} onClick={() => setPagina(pagina - 1)} aria-label="Anteriores"><Icone nome="voltar" tam={18} /></button>
            <button type="button" className={pagina < ultima ? "cp" : "cp dim"} disabled={pagina >= ultima} onClick={() => setPagina(pagina + 1)} aria-label="Próximas"><Icone nome="avancar" tam={18} /></button>
          </div>
        )}
      </div>
    </>
  );
}
