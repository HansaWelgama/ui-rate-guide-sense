import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      //  FIX: Proxy ML requests to NestJS with 10-min timeout
      "/ml": {
        target: "http://localhost:3000",
        changeOrigin: true,
        timeout: 600000,  // 10 minutes
        rewrite: (path) => path.replace(/^\/ml/, '/ml')
      },
      "/predictions": {
        target: "http://localhost:3000",
        changeOrigin: true,
        timeout: 600000,  // 10 minutes
        rewrite: (path) => path.replace(/^\/predictions/, '/predictions')
      },
    }
  }
});