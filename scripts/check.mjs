// Syntax-checks every source, test, and script file, so new modules cannot be missed.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const files = ["src", "tests", "scripts"].flatMap((folder) => readdirSync(join(root, folder), { recursive: true })
  .filter((file) => /\.m?js$/.test(file)).map((file) => join(root, folder, file)));
const failed = files.filter((file) => spawnSync(process.execPath, ["--check", file], { stdio: "inherit" }).status !== 0);
console.log(`Checked ${files.length} files, ${failed.length} with syntax errors.`);
process.exitCode = failed.length ? 1 : 0;
