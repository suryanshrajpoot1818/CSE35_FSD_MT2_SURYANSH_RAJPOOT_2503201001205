import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Eye,
  Heart,
  ImageOff,
  Loader2,
  Plus,
  Star,
} from "lucide-react";
import { getProductImageUrl } from "../services/api.js";

function formatPrice(value, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCategory(category) {
  if (!category) return "General";
  return category.replace(/-/g, " ");
}

function ProductCard({
  product,
  index = 0,
  currency,
  inCartQty,
  isAdding,
  justAdded,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onSelectProduct,
}) {
  const hasDiscount = Number(product.discountPercentage) >= 1;
  const isOutOfStock = product.stock === 0;
  const isLowStock = product.stock > 0 && product.stock <= 5;
  const atStockLimit = product.stock > 0 && inCartQty >= product.stock;

  // Serve strictly through Express in-memory image cache with direct fallback
  const proxiedThumb = getProductImageUrl(product.id);
  const imgRef = useRef(null);
  const hoverTimerRef = useRef(null);

  const [imgSrc, setImgSrc] = useState(proxiedThumb);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);

  // Hover preview uses cached Express proxy for the second gallery photo
  const hasMultiplePhotos =
    Array.isArray(product.images) && product.images.length > 1;
  const secondarySrc = hasMultiplePhotos ? getProductImageUrl(product.id, 1) : "";
  const [loadSecondary, setLoadSecondary] = useState(false);
  const [secondaryReady, setSecondaryReady] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // Sync only when product ID actually changes; skip shimmer if already cached
  useEffect(() => {
    const nextUrl = getProductImageUrl(product.id);
    setImgSrc(nextUrl);
    setImgFailed(false);
    setLoadSecondary(false);
    setSecondaryReady(false);

    if (
      imgRef.current &&
      imgRef.current.complete &&
      imgRef.current.naturalWidth > 0 &&
      imgRef.current.src.includes(`/products/${product.id}/image`)
    ) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [product.id]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const handleImageError = () => {
    if (imgSrc === proxiedThumb && product.thumbnail) {
      setImgSrc(product.thumbnail);
    } else if (imgSrc === product.thumbnail && product.images?.[0]) {
      setImgSrc(product.images[0]);
    } else {
      setImgFailed(true);
      setImgLoaded(true);
    }
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (hasMultiplePhotos && !loadSecondary) {
      hoverTimerRef.current = setTimeout(() => {
        setLoadSecondary(true);
      }, 160);
    }
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleWishlistClick = (event) => {
    event.stopPropagation();
    onToggleWishlist(product.id);
    setHeartPop(false);
    requestAnimationFrame(() => {
      setHeartPop(true);
      setTimeout(() => setHeartPop(false), 450);
    });
  };

  const handleAddClick = () => {
    setRippleKey((k) => k + 1);
    onAddToCart(product.id);
  };

  const isPriority = index < 8;
  const staggerDelay = Math.min(index, 11) * 35;

  return (
    <article
      className={`product-card ${isHovered ? "is-hovered" : ""}`}
      style={{ "--stagger-delay": `${staggerDelay}ms` }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Thumbnail Stage */}
      <div
        className="product-media"
        role="button"
        tabIndex={0}
        onClick={() => onSelectProduct(product.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelectProduct(product.id);
          }
        }}
        aria-label={`View details for ${product.title}`}
      >
        {!imgLoaded && !imgFailed && (
          <div className="media-skeleton" aria-hidden="true" />
        )}

        {imgFailed ? (
          <div className="media-fallback" aria-label="Image unavailable">
            <ImageOff size={28} strokeWidth={1.5} />
            <span>Preview unavailable</span>
          </div>
        ) : (
          <>
            <img
              ref={imgRef}
              src={imgSrc}
              alt={product.title}
              className={`product-image ${imgLoaded ? "is-loaded" : ""} ${
                isHovered && secondaryReady ? "is-dimmed" : ""
              }`}
              loading={isPriority ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={isPriority ? "high" : "auto"}
              onLoad={() => setImgLoaded(true)}
              onError={handleImageError}
            />

            {loadSecondary && secondarySrc && (
              <img
                src={secondarySrc}
                alt=""
                aria-hidden="true"
                className={`product-image product-image-secondary ${
                  isHovered && secondaryReady ? "is-visible" : ""
                }`}
                loading="lazy"
                decoding="async"
                onLoad={() => setSecondaryReady(true)}
              />
            )}
          </>
        )}

        {/* Top-left Discount Badge */}
        {hasDiscount && (
          <span className="discount-badge">
            -{Math.round(product.discountPercentage)}%
          </span>
        )}

        {/* Top-right Circular Glass Wishlist Heart */}
        <button
          type="button"
          className={`card-wishlist-btn ${isWishlisted ? "is-liked" : ""} ${
            heartPop ? "heart-pop" : ""
          }`}
          onClick={handleWishlistClick}
          aria-label={
            isWishlisted
              ? `Remove ${product.title} from wishlist`
              : `Add ${product.title} to wishlist`
          }
          aria-pressed={isWishlisted}
        >
          <Heart
            size={15}
            strokeWidth={2}
            fill={isWishlisted ? "currentColor" : "none"}
            aria-hidden="true"
          />
          {heartPop && isWishlisted && (
            <span className="heart-burst-ring" aria-hidden="true" />
          )}
        </button>

        {/* Small, clean centered Quick View button on hover */}
        <span className="quick-view-chip" aria-hidden="true">
          <Eye size={12} strokeWidth={2} />
          <span>Quick View</span>
        </span>

        {/* Resting Status Pills */}
        {inCartQty > 0 && (
          <span className="in-bag-badge">In bag ({inCartQty})</span>
        )}

        {isLowStock && (
          <span className="stock-pill">Only {product.stock} left</span>
        )}

        {hasMultiplePhotos && (
          <span className="photo-count-pill" aria-hidden="true">
            {product.images.length} photos
          </span>
        )}
      </div>

      {/* Product Details */}
      <div className="product-body">
        <div className="product-meta-row">
          <span className="product-category">
            {formatCategory(product.category)}
          </span>
          <span
            className="product-rating"
            aria-label={`Rated ${product.rating} out of 5`}
          >
            <Star size={13} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
            {Number(product.rating).toFixed(1)}
          </span>
        </div>

        <h3 className="product-title">
          <button
            type="button"
            className="product-title-btn"
            onClick={() => onSelectProduct(product.id)}
          >
            {product.title}
          </button>
        </h3>

        <div className="product-footer">
          <div className="price-stack">
            <span className="product-price">
              {formatPrice(product.price, currency)}
            </span>
            {hasDiscount && product.originalPrice > product.price && (
              <span className="product-original-price">
                {formatPrice(product.originalPrice, currency)}
              </span>
            )}
          </div>

          <button
            type="button"
            className={`add-to-cart-btn ${justAdded ? "is-added" : ""}`}
            onClick={handleAddClick}
            disabled={isAdding || isOutOfStock || atStockLimit}
            aria-label={`Add ${product.title} to cart`}
          >
            {rippleKey > 0 && (
              <span key={rippleKey} className="btn-ripple" aria-hidden="true" />
            )}

            {isAdding ? (
              <>
                <Loader2 size={15} className="spin" aria-hidden="true" />
                <span>Adding...</span>
              </>
            ) : justAdded ? (
              <>
                <span className="btn-check-circle" aria-hidden="true">
                  <Check size={12} strokeWidth={3} />
                </span>
                <span>Added to bag</span>
              </>
            ) : isOutOfStock ? (
              <span>Sold Out</span>
            ) : atStockLimit ? (
              <span>Max Stock</span>
            ) : (
              <>
                <span className="btn-lead-icon" aria-hidden="true">
                  <Plus size={14} strokeWidth={2.5} />
                </span>
                <span className="btn-label">Add to Cart</span>
                <ArrowRight className="btn-trail-arrow" size={14} strokeWidth={2.2} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export default ProductCard;
