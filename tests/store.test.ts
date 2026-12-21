import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { makeCatalogue } from "../scripts/catalogue.ts";
import { packagesIn, readStore } from "../scripts/entries.ts";
import { isSigned, newKeys, signed } from "../scripts/minisign.ts";

const made: string[] = [];
afterEach(() => made.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

const THEME = {
  name: "Dusk",
  description: "A Theme for the evening.",
  author: "someone",
  license: "MIT",
  appearance: "dark",
  colors: { text: "#ffffff", background: "#101010" },
};
const MANIFEST = {
  id: "greeter",
  name: "Greeter",
  apiVersion: 1,
  description: "Says hello to whoever you name.",
  author: "someone",
  license: "MIT",
  icon: { type: "emoji", emoji: "👋" },
  commands: [{ id: "greet", title: "Greet", mode: "view" }],
  permissions: ["network"],
};
const LOCK = `{ "lockfileVersion": 1, "packages": { "@ilao/api": ["@ilao/api@0.2.0", "", {}, "sha512-abc"], } }`;
const PLUGIN = {
  "plugins/greeter/manifest.json": MANIFEST,
  "plugins/greeter/package.json": { dependencies: { "@ilao/api": "0.2.0" } },
  "plugins/greeter/bun.lock": LOCK,
  "plugins/greeter/src/index.ts": "export default { hello: 1 };",
};

function store(files: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), "ilao-store-"));
  made.push(root);
  for (const [path, content] of Object.entries({ "removed.json": { plugins: {}, themes: {} }, ...files })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof content === "string" ? content : JSON.stringify(content));
  }
  return root;
}
const problems = (files: Record<string, unknown>) => readStore(store(files)).problems.join("\n");

test("a complete Plugin and Theme are fine", () => {
  expect(problems({ ...PLUGIN, "themes/dusk/theme.json": THEME })).toBe("");
});

test("what's in this repo is fine", () => {
  expect(readStore(join(import.meta.dir, "..")).problems).toEqual([]);
});

test("a Theme has to say who made it, what it is and its license", () => {
  const { name, appearance } = THEME;
  const said = problems({ "themes/dusk/theme.json": { name, appearance } });
  for (const field of ["description", "author", "license"]) expect(said).toContain(`"${field}"`);
});

test("a Theme that's hard to read is refused", () => {
  const colors = { text: "#444444", background: "#333333" };
  expect(problems({ "themes/dusk/theme.json": { ...THEME, colors } })).toContain("hard to read");
});

test("a misspelled field is named", () => {
  expect(problems({ "themes/dusk/theme.json": { ...THEME, colours: {} } })).toContain('"colours"');
});

test("built-in ids, removed ids and names in use can't be taken", () => {
  expect(problems({ "themes/nord/theme.json": THEME })).toContain('ilao comes with "nord"');
  const removed = { plugins: {}, themes: { dusk: { reason: "It broke the rules." } } };
  expect(problems({ "themes/dusk/theme.json": THEME, "removed.json": removed })).toContain("also in removed.json");
  const twice = { "themes/dusk/theme.json": THEME, "themes/dusk-two/theme.json": { ...THEME, name: "DUSK" } };
  expect(problems(twice)).toContain('called "DUSK" too');
});

test("odd folder names are refused", () => {
  for (const name of ["Dusk", "a--b", "con", "with space"]) {
    expect(problems({ [`themes/${name}/theme.json`]: THEME })).toContain("has to be a folder named");
  }
});

test("a Plugin's folder and id have to match, and it needs an icon", () => {
  const { icon: _, ...plain } = MANIFEST;
  const said = problems({ ...PLUGIN, "plugins/greeter/manifest.json": { ...plain, id: "other" } });
  expect(said).toContain('its folder is "greeter"');
  expect(said).toContain('"icon"');
});

test("a Plugin can only bring source, icons and the usual files", () => {
  expect(problems({ ...PLUGIN, "plugins/greeter/bunfig.toml": "" })).toContain("bunfig.toml");
  expect(problems({ ...PLUGIN, "plugins/greeter/src/tool.exe": "" })).toContain("tool.exe");
});

test("a Plugin's packages come from npm with exact versions", () => {
  const loose = { dependencies: { "@ilao/api": "^0.2.0" }, trustedDependencies: ["x"] };
  const said = problems({ ...PLUGIN, "plugins/greeter/package.json": loose });
  expect(said).toContain("exact version of @ilao/api");
  expect(said).toContain("trustedDependencies");
  const git = `{ "packages": { "x": ["x@github:someone/x#abc", {}, "someone-x-abc"], } }`;
  expect(problems({ ...PLUGIN, "plugins/greeter/bun.lock": git })).toContain("not from npm");
});

test("a real lockfile reads as packages from npm", () => {
  const found = packagesIn(readFileSync(join(import.meta.dir, "../bun.lock"), "utf8"));
  expect(found.get("ajv")?.id).toStartWith("ajv@");
  expect([...found.values()].filter((p) => p.from !== null)).toEqual([]);
});

test("the Catalogue lists every file with its hash, and what was removed", async () => {
  const root = store({
    ...PLUGIN,
    "plugins/greeter/node_modules/@ilao/api/package.json": { ilao: "0.5.0" },
    "themes/dusk/theme.json": THEME,
    "removed.json": { plugins: { bad: { reason: "It sent passwords away.", blocked: true } }, themes: {} },
  });
  const now = new Date("2026-12-21T12:00:00Z");
  const found = readStore(root);
  expect(found.problems).toEqual([]);
  const catalogue = await makeCatalogue(root, found, join(root, "dist"), () => now.toISOString(), now);

  const [plugin] = catalogue.plugins;
  expect(plugin).toMatchObject({ id: "greeter", needs: "0.5.0", commands: ["Greet"], permissions: ["network"] });
  expect(plugin.files.map((f) => f.path)).toEqual(["manifest.json", "index.js"]);
  for (const { url, sha256, size } of plugin.files) {
    const bytes = readFileSync(join(root, "dist", url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(sha256);
    expect(bytes.length).toBe(size);
  }
  expect(catalogue.themes[0]).toMatchObject({ id: "dusk", author: "someone", theme: THEME });
  expect(catalogue.removed).toEqual([{ kind: "plugin", id: "bad", reason: "It sent passwords away.", blocked: true }]);
});

test("a signature only fits its own text and key", () => {
  const keys = newKeys(Buffer.from("12345678"));
  const signature = signed("the catalogue", keys.secret, "published now");
  expect(isSigned("the catalogue", signature, keys.public)).toBe(true);
  expect(isSigned("the catalog", signature, keys.public)).toBe(false);
  expect(isSigned("the catalogue", signature.replace("published now", "published later"), keys.public)).toBe(false);
  expect(isSigned("the catalogue", signature, newKeys(Buffer.from("12345678")).public)).toBe(false);
});
