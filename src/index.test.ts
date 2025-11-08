import { describe, test, mock } from 'node:test'
import assert from 'node:assert'
import app from './index.tsx'

// Mock de D1Database para simular Cloudflare Workers
const createMockDB = () => {
  return {
    prepare: (query: string) => {
      const mockResults = {
        // Mock para productos
        'SELECT * FROM productos_inventario ORDER BY nombre': {
          results: [
            { id: 1, nombre: 'Carne', precio: 34 },
            { id: 2, nombre: 'Q. Asadero', precio: 13 },
          ]
        },
        // Mock para inventario del día
        'SELECT * FROM inventario_diario WHERE fecha = ?': {
          results: [
            { producto_id: 1, fecha: '2025-11-07', cantidad_inicial: 10, cantidad_final: 5, precio_unitario: 34 }
          ]
        },
        // Mock para historial
        'SELECT \n      fecha,\n      SUM((cantidad_inicial - cantidad_final) * precio_unitario) as total\n    FROM inventario_diario\n    GROUP BY fecha\n    ORDER BY fecha DESC\n    LIMIT 30': {
          results: [
            { fecha: '2025-11-07', total: 170 },
            { fecha: '2025-11-06', total: 250 }
          ]
        }
      }

      const matchingResult = mockResults[query as keyof typeof mockResults] || { results: [] }

      return {
        bind: (...args: any[]) => {
          return {
            all: async () => matchingResult,
            run: async () => ({ success: true })
          }
        },
        all: async () => matchingResult,
        run: async () => ({ success: true })
      }
    },
    batch: async (statements: any[]) => {
      return statements.map(() => ({ success: true }))
    }
  }
}

describe('Rutas Principales - Página de Inicio', () => {
  test('GET / debe retornar la página principal con código 200', async () => {
    const res = await app.request('/')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.headers.get('content-type'), 'text/html; charset=UTF-8')
  })

  test('GET / debe contener el título "George Burger"', async () => {
    const res = await app.request('/')
    const text = await res.text()
    assert.ok(text.includes('George Burger'))
    assert.ok(text.includes('Menú Digital'))
  })

  test('GET / debe incluir el script de la aplicación', async () => {
    const res = await app.request('/')
    const text = await res.text()
    assert.ok(text.includes('/static/app.js'))
  })
})

describe('API del Menú', () => {
  test('GET /api/menu debe retornar JSON con código 200', async () => {
    const res = await app.request('/api/menu')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.headers.get('content-type')?.includes('application/json'), true)
  })

  test('GET /api/menu debe contener todas las categorías', async () => {
    const res = await app.request('/api/menu')
    const data = await res.json()

    assert.ok(data.hamburguesas)
    assert.ok(data.hotdogs)
    assert.ok(data.sincronizadas)
    assert.ok(data.tortas)
    assert.ok(data.burros)
    assert.ok(data.papas)
    assert.ok(data.bebidas)
    assert.ok(data.ingredientesExtra)
    assert.ok(data.verduras)
    assert.ok(data.aderezos)
  })

  test('GET /api/menu debe contener hamburguesas con datos válidos', async () => {
    const res = await app.request('/api/menu')
    const data = await res.json()

    assert.ok(Array.isArray(data.hamburguesas))
    assert.ok(data.hamburguesas.length > 0)

    const primeraHamburguesa = data.hamburguesas[0]
    assert.ok(primeraHamburguesa.nombre)
    assert.ok(typeof primeraHamburguesa.precio === 'number')
  })

  test('GET /api/menu debe incluir la hamburguesa "Asadera" con precio 63', async () => {
    const res = await app.request('/api/menu')
    const data = await res.json()

    const asadera = data.hamburguesas.find((h: any) => h.nombre === 'Asadera')
    assert.ok(asadera)
    assert.strictEqual(asadera.precio, 63)
    assert.strictEqual(asadera.ingredientes, 'Carne+Q.Asadero')
  })
})

