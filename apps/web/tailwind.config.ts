import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#080808',
        'surface-soft': '#111111',
        'surface-card': '#181818',
        'surface-elevated': '#222222',
        hairline: '#2a2a2a',
        'hairline-strong': '#3a3a3a',
        primary: '#1DB954',
        'primary-active': '#18a64a',
        'primary-soft': 'rgba(29, 185, 84, 0.12)',
        'bridge-cyan': '#38bdf8',
        'youtube-red': '#ff0033',
        'spotify-green': '#1DB954',
        body: '#d4d4d4',
        'body-soft': '#b3b3b3',
        muted: '#888888',
        'muted-soft': '#5f5f5f',
        success: '#22c55e',
        warning: '#facc15',
        error: '#ef4444',
        info: '#38bdf8',
      },
      boxShadow: {
        glow: '0 20px 80px rgba(29, 185, 84, 0.14)',
        panel: '0 18px 60px rgba(0, 0, 0, 0.45)',
      },
    },
  },
  plugins: [],
};

export default config;
