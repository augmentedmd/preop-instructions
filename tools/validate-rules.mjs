#!/usr/bin/env node
// Validates the medication rules library.
//   node tools/validate-rules.mjs [path/to/rules.json]
// Exits 1 on errors. Warnings are printed but do not fail.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateLibrary } from "../assets/js/meds/rules-validate.js";

const path = process.argv[2] || new URL("../rules/preoperative_medication_rules.json", import.meta.url);
const raw = readFileSync(path);
let lib;
try {
  lib = JSON.parse(raw.toString("utf8"));
} catch (e) {
  console.error("Invalid JSON: " + e.message);
  process.exit(1);
}
const { errors, warnings } = validateLibrary(lib);
console.log("Rules library " + (lib.library_version || lib.schema_version) + " (" + lib.status + ")");
console.log("sha256 " + createHash("sha256").update(raw).digest("hex"));
console.log(lib.rules.length + " rules, " + lib.combination_products.length + " combination products");
for (const w of warnings) console.log("warning: " + w);
for (const e of errors) console.error("error: " + e);
console.log(errors.length + " errors, " + warnings.length + " warnings");
process.exit(errors.length ? 1 : 0);
