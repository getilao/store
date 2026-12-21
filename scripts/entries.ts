import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv from "ajv/dist/2020";
import manifestSchema from "../schemas/manifest.schema.json";
import themeSchema from "../schemas/theme.schema.json";
import { hardToRead } from "./readable.ts";

export type Icon = { type: string; path?: string; [key: string]: unknown };
export type Manifest = {
  id: string;
  name: string;
  description: string;
  author: string;
  license: string;
  icon: Icon;
  color?: string;
  commands?: { id: string; title: string; icon?: Icon }[];
  fallbacks?: { id: string; icon?: Icon }[];
  permissions?: string[];
};
export type Theme = {
  name: string;
  description: string;
  author: string;
  license: string;
  appearance: "light" | "dark";
  colors?: Record<string, string>;
};
export type Kind = "plugins" | "themes";
export type Entry<T> = { id: string; folder: string; files: string[]; about: T; readme: string | null };
export type Removal = { reason: string; blocked?: boolean };
export type Store = {
  plugins: Entry<Manifest>[];
  themes: Entry<Theme>[];
  removed: Record<Kind, Record<string, Removal>>;
  problems: string[];
};

export const LICENSES = [
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "MPL-2.0",
  "GPL-3.0-only",
  "GPL-3.0-or-later",
];

const BUILT_IN_PLUGINS = [
  "appearance",
  "apps",
  "bangs",
  "calculator",
  "clipboard",
  "color-picker",
  "define",
  "emoji",
  "files",
  "ilao",
  "media",
  "notes",
  "quicklinks",
  "quit-apps",
  "reminders",
  "screenshots",
  "settings",
  "snippets",
  "switch-windows",
  "system",
  "timers",
  "window-management",
  "windows-settings",
];
const BUILT_IN_THEMES = [
  "catppuccin-latte",
  "catppuccin-mocha",
  "dark",
  "gruvbox-dark",
  "gruvbox-light",
  "light",
  "nord",
  "rose-pine",
  "rose-pine-dawn",
  "tokyo-night",
  "tokyo-night-day",
];

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const WINDOWS_KEEPS = /^(con|prn|aux|nul|com\d|lpt\d)$/;
const GITHUB_NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const EXACT_VERSION = /^\d+\.\d+\.\d+(-[\w.]+)?$/;
const LARGEST_IMAGE = 256 * 1024;
const LARGEST_FILE = 1024 * 1024;

const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });
const fitsManifest = ajv.compile(manifestSchema);
const fitsTheme = ajv.compile(themeSchema);

export function readStore(root: string): Store {
  const problems: string[] = [];
  const removed = readRemoved(root, problems);
  const plugins = folders(root, "plugins", problems).flatMap((id) => readPlugin(root, id, problems) ?? []);
  const themes = folders(root, "themes", problems).flatMap((id) => readTheme(root, id, problems) ?? []);
  for (const [kind, entries, builtIn] of [
    ["plugins", plugins, BUILT_IN_PLUGINS],
    ["themes", themes, BUILT_IN_THEMES],
  ] as const) {
    const names = new Map<string, string>();
    for (const { id, folder, about } of entries) {
      if (builtIn.includes(id)) problems.push(`${folder}: ilao comes with "${id}", so pick another id.`);
      if (id in removed[kind]) problems.push(`${folder}: it's also in removed.json. Keep it in one of them.`);
      const taken = names.get(about.name.toLowerCase());
      if (taken) problems.push(`${folder}: ${taken} is called "${about.name}" too.`);
      names.set(about.name.toLowerCase(), folder);
    }
  }
  return { plugins, themes, removed, problems };
}

function folders(root: string, kind: Kind, problems: string[]): string[] {
  const parent = join(root, kind);
  if (!existsSync(parent)) return [];
  return readdirSync(parent, { withFileTypes: true })
    .filter((found) => found.name !== ".gitkeep")
    .filter((found) => {
      const fine =
        found.isDirectory() && ID.test(found.name) && !WINDOWS_KEEPS.test(found.name) && found.name.length <= 40;
      if (!fine) {
        problems.push(
          `${kind}/${found.name}: everything here has to be a folder named with lowercase letters, digits and single hyphens, 40 at most.`,
        );
      }
      return fine;
    })
    .map((found) => found.name)
    .sort();
}

