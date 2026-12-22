import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const specPath = path.join(root, "docs", "openapi.yaml");
const jsonPath = path.join(root, "docs", "openapi.json");

const document = YAML.parse(fs.readFileSync(specPath, "utf8"));

// The API imports this JSON module at runtime so it can run on Cloudflare
// Workers, where there is no filesystem to read docs/openapi.yaml from.
fs.writeFileSync(jsonPath, `${JSON.stringify(document, null, 2)}\n`);

console.log(`Generated ${path.relative(root, jsonPath)} from docs/openapi.yaml`);
