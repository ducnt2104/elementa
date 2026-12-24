/** @type {import('tailwindcss').Config} */
export default {
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0F19',
        surface: {
          DEFAULT: '#111827',
          elevated: '#162033',
          deep: '#070A12',
        },
        navy: {
          DEFAULT: '#141D2E',
          light: '#22324A',
          dark: '#0C1220',
        },
        ivory: {
          DEFAULT: '#EDF2F7',
          muted: '#94A3B8',
          bright: '#F8FAFC',
        },
        copper: {
          DEFAULT: '#D9864E',
          dark: '#A35A2A',
          light: '#F0A875',
        },
        cyan: {
          ion: '#38D9D9',
          dim: '#229696',
        },
        lime: {
          mineral: '#A3E635',
          dark: '#65A30D',
        },
        coral: {
          reaction: '#F45E52',
          dark: '#C43B30',
        },
      },
      fontFamily: {
        serif: ['"Be Vietnam Pro"', '"Plus Jakarta Sans"', '"Cinzel"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', 'monospace'],
        sans: ['"Be Vietnam Pro"', '"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      gridTemplateColumns: {
        '15': 'repeat(15, minmax(0, 1fr))',
        '18': 'repeat(18, minmax(0, 1fr))',
        '19': 'repeat(19, minmax(0, 1fr))',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow-pulse': 'glow 2s ease-in-out infinite alternate',
        'slide-up': 'slideUp 0.22s cubic-bezier(0.23, 1, 0.32, 1) forwards',
        'slide-down': 'slideDown 0.2s cubic-bezier(0.23, 1, 0.32, 1) forwards',
      },
      keyframes: {
        glow: {
          '0%': { boxShadow: '0 0 6px rgba(56, 217, 217, 0.28)' },
          '100%': { boxShadow: '0 0 22px rgba(56, 217, 217, 0.65)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
