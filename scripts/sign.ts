import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isSigned, signed } from "./minisign.ts";

const out = join(import.meta.dir, "../dist");
const { CATALOGUE_KEY: secret, CATALOGUE_PUBLIC_KEY: publicKey } = process.env;
if (!secret || !publicKey) throw new Error("CATALOGUE_KEY and CATALOGUE_PUBLIC_KEY have to be set.");

const catalogue = readFileSync(join(out, "unsigned.json"), "utf8");
const { published } = JSON.parse(catalogue);
const signature = signed(catalogue, secret, `published ${published}`);
if (!isSigned(catalogue, signature, publicKey)) throw new Error("The two keys don't belong together.");
writeFileSync(join(out, "catalogue.json"), JSON.stringify({ signature, catalogue }));
rmSync(join(out, "unsigned.json"));
console.log(`Signed the Catalogue of ${published}.`);
