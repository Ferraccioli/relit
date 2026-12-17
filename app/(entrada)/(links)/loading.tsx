import { Anel } from "@/components/Pecas";
import { Centro } from "../Metades";

export default function Conferindo() {
  return (
    <Centro largura={400}>
      <div className="col" style={{ alignItems: "center", gap: 22, padding: "24px 0" }}>
        <Anel tam={56} cor="#15171B" />
        <h1 className="h2">Conferindo o link</h1>
      </div>
    </Centro>
  );
}
