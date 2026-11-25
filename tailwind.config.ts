import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: 'rgb(var(--cream) / <alpha-value>)',
        card: 'rgb(var(--card) / <alpha-value>)',
        forest: 'rgb(var(--forest) / <alpha-value>)',
        sunshine: 'rgb(var(--sunshine) / <alpha-value>)',
        carrot: 'rgb(var(--carrot) / <alpha-value>)',
        tomato: 'rgb(var(--tomato) / <alpha-value>)',
        kiwi: 'rgb(var(--kiwi) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        hairline: 'rgb(var(--hairline) / <alpha-value>)',
      },
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        sm: '2px',
        DEFAULT: '4px',
        md: '6px',
      },
      boxShadow: {
        none: 'none',
      },
    },
  },
  plugins: [],
};

export default config;
