import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'
import { cajaHtmlContent } from './caja.html.tsx'
import { inventarioHtmlContent } from './inventario.html.tsx'

type Bindings = {
  DB: D1Database;
}

const app = new Hono<{ Bindings: Bindings }>()

// Enable CORS
app.use('/api/*', cors())

// Serve static files
app.use('/static/*', serveStatic({ root: './public' }))

// API route to get menu data
app.get('/api/menu', (c) => {
  return c.json(menuData)
})

// Main route
app.get('/', (c) => {
  return c.html(htmlContent)
})

// Middleware de autenticación simple
const AUTH_TOKEN = 'george2024admin';

const checkAuth = async (c: any, next: any) => {
  const token = c.req.query('token');
  if (token === AUTH_TOKEN) {
    // Guardar en cookie por 24 horas
    c.header('Set-Cookie', `auth_token=${AUTH_TOKEN}; Path=/; Max-Age=86400; HttpOnly; SameSite=Strict`);
    await next();
  } else {
    // Verificar cookie
    const cookies = c.req.header('Cookie') || '';
    if (cookies.includes(`auth_token=${AUTH_TOKEN}`)) {
      await next();
    } else {
      return c.html(`
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Acceso Restringido - George Burger</title>
            <script src="https://cdn.tailwindcss.com"></script>
        </head>
        <body class="bg-black min-h-screen flex items-center justify-center p-4">
            <div class="rounded-lg p-8 max-w-md w-full text-center" style="background-color: #FFCC00;">
                <i class="fas fa-lock text-6xl mb-4" style="color: #FF0000;"></i>
                <h1 class="text-2xl font-black mb-4" style="color: #FF0000;">Acceso Restringido</h1>
                <p class="font-bold text-black mb-6">Esta página requiere autenticación.</p>
                <a href="/" class="inline-block px-6 py-3 rounded-lg font-bold text-white transition hover:opacity-90" style="background-color: #FF0000;">
                    <i class="fas fa-home mr-2"></i>Volver al Menú
                </a>
            </div>
            <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        </body>
        </html>
      `);
    }
  }
};

// Cobro route (protegida)
app.get('/cobro', checkAuth, (c) => {
  return c.html(cajaHtmlContent)
})

// Redirect /caja to /cobro for backwards compatibility
app.get('/caja', (c) => {
  const token = c.req.query('token');
  return c.redirect(token ? `/cobro?token=${token}` : '/cobro');
})

// Inventario route (protegida)
app.get('/inventario', checkAuth, (c) => {
  return c.html(inventarioHtmlContent)
})

// API Inventario - Obtener productos
app.get('/api/inventario/productos', async (c) => {
  try {
    const { results } = await c.env.DB.prepare(
      'SELECT * FROM productos_inventario ORDER BY nombre'
    ).all();
    return c.json(results);
  } catch (error) {
    return c.json({ error: 'Error al obtener productos' }, 500);
  }
})

// API Inventario - Obtener inventario del día
app.get('/api/inventario/dia/:fecha', async (c) => {
  try {
    const fecha = c.req.param('fecha');
    const { results } = await c.env.DB.prepare(
      'SELECT * FROM inventario_diario WHERE fecha = ?'
    ).bind(fecha).all();
    return c.json(results);
  } catch (error) {
    return c.json({ error: 'Error al obtener inventario' }, 500);
  }
})

// API Inventario - Guardar inventario
app.post('/api/inventario/guardar', async (c) => {
  try {
    const { inventario } = await c.req.json();
    
    // Preparar statements
    const stmt = c.env.DB.prepare(`
      INSERT OR REPLACE INTO inventario_diario 
      (producto_id, fecha, cantidad_inicial, cantidad_final, precio_unitario)
      VALUES (?, ?, ?, ?, ?)
    `);
    
    // Ejecutar en batch
    const batch = inventario.map((item: any) => 
      stmt.bind(item.producto_id, item.fecha, item.cantidad_inicial, item.cantidad_final, item.precio_unitario)
    );
    
    await c.env.DB.batch(batch);
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error al guardar inventario:', error);
    return c.json({ error: 'Error al guardar inventario' }, 500);
  }
})

