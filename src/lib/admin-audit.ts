import { sql } from "./db";
import { newId } from "./ids";

export async function auditAdmin(actor: string, action: string, target?: string, detail?: string) {
  await sql(
    "insert into admin_audit (id, actor, action, target, detail) values ($1, $2, $3, $4, $5)",
    [newId("aud"), actor, action, target ?? null, detail ?? null],
  );
}
