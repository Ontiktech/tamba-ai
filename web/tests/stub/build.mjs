/** Builds the app with mocking off, into its own folder, so the normal build is left alone. */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const env = { ...process.env, NEXT_DIST_DIR: ".next-stub", NEXT_PUBLIC_API_URL: "http://localhost:4010", NEXT_PUBLIC_API_MOCKING: "off" };
// Next adds the extra folder to tsconfig.json. Put the file back as it was.
const config = readFileSync("tsconfig.json", "utf8");
const { status } = spawnSync("npx next build", { env, stdio: "inherit", shell: true });
writeFileSync("tsconfig.json", config);
process.exit(status ?? 1);
