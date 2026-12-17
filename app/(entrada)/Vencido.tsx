import Link from "next/link";
import { Ilustra } from "@/components/Ilustra";

export function Vencido({ titulo = "Este link venceu", texto = "O link de senha vale por 1 hora.", para = "/esqueci-senha", botao = "Pedir outro link" }) {
  return (
    <>
      <Ilustra nome="link" altura={130} />
      <div className="col" style={{ gap: 10 }}>
        <h1 className="h2">{titulo}</h1>
        <span className="sub" style={{ fontSize: 16, lineHeight: 1.5 }}>{texto}</span>
      </div>
      <Link href={para} className="btn" style={{ width: "100%" }}>
        {botao}
      </Link>
    </>
  );
}
