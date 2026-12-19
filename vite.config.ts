import { defineConfig } from "vite";

export default defineConfig({
  build: {
    minify: "terser",
    terserOptions: {
      ecma: 2020,
      compress: { passes: 2 },
    },
  },
});
