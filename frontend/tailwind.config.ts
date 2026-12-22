import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./features/**/*.{ts,tsx}", "./shared/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      colors: {
        brand: { DEFAULT: "#15803d", dark: "#166534" },
        mushroom: { DEFAULT: "#8B261D", dark: "#5C1812", soft: "#F4E8E1" },
        cream: { DEFAULT: "#FAF6F0", deep: "#F2E9DF" },
      },
    },
  },
  plugins: [],
};
export default config;
