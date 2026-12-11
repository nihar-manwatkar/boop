import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { handleDirectoryRequest } from './server/directory.ts'

function directoryApiPlugin(): Plugin {
  const attach = (server: { middlewares: { use: (fn: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => void) => void } }) => {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/directory')) {
        next()
        return
      }
      void handleDirectoryRequest(req, res)
    })
  }
  return {
    name: 'boop-directory-api',
    configureServer: attach,
    configurePreviewServer: attach,
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), directoryApiPlugin()],
})
