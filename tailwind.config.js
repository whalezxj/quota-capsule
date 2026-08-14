/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        app: {
          bg: 'var(--bg-app)',
          card: 'var(--bg-card)',
          'card-alt': 'var(--bg-card-alt)',
          input: 'var(--bg-input)',
          header: 'var(--bg-header)',
          border: 'var(--border)',
          'border-hover': 'var(--border-hover)',
          text: 'var(--text)',
          'text-secondary': 'var(--text-secondary)',
          'text-muted': 'var(--text-muted)',
          shadow: 'var(--shadow)',
          capsule: 'var(--capsule-bg)',
          'capsule-bar': 'var(--capsule-bar-bg)',
          progress: 'var(--progress-bg)',
          tab: {
            active: {
              bg: 'var(--tab-active-bg)',
              text: 'var(--tab-active-text)',
            },
            inactive: {
              bg: 'var(--tab-inactive-bg)',
              text: 'var(--tab-inactive-text)',
            },
          },
        },
        codex: {
          light: '#10a37f',
          DEFAULT: '#0a8565',
          dark: '#04644b',
        },
        gemini: {
          light: '#38bdf8',
          DEFAULT: '#0284c7',
          dark: '#0369a1',
        },
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
}