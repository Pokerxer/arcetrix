import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    maxWorkers: 1,
    setupFiles: ["./vitest.shipments.setup.ts"],
    include: ["src/components/Orders/*.test.tsx", "src/app/order-confirmation/*.test.tsx"],
  },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
