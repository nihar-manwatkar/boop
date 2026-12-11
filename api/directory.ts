import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleDirectoryRequest } from '../server/directory.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleDirectoryRequest(req, res);
}
