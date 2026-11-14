// Starts the dev server in local mode (embedded Postgres, no Supabase), even when .env.local has
// Supabase settings. Next.js never overrides a variable that's already set, so blank values here
// win over the file. Use it to try new migrations before applying them to the real project.
import { spawn } from "node:child_process";

const blank = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
const env = { ...process.env, PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR || ".data/pglite" };
for (const key of blank) env[key] = "";

const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "dev", ...process.argv.slice(2)], { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
