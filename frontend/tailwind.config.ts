import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./features/**/*.{ts,tsx}", "./shared/**/*.{ts,tsx}"],
  theme: { extend: { colors: { brand: { DEFAULT: "#15803d", dark: "#166534" } } } },
  plugins: [],
};
export default config;
