import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { react } from "@digitalcanopy/eslint-config/react";

// cozy-specific customizations (max-lines budgets, per-file relaxations)
// layer on top of the shared ecosystem standard; staged burndown rules
// sit at the end so they win over every upstream default.
const stagedBurndown = {
  rules: {
    // Measured baseline 2026-12-27 during the shared-config migration.
    // Each rule promotes to error at zero. Ratchet: --max-warnings in
    // the lint script. Tracked in the ecosystem lint burndown epic.
    //   no-explicit-any 84 | react-compiler diagnostics staged warn
    //   by the shared config itself.
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": [
      "warn",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],
    "no-empty": "warn",
    "react/no-unescaped-entities": "warn",
    // Timing-sensitive hook review and control-flow-subtle assignment
    // chains — same staged treatment as the ecosystem flagship repos.
    "react-hooks/exhaustive-deps": "warn",
    "no-useless-assignment": "warn",
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...react,
  stagedBurndown,
  {
    rules: {
      "max-lines": [
        "warn",
        {
          max: 400,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      "max-lines-per-function": [
        "warn",
        {
          max: 150,
          skipBlankLines: true,
          skipComments: true,
          IIFEs: true,
        },
      ],
    },
  },
  {
    files: ["app/**/page.tsx"],
    rules: {
      "max-lines": [
        "error",
        {
          max: 300,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
    },
  },
  {
    files: [
      "app/actions/groupActions.ts",
      "app/actions/notificationActions.ts",
      "app/camera/page.tsx",
      "app/settings/page.tsx",
      "components/ProfileShell.tsx",
    ],
    rules: {
      "max-lines": "off",
      "max-lines-per-function": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "scripts/lint-filesize.mjs",
    "scripts/generate-icons.js",
  ]),
]);

export default eslintConfig;
