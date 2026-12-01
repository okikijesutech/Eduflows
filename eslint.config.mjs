import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const DB_BOUNDARY_PATTERNS = [
  {
    group: ["postgres", "postgres/*", "drizzle-orm", "drizzle-orm/*"],
    message: "Raw database client and ORM imports are only allowed inside src/server/db/.",
  },
  {
    group: ["@/server/db/client", "**/server/db/client*"],
    message: "Import database access helpers from @/server/db instead of raw client.",
  },
];

const AI_BOUNDARY_PATHS = ["ai"];

const AI_BOUNDARY_PATTERNS = [
  {
    group: ["@ai-sdk/*", "openai", "@anthropic-ai/*", "@google/generative-ai", "@google/genai"],
    message: "Model/LLM SDK imports are only allowed inside src/server/ai/gateway.ts.",
  },
];

const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "out/**", "next-env.d.ts"],
  },
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mjs"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: AI_BOUNDARY_PATHS.map((name) => ({
            name,
            message: "Model/LLM SDK imports are only allowed inside src/server/ai/gateway.ts.",
          })),
          patterns: [...DB_BOUNDARY_PATTERNS, ...AI_BOUNDARY_PATTERNS],
        },
      ],
    },
  },
  {
    files: ["src/server/db/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: AI_BOUNDARY_PATTERNS,
        },
      ],
    },
  },
  {
    files: ["src/server/ai/gateway.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: DB_BOUNDARY_PATTERNS,
        },
      ],
    },
  },
];

export default eslintConfig;
