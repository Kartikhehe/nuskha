import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
const config = [
  ...next,
  ...typescript,
  {
    ignores: [
      ".next/**",
      "out/**",
      ".amplify/**",
      "next-env.d.ts",
      "node_modules/**",
      "test-results/**",
      "playwright-report/**",
      "video/**",
    ],
  },
];
export default config;
