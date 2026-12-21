import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { makeCatalogue } from "./catalogue.ts";
import { readStore } from "./entries.ts";

const root = resolve(import.meta.dir, "..");
const out = join(root, "dist");
const store = readStore(root);
if (store.problems.length > 0) throw new Error(store.problems.join("\n"));

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const { folder } of store.plugins) {
  execFileSync(process.execPath, ["install", "--frozen-lockfile", "--ignore-scripts"], {
    cwd: join(root, folder),
    stdio: "inherit",
  });
}

const now = new Date();
const updated = (folder: string) => {
  const log = spawnSync("git", ["log", "-1", "--format=%cI", "--", folder], { cwd: root, encoding: "utf8" });
  return new Date(log.stdout.trim() || now).toISOString();
};
const catalogue = await makeCatalogue(root, store, out, updated, now);
writeFileSync(join(out, "unsigned.json"), JSON.stringify(catalogue));
console.log(`Built ${catalogue.plugins.length} Plugins and ${catalogue.themes.length} Themes.`);
