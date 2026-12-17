"use client";
import { useActionState, useState, useTransition } from "react";
import { apagarClinica, salvarClinica, trocarLogo } from "@/acoes/clinica";
import { Avatar } from "@/components/Avatar";
import { Icone } from "@/components/Icone";
import { Botao, Campo, Erro, imagemPequena, Janela } from "@/components/Pecas";
import { Salvar } from "@/components/Salvar";
import { ESPECIALIDADES } from "@/lib/especialidades.ts";
import { mascaraCnpj, mascaraTelefone } from "@/lib/nomes.ts";
import type { Clinica } from "@/lib/tipos.ts";

const miudo = { height: 40, fontSize: 14 } as const;

export function FormClinica({ c, email, admin }: { c: Pick<Clinica, "nome" | "cnpj" | "telefone" | "especialidade" | "endereco" | "logo">; email: string; admin: boolean }) {
  const [r, agir, ocupado] = useActionState(salvarClinica, null);
  const [cnpj, setCnpj] = useState(mascaraCnpj(c.cnpj));
  const [telefone, setTelefone] = useState(mascaraTelefone(c.telefone));
  const [especialidade, setEspecialidade] = useState(c.especialidade);
  const [janela, setJanela] = useState<"logo" | "apagar" | null>(null);
  return (
    <form action={agir} className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }}>
      <h2 className="h2">Clínica</h2>
      <div className="row" style={{ gap: 18 }}>
        <Avatar nome={c.nome} foto={c.logo} de="clinica" tam={72} />
        <button type="button" className="btn2" onClick={() => setJanela("logo")} style={miudo}><Icone nome="enviar" tam={16} />Trocar logo</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 20px" }}>
        <Campo rotulo="Nome da clínica" name="nome" defaultValue={c.nome} maxLength={80} required />
        <Campo rotulo="CNPJ" name="cnpj" value={cnpj} onChange={(e) => setCnpj(mascaraCnpj(e.target.value))} inputMode="numeric" placeholder="00.000.000/0001-00" />
        <Campo rotulo="Telefone da clínica" name="telefone" value={telefone} onChange={(e) => setTelefone(mascaraTelefone(e.target.value))} inputMode="tel" placeholder="(00) 00000-0000" />
        <label className="field">
          <span className="lbl">Especialidade</span>
          <div className="in">
            <select name="especialidade" value={especialidade} onChange={(e) => setEspecialidade(e.target.value)}>
              {[...new Set([...ESPECIALIDADES, c.especialidade])].map((x) => <option key={x}>{x}</option>)}
            </select>
            <Icone nome="abaixo" tam={18} cor="#6B6F77" />
          </div>
        </label>
      </div>
      <Campo rotulo="Endereço" name="endereco" defaultValue={c.endereco} maxLength={200} />
      <div className="row" style={{ gap: 24, paddingTop: 20, borderTop: "1px solid #ECECE8", flexWrap: "wrap" }}>
        <div className="col" style={{ gap: 4, flex: 1 }}>
          <span style={{ fontSize: 15, fontWeight: 500 }}>Dados da clínica</span>
          <span className="mut" style={{ fontSize: 14 }}>Baixe tudo o que o Relit guardou, ou apague a conta.</span>
        </div>
        <a className="btn2" href="/api/baixar/dados" download style={miudo}><Icone nome="baixar" tam={16} />Baixar dados</a>
        <button type="button" className="btn3 danger" onClick={() => setJanela("apagar")} style={{ textDecorationColor: "#E9B4AE" }}>Apagar conta da clínica</button>
      </div>
      <Salvar ok={r?.ok} erro={r?.erro} ocupado={ocupado} />
      {janela === "logo" && <TrocarLogo fechar={() => setJanela(null)} />}
      {janela === "apagar" && <Apagar email={email} admin={admin} fechar={() => setJanela(null)} />}
    </form>
  );
}

const tamanho = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`);

function TrocarLogo({ fechar }: { fechar: () => void }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [imagem, setImagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const [ocupado, comecar] = useTransition();
  const receber = async (f?: File) => {
    if (!f) return;
    setErro(null);
    setImagem(null);
    if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 5 * 1024 * 1024) return setErro("Use PNG ou JPG de até 5 MB.");
    setArquivo(f);
    try {
      setImagem(await imagemPequena(f));
    } catch {
      setArquivo(null);
      setErro("Não deu para abrir esta imagem.");
    }
  };
  return (
    <Janela titulo="Trocar logo" fechar={fechar}>
      <label className={sobre ? "solta sobre" : "solta"} onDragOver={(e) => (e.preventDefault(), setSobre(true))} onDragLeave={() => setSobre(false)} onDrop={(e) => (e.preventDefault(), setSobre(false), void receber(e.dataTransfer.files[0]))}>
        <Icone nome="enviar" tam={24} />
        <span style={{ fontSize: 16 }}>Arraste a imagem ou escolha um arquivo</span>
        <span className="mut" style={{ fontSize: 14 }}>PNG ou JPG, até 5 MB</span>
        <input type="file" accept="image/png,image/jpeg" onChange={(e) => void receber(e.target.files?.[0])} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
      </label>
      {arquivo && (
        <div className="row" style={{ gap: 14 }}>
          <Avatar nome={arquivo.name} foto={imagem} de="clinica" tam={44} />
          <div className="col" style={{ gap: 6, flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{arquivo.name}</span>
            {imagem ? <span className="mut" style={{ fontSize: 13 }}>Pronta · {tamanho(arquivo.size)}</span> : <div className="upl"><div style={{ width: "60%" }} /></div>}
          </div>
        </div>
      )}
      {erro && <Erro>{erro}</Erro>}
      <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
        <button type="button" className="btn2" onClick={fechar}>Cancelar</button>
        <Botao type="button" disabled={!imagem} ocupado={ocupado} onClick={() => comecar(async () => (await trocarLogo(imagem!), fechar()))}>Salvar</Botao>
      </div>
    </Janela>
  );
}

function Apagar({ email, admin, fechar }: { email: string; admin: boolean; fechar: () => void }) {
  const [apagada, setApagada] = useState(false);
  const [ocupado, comecar] = useTransition();
  // A página seguinte abre do zero: a sessão desta já não vale.
  const sair = () => window.location.assign(admin ? "/comecar" : "/entrar");
  if (apagada)
    return (
      <Janela titulo="Conta apagada" sub={`A confirmação foi para ${email}.`} largura={480} fechar={sair}>
        <button type="button" className="btn" onClick={sair} style={{ width: "100%" }}>Fechar</button>
      </Janela>
    );
  return (
    <Janela titulo="Apagar a conta da clínica?" sub="Conversas, relatórios e equipe somem, e a assinatura é cancelada. Esta ação não tem volta." largura={480} fechar={fechar}>
      <div className="row" style={{ gap: 10, justifyContent: "flex-end" }}>
        <button type="button" className="btn3 danger" disabled={ocupado} onClick={() => comecar(async () => (await apagarClinica(), setApagada(true)))} style={{ textDecorationColor: "#E9B4AE", marginRight: "auto" }}>Apagar conta</button>
        <button type="button" className="btn" onClick={fechar}>Voltar</button>
      </div>
    </Janela>
  );
}
