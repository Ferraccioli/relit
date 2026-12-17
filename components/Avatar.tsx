import { iniciais } from "@/lib/nomes.ts";

const CORES = { clinica: ["#15171B", "#FFFFFF"], gestao: ["#FBE3C2", "#6A4210"], recepcao: ["#E3E6EC", "#2E3440"], neutro: ["#F2F2EF", "#3A3D44"] };

export function Avatar({ nome, foto, de, tam }: { nome: string; foto?: string | null; de: keyof typeof CORES; tam: number }) {
  const [background, color] = CORES[de];
  return (
    <div className="avatar" style={{ width: tam, height: tam, background: foto ? "#F2F2EF" : background, color, fontSize: tam > 60 ? 22 : tam > 50 ? 18 : 13 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {foto ? <img src={foto} alt="" /> : iniciais(nome)}
    </div>
  );
}
