/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#090e18",
        panel: "#111a28",
        cyan: "#64d9ed",
        muted: "#8190a5",
      },
    },
  },
  plugins: [],
};
