import postgres from "postgres";

const aberto = globalThis as { relitSql?: postgres.Sql };

/** Conexão pelo pooler em modo transação, que não aceita comando preparado. */
export const sql = (aberto.relitSql ??= postgres(process.env.DATABASE_URL!, {
  prepare: false,
  max: 6,
  // Duas consultas seguidas na mesma conexão travam o pooler em modo transação.
  max_pipeline: 1,
  idle_timeout: 20,
}));

export const json = (v: unknown) => sql.json(v as postgres.JSONValue);
