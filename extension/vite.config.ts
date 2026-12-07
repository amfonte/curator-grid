import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { crx } from "@crxjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import manifest from "./manifest.config"

export default defineConfig({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    origin: "http://127.0.0.1:5173",
    hmr: {
      host: "127.0.0.1",
      port: 5173,
    },
  },
})
