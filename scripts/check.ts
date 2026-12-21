import { join } from "node:path";
import { readStore } from "./entries.ts";

const { plugins, themes, problems } = readStore(join(import.meta.dir, ".."));
if (problems.length > 0) {
  for (const problem of problems) console.error(process.env.GITHUB_ACTIONS ? `::error::${problem}` : problem);
  process.exit(1);
}
console.log(`${plugins.length} Plugins and ${themes.length} Themes are fine.`);
