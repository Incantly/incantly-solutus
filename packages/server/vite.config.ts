import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The server builds as Node ES modules into the ignored `dist/` (server tasks: `npm run server`): `main.js` listens and
// `handler.js` answers one request for a serverless platform (Vercel's `api/index.ts`). Our own packages are bundled in,
// since they ship TypeScript; everything else stays an import resolved by Node.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  ssr: { noExternal: [/^@incantly\//] },
  build: {
    ssr: true,
    outDir: 'dist',
    emptyOutDir: true,
    target: 'node22',
    sourcemap: true,
    minify: false,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('src/main.ts', import.meta.url)),
        handler: fileURLToPath(new URL('src/handler.ts', import.meta.url)),
      },
      output: { format: 'es', entryFileNames: '[name].js' },
    },
  },
});
