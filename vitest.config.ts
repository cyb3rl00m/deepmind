import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Integration tests opt into jsdom per file; they run on a DeepSeek-like URL.
    environmentOptions: { jsdom: { url: "https://chat.deepseek.com/a/chat/s/abc123" } },
    testTimeout: 20000,
  },
});
