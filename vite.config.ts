import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig(({ mode }) => {
  const evidence = mode === "evidence";
  return {
    plugins: [react()],
    server: { port: 5186 },
    preview: { port: 5187 },
    build: {
      outDir: evidence ? "dist-evidence" : "dist",
      // 把 React 与 TDesign 拆成独立 chunk，业务代码单独一份
      rollupOptions: {
        input: evidence
          ? { evidence: resolve(__dirname, "evidence.html") }
          : { main: resolve(__dirname, "index.html") },
        output: {
          manualChunks: {
            react: ["react", "react-dom"],
            tdesign: ["tdesign-react", "tdesign-icons-react"],
          },
        },
      },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["./tests/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      css: false,
    },
  };
});
