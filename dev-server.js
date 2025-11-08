// Servidor de desarrollo simple para Android/Termux
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Mock de D1 Database para desarrollo local
class MockD1Database {
  constructor() {
    this.data = new Map()
  }

  prepare(query) {
    return {
      bind: (...params) => ({
        all: async () => ({ results: [] }),
        run: async () => ({ success: true }),
        first: async () => null
      }),
      all: async () => ({ results: [] }),
      run: async () => ({ success: true }),
      first: async () => null
    }
  }

  batch(statements) {
    return Promise.resolve([])
  }
}

// Importar la app
const appModule = await import('./src/index.tsx')
const app = appModule.default

// Agregar contexto de desarrollo
app.use('*', async (c, next) => {
  c.env = {
    DB: new MockD1Database()
  }
  await next()
})

// Servir archivos estáticos
app.use('/static/*', serveStatic({ root: './public' }))

const port = 3000
console.log(`🍔 George Burger - Servidor de Desarrollo`)
console.log(`✅ Servidor iniciado en: http://localhost:${port}`)
console.log(`📱 Accede desde tu dispositivo Android`)
console.log(`⚠️  Nota: Base de datos D1 en modo simulación (sin persistencia)`)
console.log(`\nPresiona Ctrl+C para detener el servidor\n`)

serve({
  fetch: app.fetch,
  port
})
