import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Heart,
  ImageOff,
  Loader2,
  Minus,
  PackageOpen,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Truck,
  X,
} from "lucide-react";
import Header from "./components/Header.jsx";
import ProductCard from "./components/ProductCard.jsx";
import CartPanel from "./components/CartPanel.jsx";
import {
  addToCart,
  clearCart,
  fetchCart,
  fetchCartSummary,
  fetchProductById,
  fetchProducts,
  getProductImageUrl,
  removeCartItem,
  searchProducts,
  updateCartItem,
} from "./services/api.js";

function formatPrice(value, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCategoryLabel(category) {
  if (category === "all") return "All Goods";
  return category
    .replace(/-/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const DEFAULT_SUMMARY = {
  totalItems: 0,
  uniqueItems: 0,
  subtotal: 0,
  totalSavings: 0,
  currency: "USD",
};

function App() {
  // Catalog state
  const [products, setProducts] = useState([]);
  const [allCategories, setAllCategories] = useState(["all"]);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState("featured");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearchTerm, setActiveSearchTerm] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  // Cart state (synced exclusively with Express backend)
  const [cartItems, setCartItems] = useState([]);
  const [cartSummary, setCartSummary] = useState(DEFAULT_SUMMARY);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [addingIds, setAddingIds] = useState([]);
  const [justAddedIds, setJustAddedIds] = useState([]);
  const [busyCartIds, setBusyCartIds] = useState([]);
  const [isClearingCart, setIsClearingCart] = useState(false);
  const [isBadgeAnimating, setIsBadgeAnimating] = useState(false);

  // Quick-view product modal state (uses GET /products/:id)
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modalQty, setModalQty] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [modalImgLoaded, setModalImgLoaded] = useState(false);
  const [modalImgFailed, setModalImgFailed] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Wishlist state (smooth heart micro-interaction + quick filter)
  const [wishlistIds, setWishlistIds] = useState([]);
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);

  // Apple-style opening entry animation (plays smoothly once on load)
  const [introPhase, setIntroPhase] = useState(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return "done";
    }
    return "playing";
  });

  useEffect(() => {
    if (introPhase === "done") return;
    const exitTimer = setTimeout(() => setIntroPhase("exiting"), 950);
    const doneTimer = setTimeout(() => setIntroPhase("done"), 1650);
    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  // Notification toast state
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const isFirstSearchRun = useRef(true);
  const searchRequestIdRef = useRef(0);
  const heroRef = useRef(null);
  const catalogRef = useRef(null);

  const showToast = (message, type = "success", action = null) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, type, action, id: Date.now() });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Pulse cart count badge on additions
  const triggerBadgePop = () => {
    setIsBadgeAnimating(false);
    requestAnimationFrame(() => {
      setIsBadgeAnimating(true);
      setTimeout(() => setIsBadgeAnimating(false), 380);
    });
  };

  // Sync cart items + summary from Express backend
  const refreshCartSummary = async () => {
    const summaryData = await fetchCartSummary();
    setCartSummary(summaryData);
  };

  const loadCart = async () => {
    try {
      const [cartData, summaryData] = await Promise.all([
        fetchCart(),
        fetchCartSummary(),
      ]);
      setCartItems(cartData.items || []);
      setCartSummary(summaryData);
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  // Load full product catalog from Express backend
  const loadProducts = async () => {
    setLoadingProducts(true);
    setCatalogError("");
    try {
      const data = await fetchProducts();
      const list = data.products || [];
      setProducts(list);
      setActiveSearchTerm("");

      const uniqueCategories = Array.from(
        new Set(list.map((item) => item.category).filter(Boolean))
      ).sort();
      setAllCategories(["all", ...uniqueCategories]);
    } catch (error) {
      setCatalogError(error.message);
    } finally {
      setLoadingProducts(false);
    }
  };

  // Execute search via Express GET /products/search?q=...
  const executeSearch = async (query) => {
    const trimmed = query.trim();
    const requestId = ++searchRequestIdRef.current;

    if (!trimmed) {
      setActiveSearchTerm("");
      setLoadingProducts(true);
      setCatalogError("");
      try {
        const data = await fetchProducts();
        if (requestId !== searchRequestIdRef.current) return;
        const list = data.products || [];
        setProducts(list);
        const uniqueCategories = Array.from(
          new Set(list.map((item) => item.category).filter(Boolean))
        ).sort();
        setAllCategories(["all", ...uniqueCategories]);
      } catch (error) {
        if (requestId !== searchRequestIdRef.current) return;
        setCatalogError(error.message);
      } finally {
        if (requestId === searchRequestIdRef.current) {
          setLoadingProducts(false);
        }
      }
      return;
    }

    setLoadingProducts(true);
    setCatalogError("");
    try {
      const data = await searchProducts(trimmed);
      if (requestId !== searchRequestIdRef.current) return;
      setProducts(data.products || []);
      setActiveSearchTerm(trimmed);
      setSelectedCategory("all");
    } catch (error) {
      if (requestId !== searchRequestIdRef.current) return;
      setCatalogError(error.message);
    } finally {
      if (requestId === searchRequestIdRef.current) {
        setLoadingProducts(false);
      }
    }
  };

  // Initial fetch on mount
  useEffect(() => {
    loadProducts();
    loadCart();
  }, []);

  // Debounced live search when typing
  useEffect(() => {
    if (isFirstSearchRun.current) {
      isFirstSearchRun.current = false;
      return;
    }

    const timer = setTimeout(() => {
      executeSearch(searchQuery);
    }, 320);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Start with the already-cached thumbnail (instant open!), then additional angles
  const modalGallery = useMemo(() => {
    if (!selectedProduct) return [];
    const list = [];
    if (selectedProduct.thumbnail) {
      list.push(getProductImageUrl(selectedProduct.id));
    }
    if (Array.isArray(selectedProduct.images)) {
      selectedProduct.images.forEach((_, idx) => {
        if (idx === 0 && list.length > 0) return;
        list.push(getProductImageUrl(selectedProduct.id, idx));
      });
    }
    return list;
  }, [selectedProduct]);

  const activeModalImage = modalGallery[activeImageIndex] || modalGallery[0] || "";

  // Show subtle scroll-to-top button after scrolling down
  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 520);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close drawer / modal on Escape, navigate modal gallery with Arrow keys
  useEffect(() => {
    const isOverlayOpen = isCartOpen || Boolean(selectedProduct) || loadingDetail;
    document.body.style.overflow = isOverlayOpen ? "hidden" : "";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (selectedProduct || loadingDetail) {
          setSelectedProduct(null);
          setDetailError("");
        } else if (isCartOpen) {
          setIsCartOpen(false);
        }
      } else if (selectedProduct && modalGallery.length > 1) {
        if (event.key === "ArrowRight") {
          setModalImgLoaded(false);
          setModalImgFailed(false);
          setActiveImageIndex((idx) => (idx + 1) % modalGallery.length);
        } else if (event.key === "ArrowLeft") {
          setModalImgLoaded(false);
          setModalImgFailed(false);
          setActiveImageIndex(
            (idx) => (idx - 1 + modalGallery.length) % modalGallery.length
          );
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCartOpen, selectedProduct, loadingDetail, modalGallery.length]);

  // Map productId -> quantity in cart for fast O(1) lookup in ProductCard
  const cartQtyMap = useMemo(() => {
    const map = {};
    for (const item of cartItems) {
      map[item.productId] = item.quantity;
    }
    return map;
  }, [cartItems]);

  // Build 4 dynamic spatial glass collection cards from real backend products
  const spatialCollections = useMemo(() => {
    if (!products.length) return [];
    const counts = new Map();
    const firstProductByCat = new Map();

    for (const p of products) {
      if (!p.category) continue;
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
      if (!firstProductByCat.has(p.category)) {
        firstProductByCat.set(p.category, p);
      }
    }

    const preferred = [
      "beauty",
      "fragrances",
      "mens-watches",
      "laptops",
      "furniture",
      "mobile-accessories",
      "home-decoration",
    ];
    const picked = [];
    for (const cat of preferred) {
      if (firstProductByCat.has(cat)) picked.push(cat);
      if (picked.length === 4) break;
    }
    if (picked.length < 4) {
      for (const cat of firstProductByCat.keys()) {
        if (!picked.includes(cat)) picked.push(cat);
        if (picked.length === 4) break;
      }
    }

    return picked.map((category) => {
      const sample = firstProductByCat.get(category);
      return {
        category,
        label: formatCategoryLabel(category),
        count: counts.get(category) || 0,
        imageUrl: getProductImageUrl(sample.id),
      };
    });
  }, [products]);

  // Smooth 60fps mouse parallax on hero without triggering React re-renders
  const handleHeroMouseMove = (event) => {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty("--mx", x.toFixed(3));
    el.style.setProperty("--my", y.toFixed(3));
  };

  const handleHeroMouseLeave = () => {
    const el = heroRef.current;
    if (!el) return;
    el.style.setProperty("--mx", "0");
    el.style.setProperty("--my", "0");
  };

  const handleSelectCollection = (category) => {
    setShowWishlistOnly(false);
    setSelectedCategory(category);
    if (catalogRef.current) {
      catalogRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Toggle product wishlist heart with instant feedback
  const handleToggleWishlist = (productId) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      if (exists) {
        showToast("Removed from wishlist.");
        return prev.filter((id) => id !== productId);
      }
      showToast("Saved to your wishlist.");
      return [...prev, productId];
    });
  };

  // Derived filtered + sorted products list
  const visibleProducts = useMemo(() => {
    let list = products;
    if (showWishlistOnly) {
      list = list.filter((product) => wishlistIds.includes(product.id));
    } else if (selectedCategory !== "all") {
      list = list.filter((product) => product.category === selectedCategory);
    }

    const sorted = [...list];
    switch (sortBy) {
      case "price-asc":
        sorted.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        sorted.sort((a, b) => b.price - a.price);
        break;
      case "rating-desc":
        sorted.sort((a, b) => b.rating - a.rating);
        break;
      case "discount-desc":
        sorted.sort((a, b) => b.discountPercentage - a.discountPercentage);
        break;
      default:
        break;
    }
    return sorted;
  }, [products, selectedCategory, sortBy, showWishlistOnly, wishlistIds]);

  // Quick-view product details (uses GET /products/:id)
  const handleSelectProduct = async (productId) => {
    setLoadingDetail(true);
    setDetailError("");
    setModalQty(1);
    setActiveImageIndex(0);
    setModalImgLoaded(false);
    setModalImgFailed(false);
    setSelectedProduct(null);

    try {
      const product = await fetchProductById(productId);
      setSelectedProduct(product);
    } catch (error) {
      setDetailError(error.message);
      showToast(error.message, "error");
    } finally {
      setLoadingDetail(false);
    }
  };

  const selectModalImage = (nextIndex) => {
    if (nextIndex === activeImageIndex) return;
    setModalImgLoaded(false);
    setModalImgFailed(false);
    setActiveImageIndex(nextIndex);
  };

  const closeProductModal = () => {
    setSelectedProduct(null);
    setDetailError("");
    setLoadingDetail(false);
  };

  // Cart CRUD Handlers
  const handleAddToCart = async (productId, quantity = 1) => {
    if (addingIds.includes(productId)) return;

    setAddingIds((prev) => [...prev, productId]);
    try {
      const response = await addToCart(productId, quantity);
      setCartItems(response.items || []);
      await refreshCartSummary();
      triggerBadgePop();
      showToast(response.message || "Added to bag.", "success", {
        label: "View bag",
        onClick: () => {
          setToast(null);
          setIsCartOpen(true);
        },
      });

      setJustAddedIds((prev) =>
        prev.includes(productId) ? prev : [...prev, productId]
      );
      setTimeout(() => {
        setJustAddedIds((prev) => prev.filter((id) => id !== productId));
      }, 1400);
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setAddingIds((prev) => prev.filter((id) => id !== productId));
    }
  };

  const handleUpdateQuantity = async (productId, newQuantity) => {
    if (busyCartIds.includes(productId)) return;

    setBusyCartIds((prev) => [...prev, productId]);
    try {
      const response = await updateCartItem(productId, newQuantity);
      setCartItems(response.items || []);
      await refreshCartSummary();
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusyCartIds((prev) => prev.filter((id) => id !== productId));
    }
  };

  const handleRemoveItem = async (productId) => {
    if (busyCartIds.includes(productId)) return;

    setBusyCartIds((prev) => [...prev, productId]);
    try {
      const response = await removeCartItem(productId);
      setCartItems(response.items || []);
      await refreshCartSummary();
      showToast(response.message || "Removed item from bag.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusyCartIds((prev) => prev.filter((id) => id !== productId));
    }
  };

  const handleClearCart = async () => {
    setIsClearingCart(true);
    try {
      const response = await clearCart();
      setCartItems(response.items || []);
      await refreshCartSummary();
      showToast(response.message || "Your bag has been cleared.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setIsClearingCart(false);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setShowWishlistOnly(false);
  };

  const handleLogoClick = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setShowWishlistOnly(false);
    setSortBy("featured");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const currency = cartSummary?.currency || "USD";

  return (
    <div className="app-shell">
      {/* Apple-Style Opening Entry Curtain */}
      {introPhase !== "done" && (
        <div
          className={`apple-intro ${introPhase === "exiting" ? "is-exiting" : ""}`}
          aria-hidden="true"
        >
          <div className="apple-intro-glow" />
          <div className="apple-intro-inner">
            <div className="apple-intro-wordmark">
              <span className="apple-intro-dot" />
              <span>CARTLY</span>
              <span className="apple-intro-period">.</span>
            </div>
            <p className="apple-intro-tagline">Curated everyday goods.</p>
            <div className="apple-intro-line">
              <span className="apple-intro-line-fill" />
            </div>
          </div>
        </div>
      )}

      {/* Sticky Header */}
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={executeSearch}
        onClearSearch={handleClearSearch}
        cartCount={cartSummary?.totalItems ?? 0}
        onOpenCart={() => setIsCartOpen(true)}
        onLogoClick={handleLogoClick}
        isBadgeAnimating={isBadgeAnimating}
      />

      <main className="main-content">
        {/* VisionOS Spatial Editorial Hero Showcase */}
        <section
          ref={heroRef}
          className="hero-section spatial-hero"
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={handleHeroMouseLeave}
        >
          <div className="hero-bg-layer" aria-hidden="true" />
          <div className="hero-scrim" aria-hidden="true" />
          <div className="hero-cursor-glow" aria-hidden="true" />

          <div className="container hero-spatial-inner">
            <div className="hero-copy">
              <span className="hero-eyebrow spatial-eyebrow">
                <span className="eyebrow-dot" aria-hidden="true" />
                Curated Collection · 2026 Edit
              </span>
              <h1 className="hero-title spatial-title">
                <span className="hero-line-mask">
                  <span className="hero-line-inner">Thoughtful goods,</span>
                </span>
                <span className="hero-line-mask">
                  <span className="hero-line-inner hero-line-delay">
                    <em>effortlessly</em> chosen.
                  </span>
                </span>
              </h1>
              <p className="hero-subtitle spatial-subtitle">
                Everyday essentials across tech, home, fragrance, and beauty —
                served instantly through our dedicated Cartly catalog API.
              </p>

              <div className="hero-stat-card spatial-stat-card" aria-label="Catalog summary">
                <div className="stat-item">
                  <span className="stat-value">
                    {loadingProducts ? "—" : products.length}
                  </span>
                  <span className="stat-label">
                    {activeSearchTerm ? "Matches" : "Products"}
                  </span>
                </div>
                <div className="stat-divider" aria-hidden="true" />
                <div className="stat-item">
                  <span className="stat-value">{cartSummary?.totalItems ?? 0}</span>
                  <span className="stat-label">In Bag</span>
                </div>
                <div className="stat-divider" aria-hidden="true" />
                <div className="stat-item">
                  <span className="stat-value stat-accent">
                    {formatPrice(cartSummary?.subtotal ?? 0, currency)}
                  </span>
                  <span className="stat-label">Subtotal</span>
                </div>
              </div>
            </div>

            {/* Apple VisionOS-Style Floating Glass Category Showcase */}
            <div
              className="spatial-glass-stage"
              aria-label="Featured collections"
            >
              <div className="spatial-stage-tilt">
                {spatialCollections.map((collection, idx) => (
                  <button
                    key={collection.category}
                    type="button"
                    className={`spatial-tile spatial-tile-${idx + 1} ${
                      !showWishlistOnly && selectedCategory === collection.category
                        ? "is-active"
                        : ""
                    }`}
                    onClick={() => handleSelectCollection(collection.category)}
                    aria-label={`Browse ${collection.label} (${collection.count} items)`}
                  >
                    <span className="spatial-tile-arrow" aria-hidden="true">
                      <ArrowUpRight size={15} strokeWidth={2.2} />
                    </span>
                    <div className="spatial-tile-media">
                      <img
                        src={collection.imageUrl}
                        alt=""
                        width={96}
                        height={96}
                        decoding="async"
                      />
                    </div>
                    <div className="spatial-tile-copy">
                      <span className="spatial-tile-title">{collection.label}</span>
                      <span className="spatial-tile-count">
                        {collection.count} items
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Scroll-Pinned Frosted Controls Bar: Categories + Wishlist + Sort */}
        <section
          ref={catalogRef}
          className="controls-section"
          aria-label="Catalog filters"
        >
          <div className="container controls-inner">
            <div className="category-scroll" role="tablist" aria-label="Filter by category">
              {allCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={!showWishlistOnly && selectedCategory === category}
                  className={`category-chip ${
                    !showWishlistOnly && selectedCategory === category
                      ? "is-active"
                      : ""
                  }`}
                  onClick={() => {
                    setShowWishlistOnly(false);
                    setSelectedCategory(category);
                  }}
                >
                  {formatCategoryLabel(category)}
                  {!showWishlistOnly &&
                    selectedCategory === category &&
                    category !== "all" && (
                      <span
                        className="chip-clear-x"
                        aria-hidden="true"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedCategory("all");
                        }}
                      >
                        <X size={12} strokeWidth={2.5} />
                      </span>
                    )}
                </button>
              ))}
            </div>

            <div className="controls-right">
              <button
                type="button"
                className={`wishlist-filter-pill ${
                  showWishlistOnly ? "is-active" : ""
                }`}
                onClick={() => setShowWishlistOnly((prev) => !prev)}
                aria-pressed={showWishlistOnly}
              >
                <Heart
                  size={14}
                  strokeWidth={2}
                  fill={showWishlistOnly ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <span>Saved</span>
                {wishlistIds.length > 0 && (
                  <span className="wishlist-count">{wishlistIds.length}</span>
                )}
              </button>

              <div className="sort-control">
                <ArrowUpDown size={14} strokeWidth={2} aria-hidden="true" />
                <label htmlFor="sort-select" className="sr-only">
                  Sort products
                </label>
                <select
                  id="sort-select"
                  className="sort-select"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                >
                  <option value="featured">Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="rating-desc">Top Rated</option>
                  <option value="discount-desc">Biggest Discount</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* Results Context Line */}
        <section className="catalog-section">
          <div className="container">
            {activeSearchTerm && !loadingProducts && !catalogError && (
              <div className="search-context-bar">
                <p>
                  Showing <strong>{visibleProducts.length}</strong> result
                  {visibleProducts.length === 1 ? "" : "s"} for{" "}
                  <span className="search-pill">"{activeSearchTerm}"</span>
                </p>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={handleClearSearch}
                >
                  Clear search
                </button>
              </div>
            )}

            {/* Error State */}
            {catalogError && !loadingProducts && (
              <div className="state-card error-card" role="alert">
                <AlertCircle size={32} strokeWidth={1.6} aria-hidden="true" />
                <h2>Could not load products</h2>
                <p>{catalogError}</p>
                <button
                  type="button"
                  className="btn-primary-dark"
                  onClick={() =>
                    activeSearchTerm
                      ? executeSearch(activeSearchTerm)
                      : loadProducts()
                  }
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Try Again</span>
                </button>
              </div>
            )}

            {/* Loading Skeleton Grid */}
            {loadingProducts && (
              <div className="product-grid" aria-busy="true" aria-label="Loading products">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div className="skeleton-card" key={index}>
                    <div className="skeleton-media shimmer" />
                    <div className="skeleton-body">
                      <div className="skeleton-line short shimmer" />
                      <div className="skeleton-line long shimmer" />
                      <div className="skeleton-line medium shimmer" />
                      <div className="skeleton-btn shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Empty Search / Filter State */}
            {!loadingProducts && !catalogError && visibleProducts.length === 0 && (
              <div className="state-card empty-catalog-card">
                <PackageOpen size={36} strokeWidth={1.5} aria-hidden="true" />
                <h2>
                  {showWishlistOnly
                    ? "No saved items yet"
                    : "No matching products found"}
                </h2>
                <p>
                  {showWishlistOnly
                    ? "Tap the heart icon on any product to save your favorites here for quick access."
                    : activeSearchTerm
                      ? `We couldn't find any products matching "${activeSearchTerm}". Try a different keyword or category.`
                      : "There are no products available in this category right now."}
                </p>
                <button
                  type="button"
                  className="btn-primary-dark"
                  onClick={handleClearSearch}
                >
                  <span>View All Products</span>
                </button>
              </div>
            )}

            {/* Product Grid (kept mounted across filter/sort to reuse cached images) */}
            {!loadingProducts && !catalogError && visibleProducts.length > 0 && (
              <div className="product-grid">
                {visibleProducts.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    index={index}
                    currency={currency}
                    inCartQty={cartQtyMap[product.id] || 0}
                    isAdding={addingIds.includes(product.id)}
                    justAdded={justAddedIds.includes(product.id)}
                    isWishlisted={wishlistIds.includes(product.id)}
                    onToggleWishlist={handleToggleWishlist}
                    onAddToCart={handleAddToCart}
                    onSelectProduct={handleSelectProduct}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <span className="brand-text footer-logo">
              CARTLY<span className="brand-dot">.</span>
            </span>
            <p className="footer-note">
              Full-stack shopping cart built with React, Vite, Node.js & Express.
            </p>
          </div>
          <div className="footer-links">
            <span>
              {import.meta.env.DEV
                ? "API Connected: localhost:5000"
                : "API Connected: /api"}
            </span>
            <span aria-hidden="true">·</span>
            <span>MT2 Practical Project</span>
          </div>
        </div>
      </footer>

      {/* Quick-View Product Detail Modal (fetches GET /products/:id) */}
      {(loadingDetail || selectedProduct || detailError) && (
        <div
          className="modal-backdrop"
          onClick={closeProductModal}
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct ? selectedProduct.title : "Product details"}
        >
          <div
            className="product-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close-btn icon-close-btn"
              onClick={closeProductModal}
              aria-label="Close product details"
            >
              <X size={20} strokeWidth={1.8} />
            </button>

            {loadingDetail && (
              <div className="modal-loading">
                <Loader2 size={28} className="spin" />
                <p>Loading product details...</p>
              </div>
            )}

            {!loadingDetail && detailError && (
              <div className="modal-loading">
                <AlertCircle size={28} />
                <p>{detailError}</p>
              </div>
            )}

            {!loadingDetail && selectedProduct && (
              <div className="modal-grid">
                <div className="modal-media-column">
                  <div className="modal-media">
                    {/* Oversized subtle watermark inspired by editorial product showcases */}
                    <span className="modal-watermark" aria-hidden="true">
                      {String(selectedProduct.id).padStart(3, "0")}
                    </span>

                    {!modalImgLoaded && !modalImgFailed && (
                      <div className="media-skeleton" aria-hidden="true" />
                    )}

                    {modalImgFailed || !activeModalImage ? (
                      <div className="media-fallback">
                        <ImageOff size={32} strokeWidth={1.4} />
                        <span>Image unavailable</span>
                      </div>
                    ) : (
                      <img
                        key={activeModalImage}
                        src={activeModalImage}
                        alt={`${selectedProduct.title} — photo ${activeImageIndex + 1}`}
                        className={`modal-image ${modalImgLoaded ? "is-loaded" : ""}`}
                        decoding="async"
                        onLoad={() => setModalImgLoaded(true)}
                        onError={() => {
                          setModalImgFailed(true);
                          setModalImgLoaded(true);
                        }}
                      />
                    )}

                    {selectedProduct.discountPercentage >= 1 && (
                      <span className="discount-badge modal-discount">
                        -{Math.round(selectedProduct.discountPercentage)}% OFF
                      </span>
                    )}

                    <button
                      type="button"
                      className={`modal-wishlist-btn ${
                        wishlistIds.includes(selectedProduct.id) ? "is-liked" : ""
                      }`}
                      onClick={() => handleToggleWishlist(selectedProduct.id)}
                      aria-label={
                        wishlistIds.includes(selectedProduct.id)
                          ? "Remove from wishlist"
                          : "Save to wishlist"
                      }
                      aria-pressed={wishlistIds.includes(selectedProduct.id)}
                    >
                      <Heart
                        size={17}
                        strokeWidth={2}
                        fill={
                          wishlistIds.includes(selectedProduct.id)
                            ? "currentColor"
                            : "none"
                        }
                      />
                    </button>

                    {modalGallery.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="gallery-nav-btn gallery-prev"
                          onClick={() =>
                            selectModalImage(
                              (activeImageIndex - 1 + modalGallery.length) %
                                modalGallery.length
                            )
                          }
                          aria-label="Previous product photo"
                        >
                          <ChevronLeft size={18} strokeWidth={2.2} />
                        </button>
                        <button
                          type="button"
                          className="gallery-nav-btn gallery-next"
                          onClick={() =>
                            selectModalImage(
                              (activeImageIndex + 1) % modalGallery.length
                            )
                          }
                          aria-label="Next product photo"
                        >
                          <ChevronRight size={18} strokeWidth={2.2} />
                        </button>
                        <span className="gallery-counter">
                          {activeImageIndex + 1} / {modalGallery.length}
                        </span>
                      </>
                    )}

                    {/* Floating frosted-glass info pill anchored over product photo */}
                    <div className="modal-glass-pill">
                      <img
                        src={getProductImageUrl(selectedProduct.id)}
                        alt=""
                        className="glass-pill-thumb"
                      />
                      <div className="glass-pill-copy">
                        <span className="glass-pill-eyebrow">Shown</span>
                        <span className="glass-pill-value">
                          {selectedProduct.brand} ·{" "}
                          {formatCategoryLabel(selectedProduct.category)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="glass-pill-add"
                        disabled={
                          selectedProduct.stock === 0 ||
                          addingIds.includes(selectedProduct.id)
                        }
                        onClick={() => handleAddToCart(selectedProduct.id, 1)}
                        aria-label="Quick add 1 to bag"
                        title="Quick add 1"
                      >
                        <Plus size={14} strokeWidth={2.6} />
                      </button>
                    </div>
                  </div>

                  {modalGallery.length > 1 && (
                    <div className="modal-thumbs" role="tablist" aria-label="Product photos">
                      {modalGallery.map((url, idx) => (
                        <button
                          key={url}
                          type="button"
                          role="tab"
                          aria-selected={idx === activeImageIndex}
                          className={`modal-thumb-btn ${
                            idx === activeImageIndex ? "is-active" : ""
                          }`}
                          onClick={() => selectModalImage(idx)}
                          aria-label={`Show photo ${idx + 1}`}
                        >
                          <img
                            src={url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="modal-info">
                  <div className="modal-meta">
                    <span className="product-category">
                      {formatCategoryLabel(selectedProduct.category)}
                    </span>
                    <span className="meta-sep">·</span>
                    <span className="modal-brand">{selectedProduct.brand}</span>
                  </div>

                  <h2 className="modal-title">{selectedProduct.title}</h2>

                  <div className="modal-rating-row">
                    <span className="product-rating">
                      <Star size={14} fill="currentColor" strokeWidth={1.5} />
                      {Number(selectedProduct.rating).toFixed(1)}
                    </span>
                    <span
                      className={`modal-stock-label ${
                        selectedProduct.stock > 5 ? "in-stock" : "low-stock"
                      }`}
                    >
                      {selectedProduct.stock > 0
                        ? `${selectedProduct.stock} in stock`
                        : "Out of stock"}
                    </span>
                  </div>

                  <div className="modal-price-row">
                    <span className="modal-price">
                      {formatPrice(selectedProduct.price, currency)}
                    </span>
                    {selectedProduct.originalPrice > selectedProduct.price && (
                      <span className="product-original-price">
                        {formatPrice(selectedProduct.originalPrice, currency)}
                      </span>
                    )}
                  </div>

                  <p className="modal-description">
                    {selectedProduct.description}
                  </p>

                  <div className="modal-perks">
                    {selectedProduct.shippingInformation && (
                      <div className="perk-item">
                        <Truck size={15} strokeWidth={1.8} />
                        <span>{selectedProduct.shippingInformation}</span>
                      </div>
                    )}
                    {selectedProduct.warrantyInformation && (
                      <div className="perk-item">
                        <ShieldCheck size={15} strokeWidth={1.8} />
                        <span>{selectedProduct.warrantyInformation}</span>
                      </div>
                    )}
                  </div>

                  <div className="modal-actions">
                    <div className="qty-stepper modal-stepper">
                      <button
                        type="button"
                        className="qty-btn"
                        onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                        disabled={modalQty <= 1}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={14} strokeWidth={2.2} />
                      </button>
                      <span className="qty-value">{modalQty}</span>
                      <button
                        type="button"
                        className="qty-btn"
                        onClick={() =>
                          setModalQty((q) =>
                            Math.min(
                              Math.max(
                                1,
                                (selectedProduct.stock || 99) -
                                  (cartQtyMap[selectedProduct.id] || 0)
                              ),
                              q + 1
                            )
                          )
                        }
                        aria-label="Increase quantity"
                      >
                        <Plus size={14} strokeWidth={2.2} />
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn-primary-lime modal-add-btn swipe-cta-btn"
                      disabled={
                        selectedProduct.stock === 0 ||
                        addingIds.includes(selectedProduct.id)
                      }
                      onClick={async () => {
                        await handleAddToCart(selectedProduct.id, modalQty);
                        closeProductModal();
                      }}
                    >
                      <span className="swipe-cta-circle" aria-hidden="true">
                        {addingIds.includes(selectedProduct.id) ? (
                          <Loader2 size={15} className="spin" />
                        ) : (
                          <Plus size={15} strokeWidth={2.6} />
                        )}
                      </span>
                      <span className="swipe-cta-label">
                        Add {modalQty} to Bag ·{" "}
                        {formatPrice(selectedProduct.price * modalQty, currency)}
                      </span>
                      <ChevronsRight
                        size={17}
                        className="swipe-cta-chevrons"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sliding Cart Drawer */}
      <CartPanel
        isOpen={isCartOpen}
        items={cartItems}
        summary={cartSummary}
        busyItemIds={busyCartIds}
        isClearing={isClearingCart}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />

      {/* Floating Glassmorphic Bottom Cart Dock (inspired by modern shopping UI motion) */}
      <div
        className={`floating-cart-dock ${
          cartSummary?.totalItems > 0 && !isCartOpen && !selectedProduct
            ? "is-visible"
            : ""
        }`}
        aria-hidden={cartSummary?.totalItems === 0 || isCartOpen || Boolean(selectedProduct)}
      >
        <button
          type="button"
          className="dock-trigger"
          onClick={() => setIsCartOpen(true)}
          aria-label={`Open bag with ${cartSummary?.totalItems ?? 0} items`}
        >
          <div className="dock-thumbs" aria-hidden="true">
            {cartItems.slice(0, 3).map((item, idx) => (
              <img
                key={item.productId}
                src={getProductImageUrl(item.productId)}
                alt=""
                width={38}
                height={38}
                className="dock-thumb"
                style={{ "--stack-idx": idx }}
              />
            ))}
          </div>

          <span
            className={`dock-count ${isBadgeAnimating ? "badge-pop" : ""}`}
          >
            {cartSummary?.totalItems ?? 0}
          </span>

          <div className="dock-meta">
            <span className="dock-title">Go to bag</span>
            <span className="dock-subtotal">
              {formatPrice(cartSummary?.subtotal ?? 0, currency)}
            </span>
          </div>

          <span className="dock-chevron-wrap" aria-hidden="true">
            <ChevronsRight size={18} strokeWidth={2.2} className="dock-chevrons" />
          </span>
        </button>
      </div>

      {/* Scroll to Top Button */}
      <button
        type="button"
        className={`scroll-top-btn ${showScrollTop ? "is-visible" : ""}`}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="Scroll back to top"
      >
        <ArrowUp size={18} strokeWidth={2.2} />
      </button>

      {/* Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          className={`toast-notification ${
            toast.type === "error" ? "is-error" : "is-success"
          } ${cartSummary?.totalItems > 0 && !isCartOpen ? "above-dock" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toast.type === "error" ? (
            <AlertCircle size={17} strokeWidth={2} />
          ) : (
            <CheckCircle2 size={17} strokeWidth={2} />
          )}
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action-btn"
              onClick={toast.action.onClick}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
