import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Runs the Vercel functions in /api during `npm run dev`, so the reward
 * codes work locally too (signed with a development key unless CODE_SECRET
 * is set, see api/_codes.js). In production Vercel runs them itself; this
 * plugin is never part of the build. */
function devApi() {
  return {
    name: 'retroavia-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';
        if (!url.startsWith('/api/')) return next();
        const name = url.slice(5).split('?')[0].replace(/[^a-z0-9_-]/gi, '');
        const file = resolve(server.config.root, 'api', `${name}.js`);
        if (!name || name.startsWith('_') || !existsSync(file)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'not-found' }));
          return;
        }
        try {
          const mod = await server.ssrLoadModule(file);
          await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: String(err?.message || err) }));
        }
      });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [devApi()],
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 8192
  },
  server: {
    port: 5173,
    host: true
  }
});
