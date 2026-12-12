// Loads browser files of the TV app in a bare context, as the TV would, without a page
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function load(file, extra = {}) {
  const window = { ...extra };
  const ctx = vm.createContext({ window, ...extra });
  vm.runInContext(readFileSync(join(ROOT, file), "utf8"), ctx, { filename: file });
  return { window, ctx };
}
