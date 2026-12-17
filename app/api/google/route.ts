import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { origem } from "@/lib/correio.ts";
import { googleLigado } from "@/lib/google.ts";
import { novoToken } from "@/lib/senha.ts";

export async function GET() {
  if (!googleLigado()) redirect("/entrar");
  const estado = novoToken();
  (await cookies()).set("relit_google", estado, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/google", maxAge: 600 });
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: `${await origem()}/api/google/volta`, response_type: "code", scope: "openid email profile", state: estado, prompt: "select_account" });
  redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}
