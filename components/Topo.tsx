export function Topo({ titulo, sub, lado }: { titulo: string; sub?: string; lado?: React.ReactNode }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", gap: 24, minHeight: 48 }}>
      <div className="col" style={{ gap: 6 }}>
        <h1 className="h2" style={{ fontSize: 32 }}>{titulo}</h1>
        {sub && <span className="mut" style={{ fontSize: 15 }}>{sub}</span>}
      </div>
      <div className="row" style={{ gap: 10 }}>{lado}</div>
    </div>
  );
}
