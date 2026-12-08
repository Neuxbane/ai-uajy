import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerUajyRoutes } from './server/uajyRoutes.ts';
import { attachGeminiLiveWebSocket } from './server/geminiLiveProxy.ts';
import { LIVE_MODEL_NAME } from './server/geminiClient.ts';
import { getConfiguredMcpDefaults } from './server/mcpConfig.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const port = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Public runtime metadata endpoint (never exposes secrets)
  app.get('/api/gemini/config', (_req, res) => {
    res.json({
      model: LIVE_MODEL_NAME,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Agnostic MCP server list configured via server environment (MCP_SERVERS)
  app.get('/api/mcp/defaults', (_req, res) => {
    res.json(getConfiguredMcpDefaults());
  });

  // Register UAJY auth, MCP app proxy, and assisted browser proxy endpoints
  registerUajyRoutes(app);

  const server = http.createServer(app);

  // Attach Gemini Live WebSocket bridge at /api/gemini/live
  attachGeminiLiveWebSocket(server);

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      process.env.npm_lifecycle_event !== 'dev' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`[UAJY AI Server] Running on http://0.0.0.0:${port} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[UAJY AI Server] Fatal startup error:', err);
  process.exit(1);
});
