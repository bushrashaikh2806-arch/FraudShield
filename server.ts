import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const ROOT_DIR = process.cwd();

let pythonProc: ChildProcess | null = null;
let activeBackendPort: number | null = null;
let backendInitPromise: Promise<number | null> | null = null;

function checkFastApiHealth(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/health',
        timeout: 1200,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          resolve(false);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body) as { model_loaded?: unknown };
            resolve(typeof parsed.model_loaded === 'boolean');
          } catch {
            resolve(false);
          }
        });
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function resolvePythonExecutable(): string {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(ROOT_DIR, 'backend', '.venv', 'Scripts', 'python.exe'),
          'python',
        ]
      : [
          path.join(ROOT_DIR, 'backend', '.venv', 'bin', 'python'),
          'python3',
          'python',
        ];

  for (const candidate of candidates) {
    if (candidate === 'python' || candidate === 'python3' || fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return 'python3';
}

async function ensureFastApiRunning(): Promise<number | null> {
  if (activeBackendPort && (await checkFastApiHealth(activeBackendPort))) {
    return activeBackendPort;
  }

  const preferredPorts = process.env.FASTAPI_PORT
    ? [Number(process.env.FASTAPI_PORT)]
    : [8000, 8001];

  for (const port of preferredPorts) {
    if (await checkFastApiHealth(port)) {
      activeBackendPort = port;
      return port;
    }
  }

  const spawnPort = Number(process.env.FASTAPI_PORT || 8001);
  const pythonBin = resolvePythonExecutable();

  if (!pythonProc || pythonProc.killed) {
    pythonProc = spawn(
      pythonBin,
      ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', String(spawnPort)],
      {
        cwd: ROOT_DIR,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    pythonProc.stdout?.on('data', (data: Buffer) => {
      process.stdout.write(`[fastapi] ${data.toString()}`);
    });
    pythonProc.stderr?.on('data', (data: Buffer) => {
      process.stderr.write(`[fastapi] ${data.toString()}`);
    });
    pythonProc.on('exit', () => {
      pythonProc = null;
      if (activeBackendPort === spawnPort) {
        activeBackendPort = null;
      }
    });
  }

  for (let i = 0; i < 60; i++) {
    if (await checkFastApiHealth(spawnPort)) {
      activeBackendPort = spawnPort;
      return spawnPort;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  return null;
}

function getBackendPort(): Promise<number | null> {
  if (!backendInitPromise) {
    backendInitPromise = ensureFastApiRunning().finally(() => {
      backendInitPromise = null;
    });
  }
  return backendInitPromise;
}

async function proxyToFastApi(req: Request, res: Response): Promise<void> {
  let port = activeBackendPort;
  if (!port) {
    // Pause stream while FastAPI is warming up so POST JSON / multipart bodies aren't dropped
    req.pause();
    port = await getBackendPort();
  }

  if (!port) {
    req.resume();
    if (!res.headersSent) {
      res.status(503).json({
        detail:
          'Python FastAPI backend could not be reached. Ensure backend dependencies are installed and model artifacts exist.',
      });
    }
    return;
  }

  const headers: http.OutgoingHttpHeaders = { ...req.headers };
  headers.host = `127.0.0.1:${port}`;
  delete headers.connection;

  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port,
      path: req.originalUrl,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', () => {
    activeBackendPort = null;
    if (!res.headersSent) {
      res.status(502).json({
        detail: `Failed to proxy request to FastAPI backend on port ${port}.`,
      });
    }
  });

  req.pipe(proxyReq);
  if (req.isPaused()) {
    req.resume();
  }
}

async function startServer(): Promise<void> {
  const app = express();

  // Proxy /api/* directly to FastAPI before any body parsers or Vite middlewares
  app.use('/api', (req, res) => {
    void proxyToFastApi(req, res);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // When HMR is disabled, serve a WebSocket-free @vite/client shim so Vite CSS/module hooks work without WebSocket errors
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    data,
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Pre-warm FastAPI backend in background
  void getBackendPort();

  const server = app.listen(PORT, HOST, () => {
    console.log(`FraudShield AI server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    if (pythonProc && !pythonProc.killed) {
      pythonProc.kill('SIGTERM');
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void startServer();
