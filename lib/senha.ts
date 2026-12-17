import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const derivar = (senha: string, sal: Buffer) => new Promise<Buffer>((ok, erro) => scrypt(senha.normalize("NFKC"), sal, 64, (e, k) => (e ? erro(e) : ok(k))));

export async function cifrarSenha(senha: string) {
  const sal = randomBytes(16);
  return `${sal.toString("base64")}.${(await derivar(senha, sal)).toString("base64")}`;
}

export async function senhaConfere(senha: string, guardada: string | null) {
  // Sem conta ou sem senha, o cálculo roda igual para o tempo de resposta não revelar quem tem cadastro.
  const [sal, chave] = (guardada ?? `${"A".repeat(22)}==.${"A".repeat(86)}==`).split(".");
  const calculada = await derivar(senha, Buffer.from(sal, "base64"));
  return timingSafeEqual(calculada, Buffer.from(chave, "base64")) && guardada !== null;
}

export const novoToken = () => randomBytes(32).toString("base64url");
export const resumo = (token: string) => createHash("sha256").update(token).digest("hex");
