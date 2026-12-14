import { defineConfig } from "oxlint"
import antiSlop from "ultracite/oxlint/anti-slop"
import core from "ultracite/oxlint/core"
import shadcn from "ultracite/oxlint/shadcn"
import solid from "ultracite/oxlint/solid"
import vitest from "ultracite/oxlint/vitest"

export default defineConfig({
  extends: [core, solid, vitest, shadcn, antiSlop],
  options: {
    typeAware: true,
    typeCheck: true,
  },
  rules: {
    "eslint/func-style": [
      "error",
      "declaration",
      {
        allowArrowFunctions: true,
      },
    ],
    "eslint/no-console": "error",
    "eslint/no-plusplus": ["error", { allowForLoopAfterthoughts: true }],
    "eslint/no-use-before-define": ["error", { functions: false }],
    "import/consistent-type-specifier-style": "off",
    "typescript/no-misused-promises": [
      "error",
      { checksVoidReturn: { attributes: false } },
    ],
    "typescript/prefer-nullish-coalescing": [
      "error",
      { ignorePrimitives: { string: true }, ignoreBooleanCoercion: true },
    ],
    "typescript/strict-boolean-expressions": "off",
    "typescript/strict-void-return": "off",
  },
  overrides: [
    {
      files: [
        "**/*.{test,spec}.{ts,tsx,js,jsx}",
        "**/__tests__/**/*.{ts,tsx,js,jsx}",
        "src/test/**/*.{ts,tsx}",
        "server/test/**/*.ts",
      ],
      plugins: ["vitest"],
      rules: {
        "anti-slop/no-module-mocking": "off",
        "anti-slop/no-unknown-parameters": "off",
        "anti-slop/no-unknown-returns": "off",
        "eslint/class-methods-use-this": "off",
        "eslint/no-empty-function": "off",
        "eslint/require-await": "off",
        "promise/prefer-await-to-callbacks": "off",
        "import/first": "off",
        "typescript/await-thenable": "off",
        "typescript/consistent-type-imports": "off",
        "typescript/no-non-null-assertion": "off",
        "typescript/no-unsafe-argument": "off",
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-member-access": "off",
        "typescript/no-unsafe-type-assertion": "off",
        "unicorn/no-useless-undefined": "off",
        "vitest/max-expects": "off",
        "vitest/prefer-called-with": "off",
        "vitest/prefer-describe-function-title": "off",
        "vitest/prefer-import-in-mock": "off",
        "vitest/require-mock-type-parameters": "off",
      },
    },
    {
      // The anti-slop spacing rule crashes on `declare module` blocks.
      files: ["**/*.d.ts"],
      rules: {
        "anti-slop/require-readable-spacing": "off",
      },
    },
    {
      files: ["scripts/**/*.ts"],
      rules: {
        "eslint/no-console": "off",
      },
    },
  ],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    "drizzle/**",
    "src/lib/cn-tables.ts",
  ],
})
