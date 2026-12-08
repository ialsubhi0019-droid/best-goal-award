/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'sans-serif'],
      },
      colors: {
        arena: {
          black: '#09090B',
          card: '#121215',
          border: '#27272A',
          red: '#DC2626',
          redHover: '#B91C1C',
        }
      }
    },
  },
  plugins: [],
};
