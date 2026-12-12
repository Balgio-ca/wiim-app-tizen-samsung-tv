// Every run tests the current code: build/app is built again first
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { ROOT } from "./app.js";

export default function globalSetup() {
  execFileSync(process.execPath, [join(ROOT, "tools", "build.mjs"), "--no-dist"], { stdio: "inherit" });
}