// API Inventario - Obtener historial
app.get('/api/inventario/historial', async (c) => {
  try {
    const { results } = await c.env.DB.prepare(`
      SELECT 
        fecha,
        SUM((cantidad_inicial - cantidad_final) * precio_unitario) as total
      FROM inventario_diario
      GROUP BY fecha
      ORDER BY fecha DESC
      LIMIT 30
    `).all();
    return c.json(results);
  } catch (error) {
    return c.json({ error: 'Error al obtener historial' }, 500);
  }
})

// Menu data
const menuData = {
  hamburguesas: [
    { nombre: "Asadera", ingredientes: "Carne+Q.Asadero", precio: 63 },
    { nombre: "Especial", ingredientes: "Carne+Carnes Frías", precio: 63 },
    { nombre: "Doble", ingredientes: "Carne+Jamón+Q.Amarillo", precio: 60 },
    { nombre: "Champiqueso", ingredientes: "Carne+Champiñón+Q.Asadero", precio: 76 },
    { nombre: "Petra", ingredientes: "Carne+Q.Asadero+Tocino", precio: 78 },
    { nombre: "Campechana", ingredientes: "Asadera+Jamón+Q.Amarillo", precio: 73 },
    { nombre: "Ejecutiva", ingredientes: "Carne+Carnes Frías+Salchicha", precio: 95 },
    { nombre: "Española", ingredientes: "Carne+Q.Asadero+Salchicha", precio: 95 },
    { nombre: "Embajadora", ingredientes: "Carne+Carnes Frías+Q.Asadero+Salchicha", precio: 108 },
    { nombre: "Americana", ingredientes: "Doble Carne+Doble Q.Amarillo", precio: 100 },
    { nombre: "Choriqueso", ingredientes: "Chorizo+Q.Asadero", precio: 45 },
    { nombre: "Ranchera", ingredientes: "Carne+Chorizo+Q.Asadero", precio: 76 },
    { nombre: "Hawaiana", ingredientes: "Carne+Piña+Q.Asadero", precio: 76 },
    { nombre: "Hawaiana Especial", ingredientes: "Carne+Piña+Q.Asadero+Carnes Frías", precio: 89 },
    { nombre: "Especial Asadera", ingredientes: "Carne+Q.Asadero+Carnes Frías", precio: 76 },
    { nombre: "Ahumada", ingredientes: "Chuleta", precio: 50 },
    { nombre: "Ahumada Especial", ingredientes: "Chuleta+Carnes Frías", precio: 63 },
    { nombre: "Mexicana", ingredientes: "Chuleta+Carne", precio: 84 },
    { nombre: "Norteña", ingredientes: "Carne+Chuleta+Q.Asadero", precio: 97 },
    { nombre: "Italiana", ingredientes: "Chuleta+Q.Asadero", precio: 63 },
    { nombre: "Extravagante", ingredientes: "Carne+Chuleta+Q.Asadero+Carnes Frías", precio: 110 },
    { nombre: "Descarnada", ingredientes: "Carnes Frías+Q.Amarillo", precio: 48 },
    { nombre: "Descarnada Asadero", ingredientes: "Carnes Frías+Q.Amarillo+Q.Asadero", precio: 61 },
    { nombre: "Sencilla", ingredientes: "Carne de Res", precio: 50 },
    { nombre: "Big Sencilla", ingredientes: "2 Carnes de Res", precio: 84 },
    { nombre: "Costeña", ingredientes: "Camarón+Q.Asadero+Tocino+Ch.Morrón+Sal.Inglesa", precio: 96 },
    { nombre: "Super Costeña", ingredientes: "Camarón+Q.Asadero+Carne de Res+Tocino+Ch.Morrón", precio: 130 },
    { nombre: "La Popotiña", ingredientes: "Carne de Pierna+Tocino+Chile Morrón+Q.Asadero", precio: 82 },
    { nombre: "Grosera", ingredientes: "Salchicha para Asar+Q.Asadero+Tocino", precio: 60 },
    { nombre: "Super Grosera", ingredientes: "Salchicha para Asar+Q.Asadero+Tocino+Carne de Res", precio: 94 }
  ],
  hotdogs: [
    { nombre: "Dogo de Pavo", ingredientes: "Salchicha de Pavo", precio: 50 },
    { nombre: "Grosero", ingredientes: "Salchicha para Asar+Q.Asadero+Tocino Rebanado", precio: 60 },
    { nombre: "Asadero", ingredientes: "Salchicha+Q.Asadero", precio: 63 },
    { nombre: "Big Grosero", ingredientes: "Grosero+Carnes Frías", precio: 76 },
    { nombre: "Choriqueso", ingredientes: "Salchicha+Chorizo+Q.Asadero", precio: 76 },
    { nombre: "Champiqueso", ingredientes: "Salchicha+Champiñones+Q.Asadero", precio: 63 },
    { nombre: "Campechano", ingredientes: "Asadero+Jamón+Q.Amarillo", precio: 73 },
    { nombre: "Especial", ingredientes: "Salchicha+C.Frías", precio: 63 },
    { nombre: "Hawaiano", ingredientes: "Salchicha+Q.Asadero+Piña", precio: 76 },
    { nombre: "Hawaiano Especial", ingredientes: "Salchicha+Q.Asadero+Piña+C.Frías", precio: 89 },
    { nombre: "Doble", ingredientes: "Salchicha+Jamón+Q.Amarillo", precio: 60 },
    { nombre: "Descarnado", ingredientes: "Jamón+Pastel+Q.de Puerco+Mortadela+Salami", precio: 48 },
    { nombre: "de Pierna", ingredientes: "Salchicha de Pierna", precio: 48 }
  ],
  sincronizadas: [
    { nombre: "Sincronizada Sencilla", ingredientes: "T.Harina+Jamón+Q.Asadero+Q.Amarillo", precio: 51 },
    { nombre: "Sincronizada Especial", ingredientes: "T.Harina+Jamón+Q.Asadero+Q.Amarillo+Pierna", precio: 81 },
    { nombre: "Sincronizada Super", ingredientes: "T.Harina+Jamón+Q.Asadero+Q.Amarillo+Champiñones", precio: 64 },
    { nombre: "Sincronizada Matona", ingredientes: "T.Harina+Jamón+Q.Asadero+Q.Amarillo+Pierna+Salchicha Grosera", precio: 125 },
    { nombre: "Sincronizada Costeña", ingredientes: "T.Harina+Jamón+Q.Asadero+Q.Amarillo+Camarón+Pierna", precio: 125 }
  ],
  tortas: [
    { nombre: "Torta Sencilla", ingredientes: "Telera+Pierna", precio: 50 },
    { nombre: "Torta Especial", ingredientes: "Carnes Frías+Pierna", precio: 63 },
    { nombre: "Torta Asadera", ingredientes: "Pierna+Q.Asadero", precio: 63 },
    { nombre: "Torta Cubana", ingredientes: "Jamón+Q.Asadero+Salchicha+Pierna", precio: 101 }
  ],
  burros: [
    { nombre: "Burro Sencillo", ingredientes: "Carne de Pierna", precio: 50 },
    { nombre: "Burro Asadero", ingredientes: "Carne de Pierna+Q.Asadero", precio: 63 },
    { nombre: "Burro Especial", ingredientes: "Carne de Pierna+Carnes Frías", precio: 63 },
    { nombre: "Burro Costeño", ingredientes: "Carne de Pierna+Camarón+Q.Asadero", precio: 106 }
  ],
  papas: [
    { nombre: "Papas a la Francesa Chicas", ingredientes: "Papas fritas doradas", precio: 45 },
    { nombre: "Papas a la Francesa Grandes", ingredientes: "Papas fritas doradas", precio: 50 }
  ],
  bebidas: [
    { nombre: "Coca-Cola", precio: 30 },
    { nombre: "Sprite", precio: 30 },
    { nombre: "Fanta", precio: 30 },
    { nombre: "Fresca", precio: 30 },
    { nombre: "Agua de Jamaica", precio: 30 },
    { nombre: "Agua de Horchata", precio: 30 }
  ],
  ingredientesExtra: [
    { nombre: "Carne", precio: 34 },
    { nombre: "Carnes Frías", precio: 13 },
    { nombre: "Q. Asadero", precio: 13 },
    { nombre: "Salchicha para Asar", precio: 44 },
    { nombre: "Piña", precio: 13 },
    { nombre: "Champiñón", precio: 13 },
    { nombre: "Salchicha de Pavo", precio: 34 },
    { nombre: "Chuleta", precio: 34 },
    { nombre: "Camarón", precio: 46 },
    { nombre: "Tocino", precio: 15 },
    { nombre: "Carne de Pierna", precio: 34 },
    { nombre: "Chorizo", precio: 13 },
    { nombre: "Q. Amarillo", precio: 8 }
  ],
  verduras: ["Jitomate", "Cebolla", "Chile"],
  aderezos: ["Crema", "Mayonesa", "Catsup", "Mostaza"]
}

