import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "evals/**",
  ]),
  {
    // Server-only secrets and the Sarvam host may be referenced only inside
    // route handlers and the planner service. Everything else is client-safe.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/app/api/**", "src/agent/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/SARVAM_API_KEY|api-subscription-key|api\\.sarvam\\.ai/]",
          message: "Sarvam credentials and host belong in src/app/api/** or src/agent/** only.",
        },
        {
          selector: "MemberExpression[object.object.name='process'][object.property.name='env'][property.name='SARVAM_API_KEY']",
          message: "process.env.SARVAM_API_KEY is server-only; read it in src/app/api/** or src/agent/**.",
        },
      ],
    },
  },
]);

export default eslintConfig;
