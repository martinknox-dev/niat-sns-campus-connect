import type { Config } from "tailwindcss";

type OpacityColorFn = (params: { opacityValue?: string }) => string;

const withOpacity = (variableName: string): string => {
  const fn: OpacityColorFn = ({ opacityValue }) => {
    if (opacityValue !== undefined) {
      return `color-mix(in srgb, var(${variableName}) calc(${opacityValue} * 100%), transparent)`;
    }
    return `var(${variableName})`;
  };
  return fn as unknown as string;
};

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      borderColor: {
        DEFAULT: "var(--outline-variant)",
      },
      colors: {
        surface: withOpacity("--surface"),
        "surface-container": withOpacity("--surface-container"),
        "surface-container-low": withOpacity("--surface-container-low"),
        "surface-container-lowest": withOpacity("--surface-container-lowest"),
        "surface-container-high": withOpacity("--surface-container-high"),
        "surface-container-highest": withOpacity("--surface-container-highest"),
        "surface-variant": withOpacity("--surface-variant"),
        "surface-bright": withOpacity("--surface-bright"),
        "surface-dim": withOpacity("--surface-dim"),
        "surface-tint": "rgb(37, 99, 235)",
        "inverse-surface": "#1e293b",
        "inverse-on-surface": "#f1f5f9",
        // Primary theme set to rgb(37, 99, 235) / #2563eb
        primary: {
          DEFAULT: "rgb(37, 99, 235)",
          foreground: "#ffffff",
        },
        "on-primary": "#ffffff",
        "primary-container": "#1d4ed8",
        "on-primary-container": "#dbeafe",
        "primary-fixed": "#dbeafe",
        "primary-fixed-dim": "#bfdbfe",
        "inverse-primary": "#93c5fd",
        "on-primary-fixed": "#1e3a8a",
        "on-primary-fixed-variant": "#1d4ed8",
        secondary: {
          DEFAULT: "#3b82f6",
          foreground: "#ffffff",
        },
        "on-secondary": "#ffffff",
        "secondary-container": "#bfdbfe",
        "on-secondary-container": "#1e40af",
        "secondary-fixed": withOpacity("--secondary-fixed"),
        "secondary-fixed-dim": "#bfdbfe",
        "on-secondary-fixed": withOpacity("--on-secondary-fixed"),
        "on-secondary-fixed-variant": "#2563eb",
        tertiary: "#047857",
        "on-tertiary": "#ffffff",
        "tertiary-container": "#d1fae5",
        "on-tertiary-container": "#065f46",
        "tertiary-fixed": "#d1fae5",
        "tertiary-fixed-dim": "#a7f3d0",
        "on-tertiary-fixed": "#064e3b",
        "on-tertiary-fixed-variant": "#047857",
        "on-surface": withOpacity("--on-surface"),
        "on-surface-variant": withOpacity("--on-surface-variant"),
        background: withOpacity("--surface"),
        "on-background": withOpacity("--on-surface"),
        outline: withOpacity("--outline"),
        "outline-variant": withOpacity("--outline-variant"),
        error: {
          DEFAULT: "#ef4444",
          foreground: "#ffffff",
        },
        "on-error": "#ffffff",
        "error-container": "#fee2e2",
        "on-error-container": "#991b1b",
        // Shadcn UI mapped tokens
        border: withOpacity("--outline-variant"),
        input: withOpacity("--outline-variant"),
        ring: "rgb(37, 99, 235)",
        foreground: withOpacity("--on-surface"),
        muted: {
          DEFAULT: withOpacity("--surface-container"),
          foreground: withOpacity("--on-surface-variant"),
        },
        accent: {
          DEFAULT: withOpacity("--surface-container-high"),
          foreground: "rgb(37, 99, 235)",
        },
        popover: {
          DEFAULT: withOpacity("--surface-container-lowest"),
          foreground: withOpacity("--on-surface"),
        },
        card: {
          DEFAULT: withOpacity("--surface-container-lowest"),
          foreground: withOpacity("--on-surface"),
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "JetBrains Mono", "monospace"],
        "body-md": ["var(--font-inter)", "Inter", "sans-serif"],
        "body-sm": ["var(--font-inter)", "Inter", "sans-serif"],
        "body-lg": ["var(--font-inter)", "Inter", "sans-serif"],
        "headline-sm": ["var(--font-inter)", "Inter", "sans-serif"],
        "headline-md": ["var(--font-inter)", "Inter", "sans-serif"],
        "headline-lg": ["var(--font-inter)", "Inter", "sans-serif"],
        "headline-xl": ["var(--font-inter)", "Inter", "sans-serif"],
        "label-md": ["var(--font-inter)", "Inter", "sans-serif"],
        "label-lg": ["var(--font-inter)", "Inter", "sans-serif"],
        "label-code": ["var(--font-jetbrains-mono)", "JetBrains Mono", "monospace"],
        "label-code-sm": ["var(--font-jetbrains-mono)", "JetBrains Mono", "monospace"],
      },
      fontSize: {
        "label-md": ["0.75rem", { lineHeight: "1rem", letterSpacing: "0.01em", fontWeight: "500" }],
        "headline-lg-mobile": ["1.25rem", { lineHeight: "1.75rem", letterSpacing: "-0.01em", fontWeight: "600" }],
        "label-lg": ["0.875rem", { lineHeight: "1.25rem", letterSpacing: "-0.005em", fontWeight: "500" }],
        "body-sm": ["0.75rem", { lineHeight: "1.125rem", fontWeight: "400" }],
        "body-md": ["0.875rem", { lineHeight: "1.375rem", fontWeight: "400" }],
        "headline-md": ["1.25rem", { lineHeight: "1.75rem", letterSpacing: "-0.01em", fontWeight: "600" }],
        "headline-sm": ["1.125rem", { lineHeight: "1.5rem", letterSpacing: "-0.005em", fontWeight: "600" }],
        "body-lg": ["1rem", { lineHeight: "1.625rem", fontWeight: "400" }],
        "label-code-sm": ["0.6875rem", { lineHeight: "0.875rem", letterSpacing: "0.02em", fontWeight: "500" }],
        "label-code": ["0.8125rem", { lineHeight: "1.125rem", letterSpacing: "-0.01em", fontWeight: "500" }],
        "headline-xl": ["2rem", { lineHeight: "2.5rem", letterSpacing: "-0.02em", fontWeight: "600" }],
        "headline-lg": ["1.5rem", { lineHeight: "2rem", letterSpacing: "-0.015em", fontWeight: "600" }],
        "headline-xl-mobile": ["1.625rem", { lineHeight: "2rem", letterSpacing: "-0.015em", fontWeight: "600" }],
      },
      spacing: {
        "space-xs": "0.25rem",
        "space-sm": "0.5rem",
        "space-md": "0.75rem",
        "space-lg": "1.25rem",
        "space-xl": "1.75rem",
        "space-2xl": "2.5rem",
        gutter: "1rem",
        "gutter-md": "1.25rem",
        "gutter-lg": "1.5rem",
        margin: "1rem",
        "margin-md": "1.5rem",
        "margin-lg": "2.5rem",
      },
      // Generously curvy border radii for buttons and containers
      borderRadius: {
        DEFAULT: "0.5rem",
        sm: "0.375rem",
        md: "0.5rem",
        lg: "0.75rem",
        xl: "1rem",
        "2xl": "1.25rem",
        "3xl": "1.5rem",
        full: "9999px",
      },
      keyframes: {
        shrinkProgress: {
          "0%": { transform: "scaleX(1)", opacity: "1" },
          "85%": { opacity: "0.95" },
          "100%": { transform: "scaleX(0)", opacity: "0.3" },
        },
      },
      animation: {
        "shrink-progress": "shrinkProgress var(--toast-duration, 5000ms) linear forwards",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
