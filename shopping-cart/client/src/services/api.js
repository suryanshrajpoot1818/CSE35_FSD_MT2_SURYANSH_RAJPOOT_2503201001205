const API_BASE_URL = import.meta.env.DEV ? "http://localhost:5000" : "/api";

/**
 * Build a cached localhost image URL served by the Express backend.
 * Pass optional gallery index to fetch a specific photo from product.images.
 */
export function getProductImageUrl(productId, index) {
  const base = `${API_BASE_URL}/products/${encodeURIComponent(productId)}/image`;
  return index === undefined ? base : `${base}?index=${encodeURIComponent(index)}`;
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const config = {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  };

  let response;
  try {
    response = await fetch(url, config);
  } catch {
    throw new Error(
      `Unable to reach the Cartly API server at ${API_BASE_URL}. Please ensure the backend is running.`
    );
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  }

  if (!response.ok) {
    const message =
      data?.error ||
      data?.message ||
      `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

// ---------------------------------------------------------------------------
// Product APIs
// ---------------------------------------------------------------------------

/**
 * GET /products
 * Fetch all products from the Express backend.
 */
export async function fetchProducts() {
  return request("/products");
}

/**
 * GET /products/:id
 * Fetch detailed information for a single product by ID.
 */
export async function fetchProductById(id) {
  return request(`/products/${encodeURIComponent(id)}`);
}

/**
 * GET /products/search?q=<query>
 * Search products via the Express backend across title, description, category, and brand.
 */
export async function searchProducts(query) {
  const encodedQuery = encodeURIComponent(query.trim());
  return request(`/products/search?q=${encodedQuery}`);
}

// ---------------------------------------------------------------------------
// Cart APIs
// ---------------------------------------------------------------------------

/**
 * GET /cart
 * Retrieve all items currently in the cart.
 */
export async function fetchCart() {
  return request("/cart");
}

/**
 * GET /cart/summary
 * Retrieve total item count, subtotal, savings, and currency.
 */
export async function fetchCartSummary() {
  return request("/cart/summary");
}

/**
 * POST /cart
 * Add a product to the cart (or increment quantity if it already exists).
 */
export async function addToCart(productId, quantity = 1) {
  return request("/cart", {
    method: "POST",
    body: JSON.stringify({ productId, quantity }),
  });
}

/**
 * PUT /cart/:id
 * Update the quantity of an existing cart item.
 */
export async function updateCartItem(productId, quantity) {
  return request(`/cart/${encodeURIComponent(productId)}`, {
    method: "PUT",
    body: JSON.stringify({ quantity }),
  });
}

/**
 * DELETE /cart/:id
 * Remove a specific item from the cart.
 */
export async function removeCartItem(productId) {
  return request(`/cart/${encodeURIComponent(productId)}`, {
    method: "DELETE",
  });
}

/**
 * DELETE /cart/
 * Clear all items from the cart.
 */
export async function clearCart() {
  return request("/cart/", {
    method: "DELETE",
  });
}
