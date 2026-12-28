import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { beforeAll, expect } from "vitest";
import { migrate } from "../server/store.js";

const schema = "test_" + randomUUID().replaceAll("-", "");
export const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
  options: "-c search_path=" + schema,
});

beforeAll(async () => {
  await pool.query("CREATE SCHEMA " + schema);
  try {
    const current = await pool.query("SELECT current_schema()");
    expect(current.rows).toEqual([{ current_schema: schema }]);
    await Promise.all([migrate(pool), migrate(pool)]);
  } catch (error) {
    await cleanup();
    throw error;
  }
  return cleanup;
});

async function cleanup() {
  try {
    await pool.query("DROP SCHEMA " + schema + " CASCADE");
  } finally {
    await pool.end();
  }
}
