import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function boopApi(): Plugin {
  const serverRef: { current: { ssrLoadModule: (id: string) => Promise<unknown> } | null } = { current: null }
  const attach = (middlewares: { use: (fn: (req: import('http').IncomingMessage, res: import('http').ServerResponse, next: () => void) => void) => void }) => {
    middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api')) {
        next()
        return
      }
      void Promise.resolve()
        .then(async () => {
          const loader = serverRef.current
          if (!loader) throw new Error('API loader unavailable')
          const mod = (await loader.ssrLoadModule('/server/handler.ts')) as {
            handleApi: (req: import('http').IncomingMessage, res: import('http').ServerResponse) => Promise<void>
          }
          await mod.handleApi(req, res)
        })
        .catch((error: unknown) => {
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'Something went wrong. Try again.' }))
          console.error(error)
        })
    })
  }

  return {
    name: 'boop-api',
    configureServer(server) {
      serverRef.current = server
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      serverRef.current = {
        ssrLoadModule: async () => {
          const spec: string = './server/handler.ts'
          return import(spec)
        },
      }
      attach(server.middlewares)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), boopApi()],
})
