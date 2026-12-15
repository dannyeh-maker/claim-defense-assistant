import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Noto Sans TC"',
          '"PingFang TC"',
          '"Microsoft JhengHei"',
          "system-ui",
          "sans-serif",
        ],
      },
      colors: {
        brand: {
          50: "#f0f5fa",
          100: "#dce7f3",
          200: "#b8cfe7",
          300: "#89afd6",
          400: "#5489c0",
          500: "#2f6aa6",
          600: "#225388",
          700: "#1c436f",
          800: "#19385c",
          900: "#172f4d",
          950: "#0f1f33",
        },
      },
    },
  },
  plugins: [],
};

export default config;
