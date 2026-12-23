const express = require("express");
const cors = require("cors");

const app = express();

// Configuration
const PORT = Number(process.env.PORT) || 5000;
const DUMMYJSON_URL =
  process.env.DUMMYJSON_URL || "https://dummyjson.com/products?limit=100";
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS) || 5 * 60 * 1000; // 5 minutes
const CURRENCY = process.env.CURRENCY || "USD";

// Middleware
app.use(cors());
app.use(express.json());

// In-memory state (product cache + shopping cart)
let productCache = {
  data: null,
  fetchedAt: 0,
  inFlightPromise: null,
};

let cart = [];

// In-memory image cache (product thumbnails ~7 KB each => ~700 KB for all 100)
const imageCache = new Map();
const inFlightImages = new Map();
const IMAGE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const IMAGE_FETCH_TIMEOUT_MS = 12000;
let isWarmingThumbnails = false;

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------

function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function parsePositiveInteger(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === "") {
    return null;
  }
  const num = Number(rawValue);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

function normalizeProduct(product) {
  const price = roundCurrency(product.price);
  const discountPercentage = Number(product.discountPercentage || 0);
  const originalPrice =
    discountPercentage > 0 && discountPercentage < 100
      ? roundCurrency(price / (1 - discountPercentage / 100))
      : price;

  return {
    id: product.id,
    title: product.title,
    description: product.description || "",
    category: product.category || "uncategorized",
    brand: product.brand || "Cartly Select",
    price,
    originalPrice,
    discountPercentage: roundCurrency(discountPercentage),
    rating: roundCurrency(product.rating || 0),
    stock: Number.isFinite(product.stock) ? product.stock : 0,
    thumbnail: product.thumbnail || "",
    images: Array.isArray(product.images) ? product.images : [],
    sku: product.sku || "",
    warrantyInformation: product.warrantyInformation || "",
    shippingInformation: product.shippingInformation || "",
    availabilityStatus: product.availabilityStatus || "In Stock",
  };
}

async function getProducts(forceRefresh = false) {
  const now = Date.now();
  const isCacheFresh =
    productCache.data !== null && now - productCache.fetchedAt < CACHE_TTL_MS;

  if (!forceRefresh && isCacheFresh) {
    return { products: productCache.data, cached: true };
  }

  // Deduplicate concurrent upstream requests on a cold/expired cache
  if (productCache.inFlightPromise) {
    const data = await productCache.inFlightPromise;
    return { products: data, cached: true };
  }

  productCache.inFlightPromise = (async () => {
    try {
      const response = await fetch(DUMMYJSON_URL, {
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        const err = new Error(
          `Upstream product API responded with status ${response.status}`
        );
        err.statusCode = 502;
        throw err;
      }

      const payload = await response.json();
      if (!payload || !Array.isArray(payload.products)) {
        const err = new Error("Upstream product API returned unexpected format");
        err.statusCode = 502;
        throw err;
      }

      const normalized = payload.products.map(normalizeProduct);
      productCache.data = normalized;
      productCache.fetchedAt = Date.now();
      return normalized;
    } catch (error) {
      // Fallback to stale cache if upstream temporarily fails
      if (productCache.data !== null) {
        console.warn(
          "[Cache] Upstream refresh failed, serving stale cache:",
          error.message
        );
        return productCache.data;
      }
      if (!error.statusCode) {
        error.statusCode = 502;
      }
      throw error;
    } finally {
      productCache.inFlightPromise = null;
    }
  })();

  const products = await productCache.inFlightPromise;
  return { products, cached: false };
}

function buildCartSummary() {
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = roundCurrency(
    cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  );
  const totalSavings = roundCurrency(
    cart.reduce((sum, item) => {
      const unitSaving = Math.max(0, (item.originalPrice || item.price) - item.price);
      return sum + unitSaving * item.quantity;
    }, 0)
  );

  return {
    totalItems,
    uniqueItems: cart.length,
    subtotal,
    totalSavings,
    currency: CURRENCY,
  };
}

function formatCartItem(item) {
  return {
    ...item,
    lineTotal: roundCurrency(item.price * item.quantity),
  };
}

async function fetchImageWithRetry(url, retries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "image/webp,image/*,*/*;q=0.8" },
      });
      clearTimeout(timer);

      if (!response.ok) {
        const err = new Error(`Image host responded with status ${response.status}`);
        err.statusCode = 502;
        throw err;
      }

      const contentType = response.headers.get("content-type") || "image/webp";
      const buffer = Buffer.from(await response.arrayBuffer());
      return { buffer, contentType, cachedAt: Date.now() };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
    }
  }
  const error = new Error(
    `Failed to fetch product image: ${lastError?.message || "timeout"}`
  );
  error.statusCode = 502;
  throw error;
}

