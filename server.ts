import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_DEV = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';

const rootDir = path.resolve(import.meta.dirname);
const distDir = path.resolve(rootDir, 'dist');
const distIndexPath = path.resolve(distDir, 'index.html');
const rootIndexPath = path.resolve(rootDir, 'index.html');
const rootFaviconPath = path.resolve(rootDir, 'favicon.ico');

app.disable('x-powered-by');

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/healthz', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

async function startServer(): Promise<void> {
  if (IS_DEV) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distIndexPath) && distIndexPath.startsWith(distDir + path.sep)) {
    app.use(
      express.static(distDir, {
        dotfiles: 'ignore',
        index: 'index.html',
        etag: true,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );

    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(distIndexPath);
    });
  } else {
    app.get('/favicon.ico', (_req: Request, res: Response) => {
      if (fs.existsSync(rootFaviconPath) && rootFaviconPath.startsWith(rootDir + path.sep)) {
        res.sendFile(rootFaviconPath);
        return;
      }
      res.status(204).end();
    });

    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      if (fs.existsSync(rootIndexPath) && rootIndexPath.startsWith(rootDir + path.sep)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(rootIndexPath);
        return;
      }
      res.status(503).send('Application build not available.');
    });
  }

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.listen(PORT, HOST, () => {
    console.log(`ONEPIECEHOME server listening on http://${HOST}:${PORT} (${IS_DEV ? 'development' : 'production'})`);
  });
}

startServer().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
