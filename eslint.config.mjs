import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({ baseDirectory: __dirname });

const config = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [".next/**", "node_modules/**", "data/**", "next-env.d.ts", ".probe/**"],
  },
  {
    // API responses are parsed defensively at the boundary. The shape is
    // validated with Zod where it matters; `any` is confined to these readers.
    files: ["scripts/**/*.ts", "src/lib/live/**/*.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
];

export default config;
