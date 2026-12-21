import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { imagesOf, type Entry, type Icon, type Manifest, type Removal, type Store, type Theme } from "./entries.ts";

export type PackedFile = { path: string; url: string; sha256: string; size: number };
export type PluginEntry = {
  id: string;
  name: string;
  description: string;
  author: string;
  license: string;
  updated: string;
  needs: string;
  icon: Icon;
  color?: string;
  commands: string[];
  permissions: string[];
  readme: string | null;
  files: PackedFile[];
};
export type ThemeEntry = {
  id: string;
  name: string;
  description: string;
  author: string;
  license: string;
  updated: string;
  needs: string;
  readme: string | null;
  theme: Theme;
};
export type Catalogue = {
  format: 1;
  published: string;
  plugins: PluginEntry[];
  themes: ThemeEntry[];
  removed: { kind: "plugin" | "theme"; id: string; reason: string; blocked: boolean }[];
};

const FIRST_WITH_A_STORE = "0.4.0";

export async function makeCatalogue(
  root: string,
  store: Store,
  out: string,
  updated: (folder: string) => string,
  now: Date,
): Promise<Catalogue> {
  const shared = <T extends Manifest | Theme>({ id, folder, readme, about }: Entry<T>) => ({
    id,
    name: about.name,
    description: about.description,
    author: about.author,
    license: about.license,
    updated: updated(folder),
    readme,
  });
  const plugins: PluginEntry[] = [];
  for (const entry of store.plugins) {
    const { icon, color, commands = [], permissions = [] } = entry.about;
    plugins.push({
      ...shared(entry),
      needs: neededBy(root, entry),
      icon,
      color,
      commands: commands.map((c) => c.title),
      permissions,
      files: await pack(root, entry, out),
    });
  }
  const themes = store.themes.map((entry) => ({ ...shared(entry), needs: FIRST_WITH_A_STORE, theme: entry.about }));
  const gone = (kind: "plugin" | "theme", of: Record<string, Removal>) =>
    Object.entries(of).map(([id, { reason, blocked = false }]) => ({ kind, id, reason, blocked }));
  return {
    format: 1,
    published: now.toISOString(),
    plugins,
    themes,
    removed: [...gone("plugin", store.removed.plugins), ...gone("theme", store.removed.themes)],
  };
}

function neededBy(root: string, { folder }: Entry<Manifest>): string {
  const api = JSON.parse(readFileSync(join(root, folder, "node_modules/@ilao/api/package.json"), "utf8"));
  return typeof api.ilao === "string" ? api.ilao : FIRST_WITH_A_STORE;
}

async function pack(root: string, { id, folder, files, about }: Entry<Manifest>, out: string): Promise<PackedFile[]> {
  const entry = files.includes("src/index.tsx") ? "src/index.tsx" : "src/index.ts";
  const built = await Bun.build({
    entrypoints: [join(root, folder, entry)],
    format: "esm",
    target: "browser",
    throw: false,
  });
  if (!built.success) throw new Error(`${folder} doesn't build:\n${built.logs.join("\n")}`);
  const packed: [string, Buffer][] = [
    ["manifest.json", readFileSync(join(root, folder, "manifest.json"))],
    ["index.js", Buffer.from(await built.outputs[0].arrayBuffer())],
    ...imagesOf(about).map((image): [string, Buffer] => [image, readFileSync(join(root, folder, image))]),
  ];
  return packed.map(([path, bytes]) => {
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const url = `files/${id}/${sha256}/${path.split("/").pop()}`;
    mkdirSync(dirname(join(out, url)), { recursive: true });
    writeFileSync(join(out, url), bytes);
    return { path, url, sha256, size: bytes.length };
  });
}
