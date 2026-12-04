import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { ink: "#17233b", muted: "#64748b", brand: { DEFAULT: "#176b62", light: "#e7f4f1" } }, boxShadow: { soft: "0 8px 30px rgba(15, 35, 55, .06)" } } },
  plugins: []
};
export default config;
