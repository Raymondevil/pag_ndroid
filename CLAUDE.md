# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**George Burger** is a digital menu system for a burger restaurant with an integrated POS (Point of Sale) and daily inventory management system. The application is built on Hono framework and deployed to Cloudflare Pages with D1 database (SQLite).

- **Production URL**: https://georgetepic.com
- **WhatsApp Number**: +52 311 123 5595
- **Database**: Cloudflare D1 (SQLite) - `george-burger-db`

## Development Commands

### Local Development
```bash
# Build the application first
npm run build

# Run local development server with D1 database
pm2 start ecosystem.config.cjs

# View logs
pm2 logs george-burger --nostream

# Stop server
pm2 stop george-burger
```

### Testing
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch
```

### Database Management
```bash
# Apply migrations locally
npm run db:migrate:local

# Apply migrations to production
npm run db:migrate:prod

# Open local database console
npm run db:console:local

# Open production database console
npm run db:console:prod
```

### Deployment
```bash
# Build and deploy to Cloudflare Pages
npm run deploy
```

## Architecture

### Backend (Hono Framework)
- **Entry Point**: `src/index.tsx` - Main application with routing, API endpoints, and authentication
- **Renderer**: `src/renderer.tsx` - JSX rendering utility for Hono
- **POS Page**: `src/caja.html.tsx` - Point of sale system HTML/JSX
- **Inventory Page**: `src/inventario.html.tsx` - Daily inventory management HTML/JSX

### Frontend (Vanilla JavaScript)
- **Main Menu**: `public/static/app.js` - Customer-facing menu with cart and WhatsApp integration
- **POS System**: `public/static/caja.js` - Cash register interface with product search
- **Inventory**: `public/static/inventario.js` - Daily inventory tracking interface

### Database Schema
The D1 database has two main tables:
- **productos_inventario**: 18 predefined products with unit prices and initial quantities
- **inventario_diario**: Daily inventory records tracking initial/final quantities and sales
- **vista_inventario_diario**: View that calculates daily sales automatically

Migration files are in `migrations/` directory.

### Authentication
Simple token-based authentication using query parameter `?token=george2024admin` or HTTP-only cookie. Protected routes:
- `/cobro` (POS system)
- `/inventario` (Inventory management)

The auth token is stored in `src/index.tsx:30` as `AUTH_TOKEN`.

## Key Routes

### Public Routes
- `GET /` - Main menu page (customer-facing)
- `GET /api/menu` - Menu data JSON endpoint

### Protected Routes (require authentication)
- `GET /cobro` - POS system (cash register)
- `GET /inventario` - Daily inventory management
- `GET /caja` - Redirects to `/cobro` (backwards compatibility)

### API Endpoints
- `GET /api/inventario/productos` - List all inventory products
- `GET /api/inventario/dia/:fecha` - Get inventory for specific date (YYYY-MM-DD)
- `POST /api/inventario/guardar` - Save daily inventory data
- `GET /api/inventario/historial` - Get sales history (last 30 days)

## Important Design Details

### Color Scheme
The application uses the original physical menu colors:
- **Primary Yellow**: #FFCC00 (backgrounds, buttons)
- **Primary Red**: #FF0000 (headers, text, accents)
- **Blue for Actions**: #0033FF (replaced green)
- **Light Gray**: #efefef (replaced standard gray)

### Menu Data Structure
Menu data is hardcoded in `src/index.tsx:156-252` with categories:
- Hamburguesas (30 items)
- Hot Dogs (13 items)
- Sincronizadas (5 items)
- Tortas (4 items)
- Burros (4 items)
- Papas (2 items)
- Bebidas (6 items)
- Ingredientes Extra (13 items with individual pricing)
- Verduras (3 items - no extra cost)
- Aderezos (4 items - no extra cost)

### Order Types
Two order types with different flows:
1. **Recoger (Pickup)**: Requires customer name only
2. **Domicilio (Delivery)**: Requires full address and zone selection
   - Zona Cercana: +$40
   - Zona Alejada: +$80

## Testing

Tests are located in `src/index.test.ts` using Node's built-in test runner with TypeScript via `tsx`.

## Cloudflare Configuration

- **wrangler.jsonc**: Cloudflare Workers configuration
- **D1 Database Binding**: `DB` bound to `george-burger-db`
- **Compatibility Date**: 2025-10-08
- **Node.js Compatibility**: Enabled via `nodejs_compat` flag

## Development Notes

- The app uses Vite for building with `@hono/vite-build` and `@hono/vite-dev-server`
- Static files are served from `public/` directory
- JSX/TSX is used for HTML templating on the server side
- Frontend uses TailwindCSS via CDN (not built into bundle)
- WhatsApp integration generates formatted messages with order details
