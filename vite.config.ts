import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { answerRequest } from "./worker/src/index";
import { VitePWA } from "vite-plugin-pwa";

const normalizeBasePath = (configuredBasePath: string): string => {
  const path = configuredBasePath.trim();

  if (!path || path === "/") {
    return "/";
  }

  return `/${path.replace(/^\/+|\/+$/gu, "")}/`;
};

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, ".", "VITE_");
  const defaultBasePath = mode === "production" ? "/ListOfProducts/" : "/";
  const basePath = normalizeBasePath(
    environment.VITE_BASE_PATH ?? defaultBasePath,
  );

  return {
    base: basePath,
    plugins: [
      react(),
      {
        name: "local-shopping-assistant",
        configureServer(server) {
          const secrets = loadEnv(mode, ".", "GEMINI_");
          server.middlewares.use("/api/assistant", async (request, response) => {
            const host = request.headers.host;
            if (request.method !== "POST" || !host || !/^(localhost|127[.]0[.]0[.]1)(:\d+)?$/u.test(host) ||
                request.headers.origin !== `http://${host}` || !request.headers["content-type"]?.startsWith("application/json")) {
              response.writeHead(403).end();
              return;
            }
            try {
              request.setEncoding("utf8");
              let body = "";
              for await (const chunk of request) {
                body += chunk;
                if (body.length > 4_000_000) {
                  response.writeHead(413).end();
                  return;
                }
              }
              const result = await answerRequest(body, secrets);
              response.writeHead(result.status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
              response.end(await result.text());
            } catch {
              response.writeHead(502).end();
            }
          });
        },
      },
      VitePWA({
        registerType: "prompt",
        injectRegister: false,
        manifest: {
          id: basePath,
          name: "Smart Shopping List",
          short_name: "Shopping List",
          description: "A fast, offline-ready shopping list.",
          lang: "en",
          theme_color: "#7052c4",
          background_color: "#f6f5f9",
          display: "standalone",
          start_url: basePath,
          scope: basePath,
          categories: ["shopping", "productivity"],
          icons: [
            {
              src: "icons/icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any"
            },
            {
              src: "icons/icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any"
            },
            {
              src: "icons/icon-192-maskable.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "maskable"
            },
            {
              src: "icons/icon-512-maskable.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable"
            }
          ]
        },
        workbox: {
          cleanupOutdatedCaches: true,
          globPatterns: ["**/*.{js,css,html,ico,png,svg,webp}"],
          globIgnores: ["icon-*.svg", "icons/icon-*.png"],
          navigateFallback: "index.html",
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/www\.themealdb\.com\/api\/json\//,
              handler: "NetworkFirst",
              options: {
                cacheName: "recipe-api-v1",
                networkTimeoutSeconds: 5,
                cacheableResponse: { statuses: [0, 200] },
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 24 * 60 * 60,
                  purgeOnQuotaError: true,
                },
              },
            },
            {
              urlPattern: /^https:\/\/www\.themealdb\.com\/images\//,
              handler: "CacheFirst",
              options: {
                cacheName: "recipe-images-v1",
                cacheableResponse: { statuses: [0, 200] },
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                  purgeOnQuotaError: true,
                },
              },
            },
          ],
        }
      })
    ]
  };
});
