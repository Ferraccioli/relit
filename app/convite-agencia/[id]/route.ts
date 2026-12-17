import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/banco.ts";

/** Link de convite da agência: guarda de qual agência veio e leva para criar a conta. A clínica liga os números a ela ao se cadastrar. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (/^[0-9a-f-]{36}$/.test(id)) {
    const [a] = await sql`select 1 from agencias where id = ${id}`;
    if (a) (await cookies()).set("relit_agencia", id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  }
  redirect("/criar-conta");
}
