import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Screens must work the same with a real server, so none may reach into the demo data.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/mocks/**", "src/features/shell/mock-gate.tsx"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ group: ["@/mocks", "@/mocks/*", "**/mocks/*"], message: "Use a hook from @/lib/api/hooks. Only mock-gate.tsx may load the demo data." }] }] },
  },
  // Copied in from ReUI and shadcn. Kept close to the originals so updates stay easy.
  globalIgnores([".next/**", ".next-stub/**", "out/**", "build/**", "next-env.d.ts", "public/mockServiceWorker.js", "src/components/reui/**", "src/components/ui/**"]),
]);
