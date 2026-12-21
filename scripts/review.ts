import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { packagesIn } from "./entries.ts";

const root = resolve(import.meta.dir, "..");
const [base, submitter] = process.argv.slice(2);
if (!base || !submitter) throw new Error("Use `bun scripts/review.ts <base commit> <GitHub username>`.");

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const before = (path: string) => {
  try {
    return git("show", `${base}:${path}`);
  } catch {
    return null;
  }
};
const after = (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : null);
const parsed = (text: string | null) => {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
};
const code = (text: unknown) => `\`${String(text).replace(/[`\r\n]/g, "")}\``;

const changed = git("diff", "--name-only", "--no-renames", "-z", base, "HEAD").split("\0").filter(Boolean);
const folders = [...new Set(changed.flatMap((file) => /^(plugins|themes)\/[^/]+(?=\/)/.exec(file)?.[0] ?? []))];
const lines: string[] = [];
for (const folder of folders) {
  const file = `${folder}/${folder.startsWith("plugins") ? "manifest" : "theme"}.json`;
  const [was, is] = [parsed(before(file)), parsed(after(file))];
  lines.push(`### ${code(folder)}`, was ? (is ? "Changed." : "**Deleted.**") : "New.");
  const owner = was?.author ?? is?.author;
  if (owner && String(owner).toLowerCase() !== submitter.toLowerCase()) {
    lines.push(
      `- ⚠️ ${code(submitter)} sent this, but its author is ${code(owner)}. ${was ? "Wait for the author's OK." : ""}`,
    );
  }
  if (was && is && was.author !== is.author)
    lines.push(`- ⚠️ Its author changes from ${code(was.author)} to ${code(is.author)}.`);
  const more = (is?.permissions ?? []).filter((p: string) => !(was?.permissions ?? []).includes(p));
  if (more.length > 0) lines.push(`- New Permissions: ${more.map(code).join(", ")}`);
  const [had, has] = [before, after].map((read) => packagesIn(read(`${folder}/bun.lock`) ?? "{}"));
  const known = new Set([...had.values()].map((p) => p.id));
  const added = [...has.values()].map((p) => p.id).filter((id) => !known.has(id));
  if (added.length > 0) lines.push(`- New packages: ${added.map(code).join(", ")}`);
}
const others = changed.filter((file) => !folders.some((folder) => file.startsWith(`${folder}/`)));
if (others.length > 0) lines.push("### ⚠️ Outside Plugins and Themes", ...others.map((file) => `- ${code(file)}`));

const summary = `## What to look at\n\n${lines.join("\n\n") || "Nothing changed."}\n`;
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
