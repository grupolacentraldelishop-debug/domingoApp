import type { Config } from "tailwindcss";

// Paleta tomada del Manual de Marca Dominga y de los PNG oficiales.
// rose/cream/ink mantienen sus nombres para no reescribir cada componente:
// rose va del rosa de marca (300) al bordó (700); cream es el beige; peri es el periwinkle.
// Los tonos usados como texto (ink-*, rose-500..800) cumplen WCAG AA (>= 4.5:1)
// sobre blanco, cream-50 y cream-100.
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          rosa: "#FD9BB8",
          bordo: "#7F2D38",
          ciruela: "#532654",
          azul: "#6677DA",
          lila: "#C3AAD2",
          oliva: "#A8A601",
          "oliva-claro": "#C0C06E",
          beige: "#DDC8C0",
          cafe: "#9B7E72",
          naranja: "#FD4E0E",
          "naranja-claro": "#FC8054",
          neon: "#D7DA00",
        },
        cream: {
          50: "#FCF8F5",
          100: "#F6EDE8",
          200: "#EBD6CE",
          // Beige oficial del manual
          300: "#DDC8C0",
        },
        // Periwinkle (azul del manual, #6677DA = 500). Como texto usar 700 u 800;
        // 600 solo para íconos, bordes y fondos con texto blanco.
        peri: {
          50: "#F1F3FC",
          100: "#E2E6F8",
          200: "#C8CFF2",
          300: "#A5B0EA",
          400: "#8593E2",
          500: "#6677DA",
          600: "#5162C8",
          700: "#4351B0",
          800: "#35408C",
          900: "#28306A",
        },
        rose: {
          50: "#FFF1F5",
          100: "#FEE2EB",
          200: "#FEC8D8",
          300: "#FD9BB8",
          400: "#C24F73",
          500: "#A63D5C",
          600: "#8F3347",
          700: "#7F2D38",
          800: "#5E1F29",
        },
        ink: {
          DEFAULT: "#2A1A2B",
          muted: "#4F4D5C",
          subtle: "#6A6573",
        },
        line: {
          DEFAULT: "#E6D6CF",
          // Bordes de campos y controles: >= 3:1 contra blanco (WCAG 1.4.11)
          strong: "#8E7F7A",
        },
        surface: "#FFFFFF",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "10px",
        lg: "12px",
      },
      borderWidth: {
        hairline: "0.5px",
      },
      minHeight: {
        touch: "44px",
      },
      minWidth: {
        touch: "44px",
      },
    },
  },
  plugins: [],
};

export default config;
