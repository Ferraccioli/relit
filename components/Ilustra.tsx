type Nome = "pausado" | "numero" | "relatorio" | "equipe" | "senha" | "vazio" | "link" | "senha-nova" | "pago" | "lista" | "faturas" | "zerada";

export function Ilustra({ nome, altura, centro }: { nome: Nome; altura: number; centro?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/ilustra/${nome}.svg`} alt="" style={{ height: altura, width: "auto", alignSelf: centro ? "center" : "flex-start", flex: "none", display: "block" }} />;
}