describe('Sistema de Autenticación', () => {
  const AUTH_TOKEN = 'george2024admin'

  test('GET /cobro sin autenticación debe retornar página de acceso restringido', async () => {
    const res = await app.request('/cobro')
    assert.strictEqual(res.status, 200)
    const text = await res.text()
    assert.ok(text.includes('Acceso Restringido'))
  })

  test('GET /cobro con token correcto debe retornar la página de cobro', async () => {
    const res = await app.request(`/cobro?token=${AUTH_TOKEN}`)
    assert.strictEqual(res.status, 200)
    const cookies = res.headers.get('set-cookie')
    assert.ok(cookies?.includes('auth_token'))
  })

  test('GET /cobro con token incorrecto debe retornar acceso restringido', async () => {
    const res = await app.request('/cobro?token=tokenincorrecto')
    assert.strictEqual(res.status, 200)
    const text = await res.text()
    assert.ok(text.includes('Acceso Restringido'))
  })

  test('GET /cobro con cookie válida debe permitir el acceso', async () => {
    const res = await app.request('/cobro', {
      headers: {
        'Cookie': `auth_token=${AUTH_TOKEN}`
      }
    })
    assert.strictEqual(res.status, 200)
    const text = await res.text()
    assert.ok(!text.includes('Acceso Restringido'))
  })

  test('GET /inventario sin autenticación debe retornar página de acceso restringido', async () => {
    const res = await app.request('/inventario')
    assert.strictEqual(res.status, 200)
    const text = await res.text()
    assert.ok(text.includes('Acceso Restringido'))
  })

  test('GET /inventario con token correcto debe permitir el acceso', async () => {
    const res = await app.request(`/inventario?token=${AUTH_TOKEN}`)
    assert.strictEqual(res.status, 200)
    const cookies = res.headers.get('set-cookie')
    assert.ok(cookies?.includes('auth_token'))
  })
})

describe('Redirección de /caja a /cobro', () => {
  test('GET /caja debe redirigir a /cobro', async () => {
    const res = await app.request('/caja', {
      redirect: 'manual'
    })
    assert.strictEqual(res.status, 302)
    assert.strictEqual(res.headers.get('location'), '/cobro')
  })

  test('GET /caja?token=xxx debe redirigir a /cobro?token=xxx', async () => {
    const res = await app.request('/caja?token=test123', {
      redirect: 'manual'
    })
    assert.strictEqual(res.status, 302)
    assert.strictEqual(res.headers.get('location'), '/cobro?token=test123')
  })
})

describe('API de Inventario', () => {
  // Crear un nuevo contexto con el mock de DB para estos tests
  const createRequestWithDB = (path: string, options: any = {}) => {
    return app.request(path, {
      ...options,
      headers: {
        ...options.headers,
      },
    }, {
      DB: createMockDB() as any
    })
  }

  test('GET /api/inventario/productos debe retornar lista de productos', async () => {
    const res = await createRequestWithDB('/api/inventario/productos')
    assert.strictEqual(res.status, 200)

    const data = await res.json()
    assert.ok(Array.isArray(data))
  })

  test('GET /api/inventario/dia/:fecha debe retornar inventario del día', async () => {
    const fecha = '2025-11-07'
    const res = await createRequestWithDB(`/api/inventario/dia/${fecha}`)
    assert.strictEqual(res.status, 200)

    const data = await res.json()
    assert.ok(Array.isArray(data))
  })

  test('POST /api/inventario/guardar debe guardar el inventario correctamente', async () => {
    const inventarioData = {
      inventario: [
        {
          producto_id: 1,
          fecha: '2025-11-07',
          cantidad_inicial: 10,
          cantidad_final: 5,
          precio_unitario: 34
        }
      ]
    }

    const res = await createRequestWithDB('/api/inventario/guardar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(inventarioData)
    })

    assert.strictEqual(res.status, 200)
    const data = await res.json()
    assert.strictEqual(data.success, true)
  })

  test('GET /api/inventario/historial debe retornar historial de ventas', async () => {
    const res = await createRequestWithDB('/api/inventario/historial')
    assert.strictEqual(res.status, 200)

    const data = await res.json()
    assert.ok(Array.isArray(data))
  })
})

describe('CORS Configuration', () => {
  test('Las rutas /api/* deben tener headers CORS configurados', async () => {
    const res = await app.request('/api/menu', {
      method: 'OPTIONS'
    })

    // El middleware CORS debe estar presente
    assert.strictEqual(res.status, 204)
  })
})
