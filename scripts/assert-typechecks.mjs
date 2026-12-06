/**
 * Fails the gate when a package that has a `tsconfig.json` declares no `typecheck`
 * script.
 *
 * `vp run -r typecheck` runs the script wherever it exists and skips the packages
 * that lack it, so a package whose script is renamed or deleted leaves the gate
 * green with its `.ts` and `.vue` files untyped — the hole `--filter` was replaced
 * to close, one level down. A package with a tsconfig is a package the gate
 * promises to typecheck, so the promise is asserted from the manifests rather than
 * from a hand-kept list that can drift.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(import.meta.url), "../..");

const members = ["apps", "packages"].flatMap((group) =>
  readdirSync(join(root, group), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: `${group}/${entry.name}`, dir: join(root, group, entry.name) })),
);

const typed = [];
const missing = [];
for (const member of members) {
  if (!existsSync(join(member.dir, "tsconfig.json"))) continue;
  if (!existsSync(join(member.dir, "package.json"))) continue;
  const manifest = readFileSync(join(member.dir, "package.json"), "utf8");
  const { scripts } = JSON.parse(manifest);
  if (scripts?.typecheck) typed.push(member.name);
  else missing.push(member.name);
}

if (missing.length > 0) {
  console.error("assert-typechecks: a package with a tsconfig.json has no `typecheck` script:");
  for (const name of missing) console.error(`  - ${name}`);
  console.error("assert-typechecks: `vp run -r typecheck` skips it, and the gate stays green.");
  process.exit(1);
}

console.log(
  `assert-typechecks: ${typed.length} package${typed.length === 1 ? "" : "s"} with a tsconfig, each with a \`typecheck\` script.`,
);
