import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 3000, strictPort: true },
  build: { outDir: 'build', sourcemap: false,
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'firestore', test: /@firebase[\\/]firestore/ }
    ] } } } },
  test: { environment: 'jsdom', setupFiles: ['./src/setupTests.js'] },
});