function filesIn(root: string, folder: string, problems: string[]): string[] {
  const files: string[] = [];
  const walk = (inside: string) => {
    for (const name of readdirSync(join(root, folder, inside)).sort()) {
      if (inside === "" && name === "node_modules") continue;
      const path = inside ? `${inside}/${name}` : name;
      const about = lstatSync(join(root, folder, path));
      if (about.isSymbolicLink()) problems.push(`${folder}/${path}: links aren't allowed.`);
      else if (about.isDirectory()) walk(path);
      else {
        if (about.size > LARGEST_FILE) problems.push(`${folder}/${path}: it's larger than 1 MB.`);
        files.push(path);
      }
    }
  };
  walk("");
  return files;
}

function readJson(path: string, shown: string, problems: string[]): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    problems.push(`${shown}: ${existsSync(path) ? `it isn't valid JSON: ${(e as Error).message}` : "it's missing."}`);
    return undefined;
  }
}

function missing(shown: string, about: Record<string, unknown>, problems: string[]) {
  const { description, author, license } = about;
  if (typeof description !== "string" || description.length < 10 || description.length > 120) {
    problems.push(`${shown}: "description" has to be one sentence of 10 to 120 characters.`);
  }
  if (typeof author !== "string" || !GITHUB_NAME.test(author)) {
    problems.push(`${shown}: "author" has to be your GitHub username.`);
  }
  if (typeof license !== "string" || !LICENSES.includes(license)) {
    problems.push(`${shown}: "license" has to be one of ${LICENSES.join(", ")}.`);
  }
}

function fits(check: typeof fitsTheme, value: unknown, shown: string, problems: string[]): boolean {
  if (check(value)) return true;
  for (const { instancePath, message, params } of check.errors ?? []) {
    const extra = (params as { additionalProperty?: string }).additionalProperty;
    problems.push(`${shown}: ${instancePath || "it"} ${message}${extra ? ` ("${extra}")` : ""}.`);
  }
  return false;
}

function readme(root: string, folder: string, files: string[]): string | null {
  return files.includes("README.md") ? readFileSync(join(root, folder, "README.md"), "utf8") : null;
}

function readTheme(root: string, id: string, problems: string[]): Entry<Theme> | null {
  const folder = `themes/${id}`;
  const files = filesIn(root, folder, problems);
  for (const file of files) {
    if (!["theme.json", "README.md", "LICENSE"].includes(file))
      problems.push(`${folder}/${file}: a Theme doesn't need this.`);
  }
  const shown = `${folder}/theme.json`;
  const theme = readJson(join(root, shown), shown, problems);
  if (theme === undefined || !fits(fitsTheme, theme, shown, problems)) return null;
  missing(shown, theme as Record<string, unknown>, problems);
  problems.push(...hardToRead(theme as Theme).map((why) => `${shown}: ${why}`));
  return { id, folder, files, about: theme as Theme, readme: readme(root, folder, files) };
}

export function imagesOf({ icon, commands = [], fallbacks = [] }: Manifest): string[] {
  const icons = [icon, ...[...commands, ...fallbacks].map((c) => c.icon)];
  return [...new Set(icons.flatMap((i) => (i?.type === "image" && i.path ? [i.path] : [])))];
}

