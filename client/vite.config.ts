import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development the React app (5173) and the API (3000) are separate
    // servers. The proxy forwards /api requests to Express, so the browser
    // only ever talks to one address and cookies just work.
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
