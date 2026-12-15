import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#059669', // Emerald 600
          600: '#047857',
          700: '#065f46',
          800: '#064e3b',
          900: '#022c22',
          950: '#011c16',
        },
        retro: {
          bg: '#f8fafc', // Modern clean slate-50 background
          card: '#ffffff',
          dark: '#0f172a',
          black: '#1e293b', // Modern slate-800 text
          yellow: '#fef3c7', // Soft warm amber-100
          orange: '#ea580c',
          teal: '#0d9488',
          blue: '#2563eb',
          cream: '#f8fafc',
          border: '#e2e8f0', // Soft 1px slate-200 border
        },
      },
      boxShadow: {
        'retro-sm': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'retro': '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px -1px rgba(0, 0, 0, 0.06)',
        'retro-lg': '0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.06)',
        'retro-xl': '0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.06)',
        'retro-brand': '0 2px 4px 0 rgba(5, 150, 105, 0.15)',
        'retro-yellow': '0 2px 4px 0 rgba(245, 158, 11, 0.15)',
        'retro-white': '0 1px 3px 0 rgba(0, 0, 0, 0.08)',
        'retro-white-lg': '0 4px 6px -1px rgba(0, 0, 0, 0.08)',
        'sticky-col': '4px 0 8px -2px rgba(0, 0, 0, 0.06)',
      },
      screens: {
        xs: '475px',
        print: { raw: 'print' },
      },
    },
  },
  plugins: [],
};
export default config;
