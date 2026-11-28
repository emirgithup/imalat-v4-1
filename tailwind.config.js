import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';

/** Stiller derleme sırasında üretilir (eskiden tarayıcıda CDN ile üretiliyordu). */
export default {
  content: ['./index.html', './App.tsx', './components/**/*.tsx', './lib/**/*.ts'],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "primary": "#2b8cee",
        "background-light": "#f6f7f8",
        "background-dark": "#101922",
        "card-light": "#ffffff",
        "card-dark": "#1a2634",
        "text-primary-light": "#0d141b",
        "text-primary-dark": "#ffffff",
        "text-secondary-light": "#4c739a",
        "text-secondary-dark": "#94a3b8",
      },
      fontFamily: {
        "display": ["Manrope", "sans-serif"]
      },
      borderRadius: {"DEFAULT": "0.25rem", "lg": "0.5rem", "xl": "0.75rem", "full": "9999px"},
    },
  },
  plugins: [forms, containerQueries],
};
