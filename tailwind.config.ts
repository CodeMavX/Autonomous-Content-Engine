import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        accent: {
          400: '#1a8ce8',
          500: '#0078d4',
          600: '#006cbe',
          700: '#005ba3',
          900: '#003d6e',
        },
      },
    },
  },
}
export default config
