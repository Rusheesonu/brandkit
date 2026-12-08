/** Write the published JSON Schema: npm run schema */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { brandKitJsonSchema, SCHEMA_VERSION } from "../src/schema.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../schema");
await mkdir(dir, { recursive: true });
const file = path.join(dir, `brandkit-${SCHEMA_VERSION}.json`);
await writeFile(file, JSON.stringify(brandKitJsonSchema(), null, 2) + "\n");
console.log(`Wrote ${path.relative(process.cwd(), file)}`);
