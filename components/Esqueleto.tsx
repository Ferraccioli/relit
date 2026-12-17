import type { CSSProperties } from "react";

const Bloco = (estilo: CSSProperties) => <span className="sk" style={estilo} />;
const Linhas = ({ n }: { n: number }) => <div className="col" style={{ gap: 10, flex: 1, minHeight: 0 }}>{Array.from({ length: n }, (_, i) => <Bloco key={i} flex={1} minHeight={48} borderRadius={18} />)}</div>;
const Lista = ({ n }: { n: number }) => <div className="col" style={{ gap: 14 }}><Bloco height={18} width={150} borderRadius={9} /><Linhas n={n} /></div>;

function Miolo({ titulo, largura, children }: { titulo?: string; largura?: number; children: React.ReactNode }) {
  return (
    <main className="miolo col alto" aria-busy="true">
      <div className="row" style={{ justifyContent: "space-between", minHeight: 58 }}>
        {titulo ? <h1 className="h2" style={{ fontSize: 32 }}>{titulo}</h1> : <div className="col" style={{ gap: 10 }}><Bloco height={32} width={300} borderRadius={10} /><Bloco height={16} width={180} borderRadius={8} /></div>}
        {largura && <Bloco height={44} width={largura} borderRadius={999} />}
      </div>
      {children}
    </main>
  );
}

export const EsqueletoInicio = () => (
  <Miolo largura={200}>
    <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 16 }}>{[0, 1, 2].map((i) => <Bloco key={i} height={232} borderRadius={24} />)}</div>
    <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, flex: 1, minHeight: 0 }}><Lista n={6} /><Bloco borderRadius={24} /></div>
  </Miolo>
);

export const EsqueletoRecepcao = () => (
  <Miolo titulo="Recepção" largura={420}>
    <div className="row" style={{ flex: 1, minHeight: 0, alignItems: "stretch", gap: 16 }}>
      <div className="col" style={{ width: 400, flex: "none" }}><Linhas n={7} /></div>
      <Bloco flex={1} height="auto" borderRadius={24} />
    </div>
  </Miolo>
);

export const EsqueletoRelatorio = ({ titulo }: { titulo: string }) => (
  <Miolo titulo={titulo} largura={200}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>{[0, 1, 2, 3].map((i) => <Bloco key={i} height={128} borderRadius={20} />)}</div>
    <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr", gap: 16, flex: 1, minHeight: 0 }}><Bloco borderRadius={24} /><Lista n={5} /><Lista n={3} /></div>
  </Miolo>
);

export const EsqueletoConfig = () => (
  <div className="panel col" style={{ flex: 1, minWidth: 0, gap: 28, padding: 32 }} aria-busy="true">
    <Bloco height={30} width={180} borderRadius={10} />
    <div className="col" style={{ gap: 10 }}>{Array.from({ length: 8 }, (_, i) => <Bloco key={i} height={60} borderRadius={18} />)}</div>
  </div>
);
