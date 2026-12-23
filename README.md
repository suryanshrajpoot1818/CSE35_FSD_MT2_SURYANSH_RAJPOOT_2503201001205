# Cartly — Full-Stack Shopping Cart Application (FSD MT2)

A responsive full-stack shopping cart web application built with **React + Vite** on the frontend and **Node.js + Express** on the backend, featuring a warm editorial design, VisionOS-inspired floating glass collection showcase, Apple-style opening reveal, instant in-memory backend caching (products and thumbnails), live search, wishlist micro-interactions, quick-view multi-photo gallery, and a sliding cart drawer.

## Folder Structure

```text
shopping-cart/
├── server/
│   ├── server.js
│   ├── package.json
│   └── .env.example
└── client/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── public/
    │   └── hero-bg.jpg
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── styles.css
        ├── services/
        │   └── api.js
        └── components/
            ├── Header.jsx
            ├── ProductCard.jsx
            └── CartPanel.jsx
```

## Architecture

- **React communicates strictly with Express** (`http://localhost:5000`). No direct DummyJSON requests occur in frontend code.
- **Express proxies & caches** product data from `https://dummyjson.com/products?limit=100` and caches product thumbnails in memory at `GET /products/:id/image`.
- **In-memory cart array** (`let cart = []`) handles all CRUD operations without a database dependency.

## REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/products` | Return all cached products |
| `GET` | `/products/search?q=<term>` | Search by title, description, category, and brand |
| `GET` | `/products/:id` | Return a single product by ID |
| `GET` | `/products/:id/image` | Serve cached product thumbnail (optional `?index=` for gallery) |
| `POST` | `/cart` | Add product `{ productId, quantity }` (increments if exists) |
| `GET` | `/cart` | Return all cart items with summary |
| `PUT` | `/cart/:id` | Update quantity `{ quantity }` of an existing cart item |
| `DELETE` | `/cart/:id` | Remove a single cart item |
| `DELETE` | `/cart/` | Clear the entire cart |
| `GET` | `/cart/summary` | Return total items, subtotal, savings, and currency |
| `GET` | `/health` | Server health and cache status |

## Run Locally

### 1. Start the Backend (`http://localhost:5000`)
```bash
cd shopping-cart/server
npm install
npm start
```

### 2. Start the Frontend (`http://localhost:5173`)
```bash
cd shopping-cart/client
npm install
npm run dev
```

## Screenshots

### Desktop Hero & VisionOS Spatial Glass Showcase
![Hero Spatial Showcase](./screenshots/01_hero_spatial_desktop.png)

### Product Catalog Grid & Quick View Hover
![Product Catalog](./screenshots/02_product_catalog_desktop.png)

### Floating Glassmorphic Bottom Cart Dock & Toast
![Floating Cart Dock](./screenshots/03_floating_cart_dock.png)

### Live Search Results (`laptop`)
![Search Results](./screenshots/04_search_laptops.png)

### Quick-View Product Detail Modal & Multi-Photo Gallery
![Product Quick-View Modal](./screenshots/05_product_quick_view_modal.png)

### Sliding Cart Drawer
![Cart Drawer Open](./screenshots/06_cart_drawer_open.png)

### Empty Cart State
![Empty Cart State](./screenshots/07_empty_cart_state.png)

### Mobile Responsive View (`390×844`)
<p align="center">
  <img src="./screenshots/08_mobile_view.png" alt="Mobile Responsive View" width="320" />
</p>
