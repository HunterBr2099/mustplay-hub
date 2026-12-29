import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import ygpHandler from './api/sync/ygp';
import steamHandler from './api/sync/steam';
import raHandler from './api/sync/retroachievements';
import recompHandler from './api/sync/recompachievements';
import psnHandler from './api/sync/psn';
import xboxHandler from './api/sync/xbox';
import statusHandler from './api/sync/status';
import feedbackHandler from './api/feedback';

function localApiPlugin(): Plugin {
  const attachMiddleware = (middlewares: Connect.Server) => {
    middlewares.use('/api/sync/status', (req, res) => {
      statusHandler(req, res);
    });
    middlewares.use('/api/sync/ygp', (req, res) => {
      void ygpHandler(req, res);
    });
    middlewares.use('/api/sync/steam', (req, res) => {
      void steamHandler(req, res);
    });
    middlewares.use('/api/sync/retroachievements', (req, res) => {
      void raHandler(req, res);
    });
    middlewares.use('/api/sync/recompachievements', (req, res) => {
      void recompHandler(req, res);
    });
    middlewares.use('/api/sync/psn', (req, res) => {
      void psnHandler(req, res);
    });
    middlewares.use('/api/sync/xbox', (req, res) => {
      void xboxHandler(req, res);
    });
    middlewares.use('/api/feedback', (req, res) => {
      void feedbackHandler(req, res);
    });
  };

  return {
    name: 'mustplay-local-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(({ mode }) => {
  // Carrega .env e .env.local para process.env nos endpoints locais /api/*
  const env = loadEnv(mode, process.cwd(), '');
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }

  return {
    plugins: [react(), localApiPlugin()],
    define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'icons-vendor';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
    },
  };
});