const htmlContent = `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>George Burger - Menú Digital</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
    <style>
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
        }

        @keyframes slideDown {
            from { opacity: 0; transform: translateY(-10px); }
            to { opacity: 1; transform: translateY(0); }
        }

        @keyframes pulse {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(1.05); }
        }

        .animate-fade-in {
            animation: fadeIn 0.5s ease-out;
        }

        .animate-slide-down {
            animation: slideDown 0.3s ease-out;
        }

        .hover-lift {
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .hover-lift:hover {
            transform: translateY(-4px);
            box-shadow: 0 12px 24px rgba(255, 0, 0, 0.3);
        }

        .category-tab {
            transition: all 0.3s ease;
        }

        .category-tab:hover {
            transform: translateY(-2px);
        }

        .gradient-bg {
            background: linear-gradient(135deg, #FF0000 0%, #CC0000 100%);
        }

        .card-shadow {
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1), 0 2px 4px rgba(0, 0, 0, 0.06);
        }

        .card-shadow-lg {
            box-shadow: 0 10px 15px rgba(0, 0, 0, 0.1), 0 4px 6px rgba(0, 0, 0, 0.05);
        }

        input:focus, select:focus {
            transform: scale(1.01);
            transition: all 0.2s ease;
        }

        .cart-badge {
            animation: pulse 2s infinite;
        }

        .scroll-smooth {
            scroll-behavior: smooth;
        }

        /* Hide scrollbar for category tabs on mobile */
        .no-scrollbar::-webkit-scrollbar {
            display: none;
        }

        .no-scrollbar {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }

        .glass-effect {
            backdrop-filter: blur(10px);
            background: rgba(255, 204, 0, 0.95);
        }
    </style>
</head>
<body class="bg-gradient-to-br from-gray-900 via-black to-gray-800 text-white min-h-screen scroll-smooth">
    <!-- Header -->
    <header class="gradient-bg shadow-2xl sticky top-0 z-50 border-b-4" style="border-color: #FFCC00;">
        <div class="container mx-auto px-4 py-5">
            <div class="flex justify-between items-center">
                <div class="flex items-center gap-4 animate-fade-in">
                    <div class="bg-yellow-400 p-3 rounded-full shadow-lg">
                        <i class="fas fa-hamburger text-3xl" style="color: #FF0000;"></i>
                    </div>
                    <div>
                        <h1 class="text-2xl md:text-3xl font-black text-white drop-shadow-lg">Hamburguesas y Dogos "George"</h1>
                        <p class="text-yellow-300 text-xs md:text-sm font-semibold">🍔 Sincronizadas · Burritos · Dogos · Hamburguesas · Tortas</p>
                    </div>
                </div>
                <div class="flex items-center gap-2">
                    <button id="cartBtn" class="relative px-4 md:px-6 py-3 rounded-xl font-bold transition-all hover:scale-105 shadow-lg hover-lift" style="background-color: #FFCC00; color: #FF0000;">
                        <i class="fas fa-shopping-cart mr-2"></i>
                        <span id="cartCount" class="cart-badge">0</span>
                    </button>
                </div>
            </div>
        </div>
    </header>

    <!-- Tipo de Pedido -->
    <div class="container mx-auto px-4 py-8">
        <div class="rounded-2xl p-6 md:p-8 mb-6 card-shadow-lg animate-fade-in" style="background: linear-gradient(135deg, #FFCC00 0%, #FFD700 100%);">
            <h2 class="text-2xl md:text-3xl font-black mb-6 text-center" style="color: #FF0000;">
                <i class="fas fa-clipboard-list mr-2"></i>Tipo de Pedido
            </h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <button onclick="setOrderType('recoger')" id="btnRecoger" class="order-type-btn bg-white p-6 rounded-xl transition-all border-4 border-transparent hover:border-red-600 hover-lift card-shadow">
                    <i class="fas fa-store text-4xl mb-3 block" style="color: #FF0000;"></i>
                    <p class="font-black text-lg text-black">Pasar a Recoger</p>
                    <p class="text-sm text-gray-600 mt-1">Sin costo de envío</p>
                </button>
                <button onclick="setOrderType('domicilio')" id="btnDomicilio" class="order-type-btn bg-white p-6 rounded-xl transition-all border-4 border-transparent hover:border-red-600 hover-lift card-shadow">
                    <i class="fas fa-motorcycle text-4xl mb-3 block" style="color: #FF0000;"></i>
                    <p class="font-black text-lg text-black">A Domicilio</p>
                    <p class="text-sm text-gray-600 mt-1">Entrega rápida</p>
                </button>
            </div>
        </div>

        <!-- Formulario para Recoger -->
        <div id="pickupForm" class="hidden rounded-2xl p-6 md:p-8 mb-6 card-shadow-lg animate-slide-down" style="background: linear-gradient(135deg, #FFCC00 0%, #FFD700 100%);">
            <h3 class="text-2xl font-black mb-6" style="color: #FF0000;">
                <i class="fas fa-user mr-2"></i>Datos para Recoger
            </h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label class="block mb-2 font-bold text-black">Nombre: <span style="color: #FF0000;">*</span></label>
                    <input type="text" id="nombreRecoger" class="w-full p-3 rounded-lg bg-white text-black border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all" style="border-color: #efefef;" required>
                </div>
            </div>
        </div>

        <!-- Formulario de Domicilio -->
        <div id="deliveryForm" class="hidden rounded-2xl p-6 md:p-8 mb-6 card-shadow-lg animate-slide-down" style="background: linear-gradient(135deg, #FFCC00 0%, #FFD700 100%);">
            <h3 class="text-2xl font-black mb-6" style="color: #FF0000;">
                <i class="fas fa-map-marker-alt mr-2"></i>Datos de Entrega
            </h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label class="block mb-2 font-bold text-black">
                        <i class="fas fa-user mr-1"></i>Nombre:
                    </label>
                    <input type="text" id="nombre" class="w-full p-3 rounded-lg bg-white text-black border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all" style="border-color: #efefef;">
                </div>
                <div>
                    <label class="block mb-2 font-bold text-black">
                        <i class="fas fa-home mr-1"></i>Domicilio:
                    </label>
                    <input type="text" id="domicilio" class="w-full p-3 rounded-lg bg-white text-black border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all" style="border-color: #efefef;">
                </div>
                <div>
                    <label class="block mb-2 font-bold text-black">
                        <i class="fas fa-road mr-1"></i>Entre Calles:
                    </label>
                    <input type="text" id="entreCalles" class="w-full p-3 rounded-lg bg-white text-black border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all" style="border-color: #efefef;">
                </div>
                <div>
                    <label class="block mb-2 font-bold text-black">
                        <i class="fas fa-city mr-1"></i>Colonia:
                    </label>
                    <input type="text" id="colonia" class="w-full p-3 rounded-lg bg-white text-black border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all" style="border-color: #efefef;">
                </div>
                <div class="md:col-span-2">
                    <label class="block mb-2 font-bold text-black">
                        <i class="fas fa-location-dot mr-1"></i>Zona de Entrega:
                    </label>
                    <select id="zonaEntrega" class="w-full p-3 rounded-lg bg-white text-black border-2 focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all font-semibold" style="border-color: #efefef;" onchange="updateDeliveryCost()">
                        <option value="0">Seleccionar zona...</option>
                        <option value="40">🚴 Zona Cercana (+$40)</option>
                        <option value="80">🏍️ Zona Alejada (+$80)</option>
                    </select>
                </div>
            </div>
        </div>

        <!-- Categorías del Menú -->
        <div class="rounded-2xl p-6 md:p-8 card-shadow-lg" style="background: linear-gradient(135deg, #FFCC00 0%, #FFD700 100%);">
            <h2 class="text-3xl md:text-4xl font-black mb-8 text-center drop-shadow-lg" style="color: #FF0000;">
                <i class="fas fa-utensils mr-3"></i>Nuestro Menú
            </h2>

            <!-- Barra de búsqueda -->
            <div class="mb-8 max-w-2xl mx-auto">
                <div class="relative">
                    <i class="fas fa-search absolute left-4 top-4 text-xl" style="color: #FF0000;"></i>
                    <input
                        type="text"
                        id="searchInput"
                        placeholder="🔍 Buscar hamburguesa, dogo, bebida..."
                        class="w-full pl-12 pr-12 py-4 bg-white text-black rounded-xl border-2 focus:outline-none focus:ring-4 focus:ring-red-300 transition-all shadow-md font-semibold"
                        style="border-color: #FF0000;"
                        onkeyup="searchProducts()"
                    >
                    <button
                        id="clearSearchBtn"
                        onclick="clearSearch()"
                        class="hidden absolute right-4 top-4 hover:scale-110 transition-transform"
                        style="color: #FF0000;"
                    >
                        <i class="fas fa-times text-xl"></i>
                    </button>
                </div>
                <div id="searchResults" class="mt-3 text-sm font-bold text-black"></div>
            </div>

            <!-- Tabs de Categorías -->
            <div class="mb-8 overflow-x-auto no-scrollbar">
                <div id="categoryTabs" class="flex gap-3 justify-start md:justify-center pb-2 min-w-max md:min-w-0 md:flex-wrap">
                    <button onclick="showCategory('hamburguesas')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 card-shadow whitespace-nowrap" style="color: #FF0000; border-color: #FF0000;">
                        <i class="fas fa-hamburger mr-2"></i>Hamburguesas
                    </button>
                    <button onclick="showCategory('hotdogs')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 border-transparent hover:border-red-600 card-shadow whitespace-nowrap" style="color: #000;">
                        <i class="fas fa-hotdog mr-2"></i>Hot Dogs
                    </button>
                    <button onclick="showCategory('sincronizadas')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 border-transparent hover:border-red-600 card-shadow whitespace-nowrap" style="color: #000;">
                        <i class="fas fa-cheese mr-2"></i>Sincronizadas
                    </button>
                    <button onclick="showCategory('tortas')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 border-transparent hover:border-red-600 card-shadow whitespace-nowrap" style="color: #000;">
                        <i class="fas fa-bread-slice mr-2"></i>Tortas
                    </button>
                    <button onclick="showCategory('burros')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 border-transparent hover:border-red-600 card-shadow whitespace-nowrap" style="color: #000;">
                        <i class="fas fa-wrap mr-2"></i>Burros
                    </button>
                    <button onclick="showCategory('papas')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 border-transparent hover:border-red-600 card-shadow whitespace-nowrap" style="color: #000;">
                        <i class="fas fa-french-fries mr-2"></i>Papas
                    </button>
                    <button onclick="showCategory('bebidas')" class="category-tab bg-white px-5 py-3 rounded-xl font-bold transition-all border-4 border-transparent hover:border-red-600 card-shadow whitespace-nowrap" style="color: #000;">
                        <i class="fas fa-glass-water mr-2"></i>Bebidas
                    </button>
                </div>
            </div>

            <!-- Contenido del Menú -->
            <div id="menuContent" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                <!-- El contenido se cargará dinámicamente -->
            </div>
        </div>

        <!-- Footer -->
        <footer class="mt-12 py-8 rounded-t-3xl" style="background: linear-gradient(135deg, #FF0000 0%, #CC0000 100%);">
            <div class="text-center text-white">
                <div class="mb-4">
                    <i class="fas fa-hamburger text-4xl mb-2" style="color: #FFCC00;"></i>
                </div>
                <h3 class="text-2xl font-black mb-2">Hamburguesas y Dogos "George"</h3>
                <p class="text-yellow-300 mb-4">
                    <i class="fas fa-map-marker-alt mr-2"></i>Colima, México
                </p>
                <div class="flex justify-center gap-6 mb-4">
                    <a href="https://wa.me/523111235595" target="_blank" class="text-yellow-300 hover:text-white transition-colors text-2xl">
                        <i class="fab fa-whatsapp"></i>
                    </a>
                </div>
                <p class="text-yellow-200 text-sm">© 2025 George Burger. Todos los derechos reservados.</p>
            </div>
        </footer>
    </div>

    <!-- Modal del Carrito -->
    <div id="cartModal" class="hidden fixed inset-0 bg-black bg-opacity-70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
        <div class="bg-gradient-to-br from-gray-800 to-gray-900 rounded-2xl max-w-2xl w-full max-h-screen overflow-y-auto p-6 md:p-8 card-shadow-lg border-4" style="border-color: #FFCC00;">
            <div class="flex justify-between items-center mb-6">
                <h2 class="text-3xl font-black text-yellow-400">
                    <i class="fas fa-shopping-cart mr-2"></i>Tu Pedido
                </h2>
                <button onclick="closeCart()" class="text-gray-400 hover:text-white transition-colors p-2 hover:bg-gray-700 rounded-lg">
                    <i class="fas fa-times text-2xl"></i>
                </button>
            </div>
            <div id="cartItems" class="mb-6 space-y-3">
                <!-- Items del carrito -->
            </div>
            <div class="border-t-2 pt-6" style="border-color: #FFCC00;">
                <div class="flex justify-between mb-3 text-white text-lg">
                    <span class="font-semibold">Subtotal:</span>
                    <span id="subtotal" class="font-bold">$0</span>
                </div>
                <div id="deliveryCostDisplay" class="flex justify-between mb-3 text-yellow-300 text-lg hidden">
                    <span class="font-semibold">
                        <i class="fas fa-motorcycle mr-2"></i>Envío:
                    </span>
                    <span id="deliveryCostAmount" class="font-bold">$0</span>
                </div>
                <div class="flex justify-between text-2xl font-black mb-6" style="color: #FFCC00;">
                    <span>Total:</span>
                    <span id="total">$0</span>
                </div>
                <button onclick="sendWhatsApp()" class="w-full text-white py-4 rounded-xl font-black text-lg transition-all hover:scale-105 shadow-lg" style="background: linear-gradient(135deg, #0033FF 0%, #0028CC 100%);">
                    <i class="fab fa-whatsapp mr-2 text-2xl"></i>Enviar Pedido por WhatsApp
                </button>
            </div>
        </div>
    </div>

    <!-- Modal para agregar producto -->
    <div id="productModal" class="hidden fixed inset-0 bg-black bg-opacity-70 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
        <div class="rounded-2xl max-w-md w-full p-6 md:p-8 card-shadow-lg max-h-screen overflow-y-auto" style="background: linear-gradient(135deg, #FFCC00 0%, #FFD700 100%);">
            <div class="mb-6">
                <h3 class="text-2xl md:text-3xl font-black mb-3 drop-shadow-lg" style="color: #FF0000;" id="productModalTitle"></h3>
                <p class="text-black font-bold text-sm bg-white p-3 rounded-lg" id="productModalIngredients"></p>
            </div>

            <!-- Ingredientes Extra -->
            <div class="mb-5 bg-white bg-opacity-50 p-4 rounded-xl">
                <h4 class="font-black mb-3 text-black flex items-center">
                    <i class="fas fa-plus-circle mr-2" style="color: #FF0000;"></i>
                    Ingredientes Extra (opcional):
                </h4>
                <div class="max-h-48 overflow-y-auto space-y-2" id="extraIngredients">
                    <!-- Se llenará dinámicamente -->
                </div>
            </div>

            <!-- Verduras -->
            <div class="mb-5 bg-white bg-opacity-50 p-4 rounded-xl">
                <h4 class="font-black mb-3 text-black flex items-center">
                    <i class="fas fa-leaf mr-2" style="color: #22C55E;"></i>
                    Verduras:
                </h4>
                <div class="flex flex-wrap gap-2" id="vegetables">
                    <!-- Se llenará dinámicamente -->
                </div>
            </div>

            <!-- Aderezos -->
            <div class="mb-5 bg-white bg-opacity-50 p-4 rounded-xl">
                <h4 class="font-black mb-3 text-black flex items-center">
                    <i class="fas fa-droplet mr-2" style="color: #F59E0B;"></i>
                    Aderezos:
                </h4>
                <div class="flex flex-wrap gap-2" id="dressings">
                    <!-- Se llenará dinámicamente -->
                </div>
            </div>

            <!-- Cantidad -->
            <div class="mb-6 bg-white bg-opacity-50 p-4 rounded-xl">
                <label class="block mb-3 font-black text-black flex items-center">
                    <i class="fas fa-calculator mr-2" style="color: #FF0000;"></i>
                    Cantidad:
                </label>
                <div class="flex items-center justify-center gap-4">
                    <button onclick="changeQuantity(-1)" class="text-white w-12 h-12 rounded-xl font-bold transition-all hover:scale-110 shadow-lg" style="background: linear-gradient(135deg, #FF0000 0%, #CC0000 100%);">
                        <i class="fas fa-minus"></i>
                    </button>
                    <input type="number" id="quantity" value="1" min="1" class="w-20 text-center bg-white text-black font-black text-xl rounded-xl p-3 border-4" style="border-color: #FF0000;">
                    <button onclick="changeQuantity(1)" class="text-white w-12 h-12 rounded-xl font-bold transition-all hover:scale-110 shadow-lg" style="background: linear-gradient(135deg, #FF0000 0%, #CC0000 100%);">
                        <i class="fas fa-plus"></i>
                    </button>
                </div>
            </div>

            <div class="flex justify-between items-center mb-6 bg-white p-4 rounded-xl">
                <span class="text-lg font-black text-black">
                    <i class="fas fa-tag mr-2" style="color: #FF0000;"></i>Precio Total:
                </span>
                <span class="text-3xl font-black drop-shadow-lg" style="color: #FF0000;" id="productModalPrice"></span>
            </div>

            <div class="flex gap-3">
                <button onclick="closeProductModal()" class="flex-1 bg-white py-3 rounded-xl font-bold transition-all hover:scale-105 shadow-md border-2" style="color: #FF0000; border-color: #FF0000;">
                    <i class="fas fa-times mr-2"></i>Cancelar
                </button>
                <button onclick="addToCart()" class="flex-1 text-white py-3 rounded-xl font-bold transition-all hover:scale-105 shadow-lg" style="background: linear-gradient(135deg, #FF0000 0%, #CC0000 100%);">
                    <i class="fas fa-cart-plus mr-2"></i>Agregar
                </button>
            </div>
        </div>
    </div>

    <script src="/static/app.js"></script>
</body>
</html>
`

export default app