function readPlugin(root: string, id: string, problems: string[]): Entry<Manifest> | null {
  const folder = `plugins/${id}`;
  const files = filesIn(root, folder, problems);
  const shown = `${folder}/manifest.json`;
  const found = readJson(join(root, shown), shown, problems);
  checkPackage(root, folder, files, problems);
  if (found === undefined || !fits(fitsManifest, found, shown, problems)) return null;
  const manifest = found as Manifest;
  missing(shown, manifest, problems);
  if (manifest.id !== id) problems.push(`${shown}: its "id" is "${manifest.id}", but its folder is "${id}".`);
  if (!manifest.icon) problems.push(`${shown}: the Store needs an "icon".`);
  const images = imagesOf(manifest);
  for (const image of images) {
    if (!files.includes(image)) problems.push(`${shown}: there is no image ${image}.`);
    else if (!/\.(png|jpe?g|webp)$/i.test(image))
      problems.push(`${folder}/${image}: an icon has to be a PNG, JPEG or WebP.`);
    else if (lstatSync(join(root, folder, image)).size > LARGEST_IMAGE) {
      problems.push(`${folder}/${image}: an icon can't be larger than 256 KB.`);
    }
  }
  const known = ["manifest.json", "package.json", "bun.lock", "tsconfig.json", "README.md", "LICENSE", ...images];
  for (const file of files) {
    if (known.includes(file) || /^src\/.+\.(tsx?|json)$/.test(file)) continue;
    problems.push(`${folder}/${file}: only source in src/, icons and the usual files belong here.`);
  }
  if (!files.some((file) => /^src\/index\.tsx?$/.test(file)))
    problems.push(`${folder}: there is no src/index.tsx or src/index.ts.`);
  return { id, folder, files, about: manifest, readme: readme(root, folder, files) };
}

function checkPackage(root: string, folder: string, files: string[], problems: string[]) {
  const shown = `${folder}/package.json`;
  const found = readJson(join(root, shown), shown, problems) as Record<string, unknown> | undefined;
  if (!found) return;
  if (!files.includes("bun.lock")) problems.push(`${folder}/bun.lock: it's missing. Run \`bun install\` to make it.`);
  for (const key of ["trustedDependencies", "patchedDependencies", "overrides", "resolutions", "workspaces"]) {
    if (key in found) problems.push(`${shown}: "${key}" isn't allowed.`);
  }
  const wanted = { ...(found.dependencies as object), ...(found.devDependencies as object) } as Record<string, string>;
  if (!("@ilao/api" in wanted)) problems.push(`${shown}: it has to use @ilao/api.`);
  for (const [name, version] of Object.entries(wanted)) {
    if (!EXACT_VERSION.test(version))
      problems.push(`${shown}: write an exact version of ${name}, such as "1.2.3", not "${version}".`);
  }
  if (files.includes("bun.lock")) {
    for (const [name, { from }] of packagesIn(readFileSync(join(root, folder, "bun.lock"), "utf8"))) {
      if (from !== null) problems.push(`${folder}/bun.lock: ${name} comes from ${from}, not from npm.`);
    }
  }
}

export function packagesIn(lock: string): Map<string, { id: string; from: string | null }> {
  const { packages = {} } = Bun.JSONC.parse(lock) as { packages?: Record<string, unknown[]> };
  return new Map(
    Object.entries(packages).map(([name, [id, registry, , hash]]) => {
      const fromNpm = /@\d+\.\d+\.\d+[^:/]*$/.test(String(id)) && registry === "" && /^sha512-/.test(String(hash));
      return [name, { id: String(id), from: fromNpm ? null : String(registry || id) }];
    }),
  );
}

function readRemoved(root: string, problems: string[]): Store["removed"] {
  const none = { plugins: {}, themes: {} };
  const found = readJson(join(root, "removed.json"), "removed.json", problems) as Store["removed"] | undefined;
  if (!found) return none;
  for (const kind of ["plugins", "themes"] as const) {
    for (const [id, { reason, blocked }] of Object.entries(found[kind] ?? {})) {
      if (typeof reason !== "string" || reason.length < 5) problems.push(`removed.json: say why ${id} was removed.`);
      if (kind === "themes" && blocked)
        problems.push(`removed.json: ${id} is a Theme, and only Plugins can be blocked.`);
    }
  }
  return { ...none, ...found };
}
