import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";

const hashed = (bytes: Buffer) => createHash("blake2b512").update(bytes).digest();
const PRIVATE = Buffer.from("302e020100300506032b657004220420", "hex");
const PUBLIC = Buffer.from("302a300506032b6570032100", "hex");

export function newKeys(id: Buffer): { secret: string; public: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const seed = privateKey.export({ format: "der", type: "pkcs8" }).subarray(PRIVATE.length);
  const point = publicKey.export({ format: "der", type: "spki" }).subarray(PUBLIC.length);
  return {
    secret: Buffer.concat([id, seed]).toString("base64"),
    public: Buffer.concat([Buffer.from("Ed"), id, point]).toString("base64"),
  };
}

export function signed(text: string, secret: string, comment: string): string {
  const key = Buffer.from(secret.trim(), "base64");
  if (key.length !== 40) throw new Error("The key has to be the one line that scripts/new-key.ts made.");
  const [id, seed] = [key.subarray(0, 8), key.subarray(8)];
  const privateKey = createPrivateKey({ key: Buffer.concat([PRIVATE, seed]), format: "der", type: "pkcs8" });
  const signature = sign(null, hashed(Buffer.from(text)), privateKey);
  const whole = sign(null, Buffer.concat([signature, Buffer.from(comment)]), privateKey);
  return [
    "untrusted comment: ilao Store",
    Buffer.concat([Buffer.from("ED"), id, signature]).toString("base64"),
    `trusted comment: ${comment}`,
    whole.toString("base64"),
    "",
  ].join("\n");
}

export function isSigned(text: string, signature: string, publicKey: string): boolean {
  const key = Buffer.from(publicKey, "base64");
  const [, first, comment, second] = signature.split("\n");
  const parts = Buffer.from(first, "base64");
  if (!parts.subarray(2, 10).equals(key.subarray(2, 10))) return false;
  const point = createPublicKey({ key: Buffer.concat([PUBLIC, key.subarray(10)]), format: "der", type: "spki" });
  const trusted = Buffer.from(comment.replace("trusted comment: ", ""));
  return (
    verify(null, hashed(Buffer.from(text)), point, parts.subarray(10)) &&
    verify(null, Buffer.concat([parts.subarray(10), trusted]), point, Buffer.from(second, "base64"))
  );
}
