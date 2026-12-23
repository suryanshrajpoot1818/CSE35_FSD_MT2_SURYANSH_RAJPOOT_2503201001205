import { Search, ShoppingBag, X } from "lucide-react";

function Header({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onClearSearch,
  cartCount,
  onOpenCart,
  onLogoClick,
  isBadgeAnimating,
}) {
  const handleSubmit = (event) => {
    event.preventDefault();
    onSearchSubmit(searchQuery);
  };

  return (
    <header className="site-header">
      <div className="header-inner container">
        {/* Brand Wordmark */}
        <button
          type="button"
          className="brand-button"
          onClick={onLogoClick}
          aria-label="Cartly Home — Show all products"
        >
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-text">
            CARTLY<span className="brand-dot">.</span>
          </span>
        </button>

        {/* Search Input */}
        <form
          className="search-form"
          role="search"
          onSubmit={handleSubmit}
          aria-label="Search products"
        >
          <Search className="search-icon" size={18} strokeWidth={1.85} aria-hidden="true" />
          <input
            type="search"
            className="search-input"
            placeholder="Search products, brands, or categories..."
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            aria-label="Search products"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={onClearSearch}
              aria-label="Clear search"
            >
              <X size={15} strokeWidth={2.2} />
            </button>
          )}
        </form>

        {/* Cart Button */}
        <button
          type="button"
          className="cart-trigger"
          onClick={onOpenCart}
          aria-label={`Open shopping cart with ${cartCount} item${cartCount === 1 ? "" : "s"}`}
        >
          <ShoppingBag size={19} strokeWidth={1.85} aria-hidden="true" />
          <span className="cart-trigger-label">Bag</span>
          <span
            className={`cart-count-badge ${cartCount > 0 ? "has-items" : ""} ${
              isBadgeAnimating ? "badge-pop" : ""
            }`}
            aria-live="polite"
          >
            {cartCount}
          </span>
        </button>
      </div>
    </header>
  );
}

export default Header;