async function getCachedImage(cacheKey, url) {
  const cached = imageCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < IMAGE_CACHE_TTL_MS) {
    return { ...cached, fromCache: true };
  }

  if (inFlightImages.has(cacheKey)) {
    const data = await inFlightImages.get(cacheKey);
    return { ...data, fromCache: true };
  }

  const promise = (async () => {
    try {
      const entry = await fetchImageWithRetry(url, 1);
      imageCache.set(cacheKey, entry);
      return entry;
    } catch (err) {
      // Serve stale image if available
      if (cached) return cached;
      throw err;
    } finally {
      inFlightImages.delete(cacheKey);
    }
  })();

  inFlightImages.set(cacheKey, promise);
  const result = await promise;
  return { ...result, fromCache: false };
}

async function warmThumbnailCache(products) {
  if (isWarmingThumbnails || !Array.isArray(products)) return;
  isWarmingThumbnails = true;
  const CONCURRENCY = 6;
  let cursor = 0;

  async function worker() {
    while (cursor < products.length) {
      const product = products[cursor++];
      if (!product?.thumbnail) continue;
      const key = `${product.id}:thumb`;
      if (imageCache.has(key)) continue;
      try {
        await getCachedImage(key, product.thumbnail);
      } catch {
        // Ignore individual warmup failures; on-demand request will retry
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    console.log(`Cached ${imageCache.size} product thumbnails in memory.`);
  } finally {
    isWarmingThumbnails = false;
  }
}

// ---------------------------------------------------------------------------
// Health Endpoint
// ---------------------------------------------------------------------------

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "Cartly API Server",
    cachedProducts: productCache.data ? productCache.data.length : 0,
    cartItems: cart.reduce((sum, item) => sum + item.quantity, 0),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// ---------------------------------------------------------------------------
// Product REST APIs
// IMPORTANT: /products/search MUST be declared before /products/:id
// ---------------------------------------------------------------------------

// 1. GET /products - Return all products
app.get("/products", async (req, res, next) => {
  try {
    const { products, cached } = await getProducts();
    res.status(200).json({
      total: products.length,
      cached,
      currency: CURRENCY,
      products,
    });
  } catch (error) {
    next(error);
  }
});

// 2. GET /products/search?q=phone - Search by title, description, category, brand
app.get("/products/search", async (req, res, next) => {
  try {
    const rawQuery = req.query.q;

    if (typeof rawQuery !== "string") {
      return res.status(400).json({
        error: "Search query parameter 'q' is required. Example: /products/search?q=phone",
      });
    }

    const query = rawQuery.trim().toLowerCase();
    const { products, cached } = await getProducts();

    if (!query) {
      return res.status(200).json({
        query: "",
        total: products.length,
        cached,
        products,
      });
    }

    const matches = products.filter((product) => {
      const haystack = [
        product.title,
        product.description,
        product.category,
        product.brand,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    res.status(200).json({
      query: rawQuery.trim(),
      total: matches.length,
      cached,
      products: matches,
    });
  } catch (error) {
    next(error);
  }
});

// GET /products/:id/image - Cached proxy for product thumbnail & gallery photos
// (accepts optional ?index=0..N; strictly resolves URLs from trusted product cache)
app.get("/products/:id/image", async (req, res, next) => {
  try {
    const productId = parsePositiveInteger(req.params.id);
    if (!productId) {
      return res.status(400).json({
        error: "Invalid product ID. Please provide a positive integer.",
      });
    }

    const { products } = await getProducts();
    const product = products.find((item) => item.id === productId);
    if (!product) {
      return res.status(404).json({
        error: `Product with ID ${productId} not found.`,
      });
    }

    let targetUrl = product.thumbnail;
    let cacheKey = `${productId}:thumb`;

    if (req.query.index !== undefined) {
      const idx = Number(req.query.index);
      if (
        !Number.isInteger(idx) ||
        idx < 0 ||
        !Array.isArray(product.images) ||
        idx >= product.images.length
      ) {
        return res.status(404).json({ error: "Requested image index not found." });
      }
      targetUrl = product.images[idx];
      cacheKey = `${productId}:img:${idx}`;
    }

    if (!targetUrl) {
      return res.status(404).json({ error: "No image available for this product." });
    }

    const { buffer, contentType, fromCache } = await getCachedImage(
      cacheKey,
      targetUrl
    );

    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=86400, immutable");
    res.set("X-Image-Cache", fromCache ? "HIT" : "MISS");
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
});

// 3. GET /products/:id - Return a single product by ID
app.get("/products/:id", async (req, res, next) => {
  try {
    const productId = parsePositiveInteger(req.params.id);
    if (!productId) {
      return res.status(400).json({
        error: "Invalid product ID. Please provide a positive integer.",
      });
    }

    const { products } = await getProducts();
    const product = products.find((item) => item.id === productId);

    if (!product) {
      return res.status(404).json({
        error: `Product with ID ${productId} not found.`,
      });
    }

    res.status(200).json(product);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------------------------
// Cart REST APIs
// IMPORTANT: /cart/summary MUST be declared before /cart/:id routes
// ---------------------------------------------------------------------------

// 9. GET /cart/summary - Return total number of items, subtotal, and currency
app.get("/cart/summary", (req, res) => {
  res.status(200).json(buildCartSummary());
});

// 5. GET /cart - Return all cart items
app.get("/cart", (req, res) => {
  const formattedItems = cart.map(formatCartItem);
  res.status(200).json({
    items: formattedItems,
    ...buildCartSummary(),
  });
});

// 4. POST /cart - Add a product to the cart (or increment quantity if it exists)
app.post("/cart", async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== "object") {
      return res.status(400).json({
        error: "Request body must be a valid JSON object containing productId and quantity.",
      });
    }

    const productId = parsePositiveInteger(req.body.productId);
    const quantity =
      req.body.quantity === undefined ? 1 : parsePositiveInteger(req.body.quantity);

    if (!productId) {
      return res.status(400).json({
        error: "Invalid 'productId'. Must be a positive integer.",
      });
    }

    if (!quantity) {
      return res.status(400).json({
        error: "Invalid 'quantity'. Must be a positive integer greater than 0.",
      });
    }

    const { products } = await getProducts();
    const product = products.find((item) => item.id === productId);

    if (!product) {
      return res.status(404).json({
        error: `Product with ID ${productId} does not exist.`,
      });
    }

    const existingIndex = cart.findIndex((item) => item.productId === productId);

    if (existingIndex !== -1) {
      const nextQuantity = cart[existingIndex].quantity + quantity;
      if (product.stock > 0 && nextQuantity > product.stock) {
        return res.status(400).json({
          error: `Only ${product.stock} unit(s) of "${product.title}" are available in stock.`,
        });
      }

      cart[existingIndex].quantity = nextQuantity;
      const updatedItem = formatCartItem(cart[existingIndex]);

      return res.status(200).json({
        message: `Updated "${product.title}" quantity in cart.`,
        item: updatedItem,
        items: cart.map(formatCartItem),
        summary: buildCartSummary(),
      });
    }

    if (product.stock > 0 && quantity > product.stock) {
      return res.status(400).json({
        error: `Only ${product.stock} unit(s) of "${product.title}" are available in stock.`,
      });
    }

    const newItem = {
      id: product.id,
      productId: product.id,
      title: product.title,
      category: product.category,
      brand: product.brand,
      price: product.price,
      originalPrice: product.originalPrice,
      discountPercentage: product.discountPercentage,
      thumbnail: product.thumbnail,
      stock: product.stock,
      quantity,
    };

    cart.push(newItem);

    res.status(201).json({
      message: `Added "${product.title}" to cart.`,
      item: formatCartItem(newItem),
      items: cart.map(formatCartItem),
      summary: buildCartSummary(),
    });
  } catch (error) {
    next(error);
  }
});

// 6. PUT /cart/:id - Update quantity of an existing cart item
app.put("/cart/:id", (req, res) => {
  const productId = parsePositiveInteger(req.params.id);
  if (!productId) {
    return res.status(400).json({
      error: "Invalid cart item ID. Must be a positive integer.",
    });
  }

  if (!req.body || typeof req.body !== "object") {
    return res.status(400).json({
      error: "Request body must be a valid JSON object containing quantity.",
    });
  }

  const quantity = parsePositiveInteger(req.body.quantity);
  if (!quantity) {
    return res.status(400).json({
      error: "Invalid 'quantity'. Must be a positive integer greater than 0.",
    });
  }

  const itemIndex = cart.findIndex((item) => item.productId === productId);
  if (itemIndex === -1) {
    return res.status(404).json({
      error: `Cart item with product ID ${productId} not found.`,
    });
  }

  const targetItem = cart[itemIndex];
  if (targetItem.stock > 0 && quantity > targetItem.stock) {
    return res.status(400).json({
      error: `Only ${targetItem.stock} unit(s) of "${targetItem.title}" are available in stock.`,
    });
  }

  targetItem.quantity = quantity;

  res.status(200).json({
    message: `Updated "${targetItem.title}" quantity to ${quantity}.`,
    item: formatCartItem(targetItem),
    items: cart.map(formatCartItem),
    summary: buildCartSummary(),
  });
});

// 7. DELETE /cart/:id - Remove a particular cart item
app.delete("/cart/:id", (req, res) => {
  const productId = parsePositiveInteger(req.params.id);
  if (!productId) {
    return res.status(400).json({
      error: "Invalid cart item ID. Must be a positive integer.",
    });
  }

  const itemIndex = cart.findIndex((item) => item.productId === productId);
  if (itemIndex === -1) {
    return res.status(404).json({
      error: `Cart item with product ID ${productId} not found.`,
    });
  }

  const [removedItem] = cart.splice(itemIndex, 1);

  res.status(200).json({
    message: `Removed "${removedItem.title}" from cart.`,
    removedItem: formatCartItem(removedItem),
    items: cart.map(formatCartItem),
    summary: buildCartSummary(),
  });
});

// 8. DELETE /cart/ - Clear the entire cart (matches both /cart and /cart/)
app.delete("/cart", (req, res) => {
  const clearedCount = cart.length;
  cart = [];

  res.status(200).json({
    message:
      clearedCount > 0
        ? `Cleared ${clearedCount} item(s) from cart.`
        : "Cart is already empty.",
    items: [],
    summary: buildCartSummary(),
  });
});

// ---------------------------------------------------------------------------
// 404 & Error Handling Middleware
// ---------------------------------------------------------------------------

app.use((req, res) => {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
  });
});

app.use((err, req, res, _next) => {
  // Handle invalid JSON body syntax errors from express.json()
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      error: "Malformed JSON payload in request body.",
    });
  }

  const statusCode = err.statusCode || 500;
  console.error(`[Error ${statusCode}]`, err.message);

  res.status(statusCode).json({
    error:
      statusCode === 502
        ? "Failed to fetch product data from the upstream catalog service."
        : "Internal server error. Please try again later.",
    details: err.message,
  });
});

// Export Express app for serverless platforms (Vercel Functions / Services)
module.exports = app;

// Start standalone HTTP server when executed directly (local development)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Cartly API server running at http://localhost:${PORT}`);
    // Warm up the product + thumbnail caches in the background (non-blocking)
    getProducts()
      .then(({ products }) => {
        console.log(`Cached ${products.length} products from DummyJSON.`);
        warmThumbnailCache(products);
      })
      .catch((err) => {
        console.warn("Initial product cache warmup skipped:", err.message);
      });
  });
}
