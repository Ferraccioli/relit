export function Topo({ titulo, junto, sub, lado }: { titulo: string; junto?: React.ReactNode; sub?: string; lado?: React.ReactNode }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", gap: 16, minHeight: 48 }}>
      <div className="col" style={{ gap: 6 }}>
        <div className="row" style={{ gap: 8 }}>
          <h1 className="h2" style={{ fontSize: 32, whiteSpace: "nowrap" }}>{titulo}</h1>
          {junto}
        </div>
        {sub && <span className="mut" style={{ fontSize: 15 }}>{sub}</span>}
      </div>
      <div className="row" style={{ gap: 8 }}>{lado}</div>
    </div>
  );
}
