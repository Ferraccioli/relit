"use client";
import { useState, useTransition } from "react";
import { desconectar, reconectar, registrarInteresse } from "@/acoes/clinica";
import { EnviarArquivo } from "@/components/EnviarArquivo";
import { Icone } from "@/components/Icone";
import { Ilustra } from "@/components/Ilustra";
import { Botao, Janela } from "@/components/Pecas";
import { JanelaCodigo } from "@/components/Reconectar";

type Numero = { id: string; telefone: string; rotulo: string; origem: "simulado" | "arquivo" | "oficial"; conectado: boolean; desde: string; conversas: number; lidas: string; dias: number };
const dias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);
const cartao = { gap: 20, padding: 24, borderRadius: 20, background: "#F7F7F5" } as const;

export function Numeros({ numeros, email, pediu, ia }: { numeros: Numero[]; email: string; pediu: boolean; ia: boolean }) {
  const [tirar, setTirar] = useState<Numero | null>(null);
  const [voltar, setVoltar] = useState<string | null>(null);
  const [pedir, setPedir] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [ocupado, comecar] = useTransition();
  const um = numeros.length === 1 ? numeros[0] : null;
  // O número real não lê código aqui: volta a valer o endereço que a Meta já usa.
  const reconectarNumero = (n: Numero) => (n.origem === "oficial" ? comecar(() => reconectar(n.id)) : setVoltar(n.id));
  const ligados = numeros.filter((n) => n.conectado).length;
  const celular = (
    <div className="avatar" style={{ width: 52, height: 52, background: "#FFFFFF" }}>
      <Icone nome="celular" tam={24} />
    </div>
  );
  return (
    <div className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }}>
      <h2 className="h2">WhatsApp</h2>
      {um?.origem === "arquivo" && (
        <div className="row" style={cartao}>
          {celular}
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span style={{ fontSize: 18, fontWeight: 500 }}>Conversas enviadas por arquivo</span>
            <span className="mut" style={{ fontSize: 14 }}>Desde {um.desde}. Mande um arquivo novo quando quiser atualizar.</span>
          </div>
        </div>
      )}
      {um && um.origem !== "arquivo" && (
        <>
          <div className="row" style={cartao}>
            {celular}
            <div className="col" style={{ gap: 4, flex: 1 }}>
              <span style={{ fontSize: 18, fontWeight: 500 }}>{um.telefone}</span>
              <span className="mut" style={{ fontSize: 14 }}>Número dos anúncios · desde {um.desde}</span>
            </div>
            {um.conectado ? (
              <span className="chip ok"><Icone nome="ok" tam={14} />Conectado</span>
            ) : (
              <div className="row" style={{ gap: 14 }}>
                <span className="chip bad"><Icone nome="desconectado" tam={14} />Desconectado</span>
                <button type="button" className="btn" onClick={() => reconectarNumero(um)} style={{ height: 44, fontSize: 14 }}>Conectar de novo</button>
              </div>
            )}
          </div>
          {um.conectado && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div className="col" style={{ gap: 6, padding: 20, borderRadius: 18, background: "#F7F7F5" }}>
                <span className="mut" style={{ fontSize: 14 }}>Mensagens analisadas, últimos 7 dias</span>
                <span style={{ fontSize: 32, fontWeight: 300, letterSpacing: -1 }}>{um.lidas}</span>
              </div>
              <div className="col" style={{ gap: 6, padding: 20, borderRadius: 18, background: "#FBF3E7" }}>
                <span style={{ fontSize: 14, color: "#8A4B0C" }}>Abra o WhatsApp no celular em até</span>
                <div className="row" style={{ gap: 10, alignItems: "baseline", color: "#6A4210" }}>
                  <span style={{ fontSize: 32, fontWeight: 300, letterSpacing: -1 }}>{dias(um.dias)}</span>
                  <span style={{ fontSize: 14 }}>para seguir conectado</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {!um && (
        <>
          <div className="col" style={{ gap: 6 }}>
            <span className="h3">{ligados === numeros.length ? `${ligados} números conectados` : ligados ? `${ligados} de ${numeros.length} números ${ligados === 1 ? "conectado" : "conectados"}` : "Nenhum número conectado"}</span>
            <span className="sub" style={{ fontSize: 15 }}>A Recepção junta as conversas de todos. Números dos últimos 7 dias.</span>
          </div>
          <div className="col" style={{ gap: 12 }}>
            {numeros.map((n) => (
              <div key={n.id} className="num">
                {celular}
                <div className="col" style={{ gap: 8 }}>
                  <span style={{ fontSize: 18, fontWeight: 500, whiteSpace: "nowrap" }}>{n.origem === "arquivo" ? "Arquivo enviado" : n.telefone}</span>
                  <div className="row" style={{ gap: 10 }}>
                    <span className="tag">{n.rotulo}</span>
                    <span className="mut" style={{ fontSize: 14, whiteSpace: "nowrap" }}>desde {n.desde}</span>
                  </div>
                </div>
                <div className="k"><b>{n.conversas.toLocaleString("pt-BR")}</b><span>conversas</span></div>
                <div className="k"><b>{n.lidas}</b><span>analisadas</span></div>
                {n.origem !== "arquivo" && (
                  <div className="col" style={{ gap: 6, justifySelf: "end", alignItems: "flex-end" }}>
                    {n.conectado ? (
                      <>
                        {n.dias <= 3 ? <span className="chip warn"><Icone nome="triangulo" tam={14} />Abra no celular em até {dias(n.dias)}</span> : <span className="chip ok"><Icone nome="ok" tam={14} />Conectado</span>}
                        <button type="button" className="btn3 danger" onClick={() => setTirar(n)} style={{ height: 32, fontSize: 14, textDecorationColor: "#E9B4AE" }}>Desconectar</button>
                      </>
                    ) : (
                      <>
                        <span className="chip bad"><Icone nome="desconectado" tam={14} />Desconectado</span>
                        <button type="button" className="btn3" onClick={() => reconectarNumero(n)} style={{ height: 32, fontSize: 14 }}>Conectar de novo</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="col" style={{ gap: 14, paddingTop: 24, borderTop: "1px solid #ECECE8" }}>
        <div className="col" style={{ gap: 4 }}>
          <span className="h3">Enviar conversas por arquivo</span>
          <span className="mut" style={{ fontSize: 14 }}>No WhatsApp: abra a conversa, toque em Exportar conversa e escolha sem mídia.</span>
        </div>
        {ia ? <EnviarArquivo /> : <span className="sub" style={{ fontSize: 15 }}>A leitura de conversas reais ainda não foi ligada neste ambiente.</span>}
      </div>
      <div className="row" style={{ gap: 10, paddingTop: 8 }}>
        <button type="button" className="btn2" onClick={() => (setPedir(true), setEnviado(pediu))}><Icone nome="mais" tam={16} />{um ? "Conectar outro número" : "Pedir mais um número"}</button>
        <span style={{ flex: 1 }} />
        {um && um.origem !== "arquivo" && um.conectado && <button type="button" className="btn3 danger" onClick={() => setTirar(um)} style={{ textDecorationColor: "#E9B4AE" }}>Desconectar</button>}
      </div>
      {voltar && <JanelaCodigo titulo="Conectar o WhatsApp" numeroId={voltar} fechar={() => setVoltar(null)} />}
      {tirar && (
        <Janela titulo={um ? "Desconectar o WhatsApp?" : "Desconectar este número?"} sub={um ? "As conversas novas param de entrar e a recepção fica sem lista. O que já foi analisado continua aqui." : "As conversas novas dele param de entrar. O outro número continua conectado."} largura={480} fechar={() => setTirar(null)}>
          <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn3 danger" disabled={ocupado} onClick={() => comecar(async () => (await desconectar(tirar.id), setTirar(null)))} style={{ textDecorationColor: "#E9B4AE", marginRight: "auto" }}>Desconectar</button>
            <button type="button" className="btn" onClick={() => setTirar(null)}>Voltar</button>
          </div>
        </Janela>
      )}
      {pedir && (
        <Janela largura={520} gap={28} fechar={() => setPedir(false)}>
          <Ilustra nome="numero" altura={130} />
          {enviado ? (
            <>
              <div className="col" style={{ gap: 10 }}>
                <h2 className="h2">Pedido enviado</h2>
                <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>A resposta chega em {email}.</span>
              </div>
              <button type="button" className="btn" onClick={() => setPedir(false)} style={{ width: "100%" }}>Fechar</button>
            </>
          ) : (
            <>
              <div className="col" style={{ gap: 10 }}>
                <h2 className="h2">{um ? "Seu plano inclui 1 número" : "Pedir mais um número"}</h2>
                <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>{um ? "Quer analisar também o número da recepção? A gente libera mais um no seu plano." : "A gente confere o seu plano e libera mais um número."}</span>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <Botao type="button" ocupado={ocupado} onClick={() => comecar(async () => (await registrarInteresse("numero"), setEnviado(true)))} style={{ flex: 1 }}>Pedir mais um número</Botao>
                <button type="button" className="btn2" onClick={() => setPedir(false)}>Agora não</button>
              </div>
            </>
          )}
        </Janela>
      )}
    </div>
  );
}
