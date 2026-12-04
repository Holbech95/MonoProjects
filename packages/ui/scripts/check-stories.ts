/**
 * Fails the package build when an exported component has no story next to it.
 *
 * Storybook is this package's front door: a primitive nobody can see in both
 * modes is a primitive nobody reviewed. Walking `src/index.ts` rather than the
 * directory keeps the rule tied to the public surface — a renamed export is
 * caught even if an orphaned story file lingers.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = join(packageRoot, "src/index.ts");

const exportPattern = /^export \{ default as (\w+) \} from "\.\/components\/([\w.-]+)\.vue";?$/gm;

const source = readFileSync(indexPath, "utf8");
const exports = [...source.matchAll(exportPattern)].map((match) => ({
  name: match[1] as string,
  file: match[2] as string,
}));

if (exports.length === 0) {
  console.error(`check-stories: no component exports found in ${indexPath}`);
  process.exit(1);
}

const missing = exports.filter(({ file }) => {
  const storyPath = join(packageRoot, "src/components", `${file}.stories.ts`);
  return !existsSync(storyPath);
});

if (missing.length > 0) {
  console.error("check-stories: every export needs a sibling `.stories.ts`:");
  for (const { name, file } of missing) {
    console.error(`  - ${name} (expected src/components/${file}.stories.ts)`);
  }
  process.exit(1);
}

console.log(`check-stories: ${exports.length} exports, all documented.`);
