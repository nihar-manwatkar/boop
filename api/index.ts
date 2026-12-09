import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.js';

type ExpressApp = Awaited<ReturnType<typeof createApp>>;

const cache = globalThis as unknown as {
  boopAppPromise?: Promise<ExpressApp>;
};

function getApp() {
  cache.boopAppPromise ??= createApp({ serveStatic: false });
  return cache.boopAppPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getApp();
  return app(req as never, res as never);
}
