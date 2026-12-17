/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        court: {
          50: "#eef6ff",
          100: "#d9eaff",
          500: "#1d6fe8",
          600: "#1558c4",
          700: "#12469e",
          900: "#0d2859",
        },
      },
    },
  },
  plugins: [],
};
