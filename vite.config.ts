import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The finished build goes straight into the portfolio, which is published as plain files.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: '../portfolio/form-builder', emptyOutDir: true },
  test: { environment: 'jsdom', globals: true, setupFiles: 'src/test-setup.ts' },
});
