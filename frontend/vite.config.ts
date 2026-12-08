import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
      // R1.2: motion/react -> slim `m` components with lazily loaded features (src/lib/motion-lazy.ts).
      {
        find: /^motion\/react$/,
        replacement: fileURLToPath(
          new URL("./src/lib/motion-lazy.ts", import.meta.url)
        ),
      },
      {
        find: /^motion-real$/,
        replacement: fileURLToPath(
          new URL("./node_modules/motion/dist/es/react.mjs", import.meta.url)
        ),
      },
    ],
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        configure(proxy) {
          proxy.on("proxyReq", (proxyRequest, request) => {
            // The dev server is the only trusted hop. Replace any incoming value.
            proxyRequest.setHeader(
              "X-Forwarded-For",
              request.socket.remoteAddress ?? ""
            )
          })
        },
      },
      // A bare "/s" prefix would also match "/src/*" (Vite's own module
      // requests) by string prefix, so anchor it to the share route only.
      "^/s/": "http://localhost:8787",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
  },
})
