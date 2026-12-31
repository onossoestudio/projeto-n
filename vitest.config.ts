import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { hookTimeout: 40_000, testTimeout: 20_000 }, resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } } });
