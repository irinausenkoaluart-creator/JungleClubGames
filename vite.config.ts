import vinext from "vinext";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import hostingConfig from "./.openai/hosting.json";
import { sites } from "./build/sites-vite-plugin";

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  "00000000-0000-4000-8000-000000000000";

const { d1, r2 } = hostingConfig;

// Windows can return EBUSY when native file watching touches an image that is
// open in another application. Polling keeps local startup reliable without
// changing application behavior. macOS Seatbelt also requires polling.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";
const needsPollingWatcher =
  process.platform === "win32" || isCodexSeatbeltSandbox;

// A Vinext SSR program reload replaces React DOM's renderer while retaining
// framework context objects in the worker. Restarting the related development
// environments together keeps renderer and context lifetimes aligned.
function restartVinextOnAppChange(): Plugin {
  let restartPending = false;

  return {
    name: "jungle-club:restart-vinext-on-app-change",
    apply: "serve",
    enforce: "pre",
    hotUpdate(context) {
      const normalizedFile = context.file.replaceAll("\\", "/");
      if (!/\/app\/.*\.[cm]?[jt]sx?$/.test(normalizedFile)) return;

      if (this.environment.name === "rsc" && !restartPending) {
        restartPending = true;
        setTimeout(() => {
          void context.server.restart().finally(() => {
            restartPending = false;
          });
        }, 100);
      }
      return [];
    },
  };
}

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "site-creator-d1",
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: "site-creator-r2",
        },
      ]
    : [],
};

export default defineConfig(async ({ mode }) => {
  if (mode === "github-pages") {
    return {
      base: "/JungleClubGames/",
      plugins: [react()],
      build: {
        outDir: "dist-pages",
        emptyOutDir: true,
      },
    };
  }

  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: needsPollingWatcher
      ? { watch: { useFsEvents: false, usePolling: true, interval: 500 } }
      : undefined,
    plugins: [
      restartVinextOnAppChange(),
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
