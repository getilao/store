import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { newKeys } from "./minisign.ts";

const path = process.argv[2];
if (!path)
  throw new Error("Say where to save the secret key, such as `bun scripts/new-key.ts C:/keys/ilao-store.key`.");
if (existsSync(path)) throw new Error(`${path} already exists, and a lost key can't be made again.`);
const keys = newKeys(randomBytes(8));
writeFileSync(path, `${keys.secret}\n`, { mode: 0o600 });
console.log(`The secret key is in ${path}. The public key is:\n${keys.public}`);
