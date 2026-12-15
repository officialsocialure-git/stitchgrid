import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    screens: {
      xs: "375px",
      sm: "480px",
      md: "768px",
      lg: "1024px",
      xl: "1440px",
      "2xl": "1920px",
    },
    extend: {
      colors: {
        primary: {
          DEFAULT: "#D68B0E",
          container: "#B87409",
          fixed: "#F8E0C8",
          "fixed-dim": "#E9DCCB"
        },
        secondary: {
          DEFAULT: "#5C5852",
          container: "#F8E0C8",
          fixed: "#F8E0C8"
        },
        surface: {
          DEFAULT: "#FDFCF8",
          dim: "#F8E0C8",
          bright: "#FDFCF8",
          container: "#FBF5EC",
          "container-low": "#FDFCF8",
          "container-high": "#F8E0C8",
          "container-highest": "#E9DCCB",
          "container-lowest": "#FFFFFF"
        },
        on: {
          surface: "#17181C",
          "surface-variant": "#5C5852",
          primary: "#FFFFFF",
          "primary-container": "#17181C"
        },
        outline: {
          DEFAULT: "#8A7D6B",
          variant: "#E9DCCB"
        },
        success: {
          DEFAULT: "#008F55",
        }
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        body: ["var(--font-inter)", "Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        heading: ["var(--font-inter)", "Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      fontSize: {
        xs: ["12px", { lineHeight: "1.5" }],
        sm: ["14px", { lineHeight: "1.4" }],
        base: ["16px", { lineHeight: "1.5" }],
        lg: ["18px", { lineHeight: "1.2" }],
        xl: ["20px", { lineHeight: "1.2" }],
        "2xl": ["clamp(22px, 1.2vw + 17px, 24px)", { lineHeight: "1.2" }],
        "3xl": ["clamp(28px, 1.8vw + 20px, 32px)", { lineHeight: "1.2" }],
        "4xl": ["clamp(32px, 2.5vw + 22px, 36px)", { lineHeight: "1.2" }],
      },
      fontWeight: {
        regular: "400",
        normal: "400",
        medium: "500",
        semibold: "600",
        bold: "700",
      },
      lineHeight: {
        heading: "1.2",
        body: "1.5",
        compact: "1.4",
        caption: "1.5",
      },
    },
  },
  plugins: [],
};
export default config;

