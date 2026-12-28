import { Pool } from "pg";
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";
const config = loadConfig(process.env);
const pool = new Pool({ connectionString: config.DATABASE_URL, max: 5 });
await pool.query("SELECT 1");
const app = createApp(config);
app.addHook("onClose", () => pool.end());
await app.listen({ host: "0.0.0.0", port: config.PORT });
