import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { fillSeoTemplate, metadata } from "./src/seo";

// Expose an explicit allowlist, even if an old hosting environment still has
// VITE_ secrets defined. Never substitute the entire environment into the app.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const key = env.VITE_SUPABASE_ANON_KEY?.trim() || "";
  if (key && !key.startsWith("sb_publishable_")) {
    let role: unknown;
    try {
      role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role;
    } catch {
      // Reject unknown key formats without printing any part of the value.
    }
    if (role !== "anon") throw new Error("Use a Supabase publishable or legacy anon key in the frontend.");
  }
  return {
    build: { manifest: "route-assets.json" },
    envPrefix: [],
    define: {
      // Enable only after site approval and consent setup.
      "import.meta.env.VITE_GUIDE_ADS": JSON.stringify(env.VITE_GUIDE_ADS === "true"),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(env.VITE_SUPABASE_URL || ""),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(key),
      "import.meta.env.VITE_LIBREOFFICE_API_URL": JSON.stringify(env.VITE_LIBREOFFICE_API_URL || ""),
    },
    server: {
      host: "::",
      port: 8080,
    },
    plugins: [react(),{
      name: "local-page-metadata",
      apply: "serve",
      transformIndexHtml: {
        // Fill the canonical URL before Vite treats the placeholder as a relative link.
        order: "pre",
        handler(html, { originalUrl }) {
          const pathname = (originalUrl || "/").split("?")[0].toLowerCase().replace(/\/+$/, "") || "/";
          return fillSeoTemplate(html, metadata(pathname));
        },
      },
    },{
      name:"local-tool-assets",
      apply:"serve",
      configureServer(server){
        server.middlewares.use((req,_res,next)=>{
          if (req.url?.startsWith("/local/") || /^\/(?:icon\.png|favicon\.(?:png|ico))(?:\?|$)/.test(req.url ?? "")) {
            req.url = "/node_modules/.pdfghar" + req.url;
          }
          next()
        })
      }
    }],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
