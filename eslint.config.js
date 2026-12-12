import js from "@eslint/js";
import globals from "globals";

// The TV app is written in ES5 so it runs on every Tizen TV this app supports (Tizen 6 and later, and older
// web engines too): parsing it as ES5 turns any newer syntax into an error.
const tvGlobals = {
  ...globals.browser,
  Uint8Array: "readonly",
  Float32Array: "readonly",
  Float64Array: "readonly",
  tizen: "readonly",
  webapis: "readonly",
  io: "readonly",
  qrcode: "readonly"
};

export default [
  { ignores: ["build/", "dist/", "node_modules/", "app/qrcode.js", "app/socket.io.min.js", "updates/.wrangler/", "updates/node_modules/"] },
  js.configs.recommended,
  { rules: { "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }] } },
  {
    // app/src/*.js are parts of one closure: tools/lint.mjs lints them joined, as build/app/app.js
    files: ["app/app.js", "app/i18n.js"],
    languageOptions: { ecmaVersion: 5, sourceType: "script", globals: tvGlobals },
    rules: {
      eqeqeq: ["error", "smart"],
      "no-implicit-globals": "error",
      "no-shadow-restricted-names": "error"
    }
  },
  {
    files: ["tools/**/*.mjs", "tests/**/*.js", "tests/**/*.mjs", "eslint.config.js", "playwright.config.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node } }
  },
  {
    files: ["tests/e2e/**/*.js"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  },
  {
    files: ["updates/src/**/*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.serviceworker } }
  }
];
