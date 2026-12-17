"use client";
import { strFromU8, unzip, type Unzipped } from "fflate";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { enviarConversas } from "@/acoes/clinica";
import type { ConversaEnviada } from "@/lib/entrada.ts";
import { autorDaClinica, type ConversaLida, lerConversa, textosAutomaticos } from "@/lib/whatsapp.ts";
import { Icone } from "./Icone";
import { Botao, Erro } from "./Pecas";

const abrir = (dados: Uint8Array) => new Promise<Unzipped>((ok, erro) => unzip(dados, { filter: (f) => /\.(txt|zip)$/i.test(f.name) }, (e, r) => (e ? erro(e) : ok(r))));

/** Acha as conversas dentro do .zip, inclusive quando ele junta vários .zip exportados. Áudio e foto nem são abertos. */
async function lerArquivo(arquivo: File): Promise<ConversaLida[]> {
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  if (/\.txt$/i.test(arquivo.name)) return [lerConversa(strFromU8(dados), arquivo.name)];
  const achadas: ConversaLida[] = [];
  const entrar = async (conteudo: Uint8Array, nome: string, fundo: number) => {
    for (const [caminho, bytes] of Object.entries(await abrir(conteudo))) {
      if (/\.zip$/i.test(caminho)) {
        if (fundo < 3) await entrar(bytes, caminho, fundo + 1);
      } else achadas.push(lerConversa(strFromU8(bytes), /_chat\.txt$/i.test(caminho) ? nome : caminho));
    }
  };
  await entrar(dados, arquivo.name, 0);
  return achadas.filter((c) => c.mensagens.length);
}

function preparar(lidas: ConversaLida[], clinica: string): ConversaEnviada[] {
  const com = lidas.map((c, i) => {
    const outro = c.mensagens.find((m) => m.autor !== clinica)?.autor;
    return { contato: c.contato || outro || `Contato ${i + 1}`, mensagens: c.mensagens.slice(-5000).map((m) => ({ de: m.autor === clinica ? ("clinica" as const) : ("contato" as const), em: m.em.getTime(), texto: m.texto.slice(0, 5000), automatica: false })) };
  });
  const primeiras = com.map((c) => {
    const i = c.mensagens.findIndex((m) => m.de === "clinica");
    return i > 0 ? { m: c.mensagens[i], atrasoMs: c.mensagens[i].em - c.mensagens[0].em, texto: c.mensagens[i].texto } : null;
  });
  const automaticos = textosAutomaticos(primeiras.filter((p) => p !== null));
  for (const c of com) for (const m of c.mensagens) if (m.de === "clinica" && automaticos.has(m.texto)) m.automatica = true;
  return com;
}

/** Blocos pequenos o bastante para o limite de envio do servidor. */
function emBlocos(conversas: ConversaEnviada[]) {
  const blocos: ConversaEnviada[][] = [[]];
  let peso = 0;
  for (const c of conversas) {
    const p = JSON.stringify(c).length;
    if (peso + p > 600_000 || blocos[blocos.length - 1].length >= 100) {
      blocos.push([]);
      peso = 0;
    }
    blocos[blocos.length - 1].push(c);
    peso += p;
  }
  return blocos;
}

/** Entrada das conversas exportadas do WhatsApp. O arquivo é aberto neste navegador; só o texto das conversas sobe. */
export function EnviarArquivo() {
  const { push, refresh } = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [envio, setEnvio] = useState<{ nome: string; feitas: number; total: number } | null>(null);
  const [duvida, setDuvida] = useState<{ nome: string; lidas: ConversaLida[]; autores: string[] } | null>(null);

  async function enviar(nome: string, lidas: ConversaLida[], clinica: string) {
    setDuvida(null);
    const conversas = preparar(lidas, clinica);
    const blocos = emBlocos(conversas);
    let feitas = 0;
    setEnvio({ nome, feitas, total: conversas.length });
    for (const [i, b] of blocos.entries()) {
      const falha = await enviarConversas(b, { primeiro: i === 0, ultimo: i === blocos.length - 1, total: conversas.length });
      if (falha) {
        setEnvio(null);
        return setErro(falha);
      }
      feitas += b.length;
      setEnvio({ nome, feitas, total: conversas.length });
    }
    push("/inicio");
    refresh();
  }

  async function escolher(arquivos: FileList | null) {
    const lista = [...(arquivos ?? [])];
    if (!lista.length) return;
    setErro(null);
    try {
      const nome = lista.length > 1 ? `${lista.length} arquivos` : lista[0].name;
      const lidas = (await Promise.all(lista.map(lerArquivo))).flat().filter((c) => c.mensagens.length);
      if (!lidas.length) return setErro("Não achamos conversas aqui. Exporte pelo WhatsApp e envie o .zip.");
      const clinica = autorDaClinica(lidas);
      if (clinica) await enviar(nome, lidas, clinica);
      else setDuvida({ nome, lidas, autores: [...new Set(lidas.flatMap((c) => c.mensagens.map((m) => m.autor)))].slice(0, 6) });
    } catch {
      setEnvio(null);
      setErro("Não deu para ler este arquivo. Exporte de novo e envie o .zip.");
    }
  }

  if (envio)
    return (
      <div className="row" style={{ gap: 16, padding: 18, borderRadius: 20, background: "#F7F7F5" }}>
        <div className="col" style={{ gap: 10, flex: 1, minWidth: 0 }}>
          <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 15, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{envio.nome}</span>
            <span className="mut" style={{ fontSize: 14 }}>{Math.round((envio.feitas / envio.total) * 100)}%</span>
          </div>
          <div className="upl">
            <div style={{ width: `${Math.max(4, (envio.feitas / envio.total) * 100)}%` }} />
          </div>
          <span className="mut" style={{ fontSize: 13 }}>{envio.feitas} de {envio.total} conversas</span>
        </div>
      </div>
    );
  if (duvida)
    return (
      <div className="col" style={{ gap: 12, padding: 18, borderRadius: 20, background: "#F7F7F5" }}>
        <span style={{ fontSize: 15, fontWeight: 500 }}>Qual destes nomes é o da clínica?</span>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {duvida.autores.map((a) => (
            <Botao key={a} type="button" className="btn2" style={{ height: 40, fontSize: 14, background: "#FFFFFF" }} onClick={() => enviar(duvida.nome, duvida.lidas, a)}>
              {a}
            </Botao>
          ))}
        </div>
      </div>
    );
  return (
    <div className="col" style={{ gap: 10 }}>
      <button
        type="button"
        className={sobre ? "solta sobre" : "solta"}
        onClick={() => campo.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setSobre(true))}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => (e.preventDefault(), setSobre(false), escolher(e.dataTransfer.files))}
      >
        <span style={{ width: 44, height: 44, borderRadius: "50%", background: "#F2F2EF", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icone nome="enviar" />
        </span>
        <span style={{ fontSize: 15 }}>
          Arraste as conversas exportadas ou <u>escolha um arquivo</u>
        </span>
        <span className="hint">.zip exportado pelo WhatsApp</span>
      </button>
      <input ref={campo} type="file" accept=".zip,.txt" multiple hidden onChange={(e) => (escolher(e.target.files), (e.target.value = ""))} />
      {erro && <Erro>{erro}</Erro>}
    </div>
  );
}
