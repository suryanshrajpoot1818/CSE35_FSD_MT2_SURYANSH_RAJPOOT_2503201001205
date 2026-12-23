import { useEffect, useState } from "react";
import {
  ArrowRight,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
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

function CartPanel({
  isOpen,
  items,
  summary,
  busyItemIds,
  isClearing,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  // Reset inline confirmation whenever drawer closes or cart empties
  useEffect(() => {
    if (!isOpen || items.length === 0) {
      setConfirmClear(false);
    }
  }, [isOpen, items.length]);

  const currency = summary?.currency || "USD";
  const totalItems = summary?.totalItems ?? 0;
  const subtotal = summary?.subtotal ?? 0;
  const totalSavings = summary?.totalSavings ?? 0;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`cart-backdrop ${isOpen ? "is-open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sliding Drawer */}
      <aside
        className={`cart-panel ${isOpen ? "is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
        aria-hidden={!isOpen}
      >
        {/* Drawer Header */}
        <div className="cart-header">
          <div className="cart-header-title-wrap">
            <h2 className="cart-title">Your Bag</h2>
            <span className="cart-header-count">
              {totalItems} {totalItems === 1 ? "item" : "items"}
            </span>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close shopping bag"
          >
            <X size={20} strokeWidth={1.8} />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="cart-body">
          {items.length === 0 ? (
            <div className="empty-cart-state">
              <div className="empty-cart-illustration" aria-hidden="true">
                <div className="empty-cart-ring">
                  <ShoppingBag size={36} strokeWidth={1.4} />
                </div>
                <span className="empty-cart-accent-dot" />
              </div>
              <h3 className="empty-cart-heading">Your bag is empty</h3>
              <p className="empty-cart-text">
                Looks like you have not added any pieces yet. Browse our curated
                essentials and find something worth keeping.
              </p>
              <button
                type="button"
                className="btn-primary-dark"
                onClick={onClose}
              >
                <span>Explore Products</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <ul className="cart-item-list">
              {items.map((item, idx) => {
                const isBusy = busyItemIds.includes(item.productId);
                const maxStock = item.stock > 0 ? item.stock : Infinity;
                const lineTotal =
                  item.lineTotal !== undefined
                    ? item.lineTotal
                    : item.price * item.quantity;

                return (
                  <li
                    key={item.productId}
                    className={`cart-item ${isBusy ? "is-busy" : ""}`}
                    style={{ "--item-delay": `${Math.min(idx, 8) * 45}ms` }}
                  >
                    <div className="cart-item-media">
                      <img
                        src={getProductImageUrl(item.productId)}
                        alt={item.title}
                        className="cart-item-img"
                        loading="lazy"
                        decoding="async"
                        onError={(event) => {
                          if (item.thumbnail && event.currentTarget.src !== item.thumbnail) {
                            event.currentTarget.src = item.thumbnail;
                          }
                        }}
                      />
                    </div>

                    <div className="cart-item-details">
                      <div className="cart-item-top">
                        <div>
                          <p className="cart-item-category">
                            {item.category ? item.category.replace(/-/g, " ") : "Product"}
                          </p>
                          <h3 className="cart-item-name">{item.title}</h3>
                        </div>
                        <button
                          type="button"
                          className="remove-item-btn"
                          onClick={() => onRemoveItem(item.productId)}
                          disabled={isBusy || isClearing}
                          aria-label={`Remove ${item.title} from bag`}
                          title="Remove item"
                        >
                          <Trash2 size={15} strokeWidth={1.85} />
                        </button>
                      </div>

                      <div className="cart-item-bottom">
                        {/* Quantity Stepper */}
                        <div className="qty-stepper" aria-label="Quantity controls">
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => {
                              if (item.quantity <= 1) {
                                onRemoveItem(item.productId);
                              } else {
                                onUpdateQuantity(item.productId, item.quantity - 1);
                              }
                            }}
                            disabled={isBusy || isClearing}
                            aria-label={`Decrease quantity of ${item.title}`}
                          >
                            <Minus size={13} strokeWidth={2.2} />
                          </button>

                          <span className="qty-value" aria-live="polite">
                            {isBusy ? (
                              <Loader2 size={12} className="spin" />
                            ) : (
                              item.quantity
                            )}
                          </span>

                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() =>
                              onUpdateQuantity(item.productId, item.quantity + 1)
                            }
                            disabled={
                              isBusy || isClearing || item.quantity >= maxStock
                            }
                            aria-label={`Increase quantity of ${item.title}`}
                          >
                            <Plus size={13} strokeWidth={2.2} />
                          </button>
                        </div>

                        {/* Unit & Line Total */}
                        <div className="cart-item-prices">
                          <span className="cart-line-total">
                            {formatPrice(lineTotal, currency)}
                          </span>
                          {item.quantity > 1 && (
                            <span className="cart-unit-price">
                              {formatPrice(item.price, currency)} each
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Drawer Footer */}
        {items.length > 0 && (
          <div className="cart-footer">
            <div className="cart-summary-rows">
              <div className="summary-row">
                <span>Total Items</span>
                <span>{totalItems}</span>
              </div>
              {totalSavings > 0 && (
                <div className="summary-row summary-savings">
                  <span>Estimated Savings</span>
                  <span>-{formatPrice(totalSavings, currency)}</span>
                </div>
              )}
              <div className="summary-row summary-subtotal">
                <span>Subtotal ({currency})</span>
                <span>{formatPrice(subtotal, currency)}</span>
              </div>
            </div>

            <div className="cart-footer-actions">
              {!confirmClear ? (
                <button
                  type="button"
                  className="btn-clear-cart"
                  onClick={() => setConfirmClear(true)}
                  disabled={isClearing}
                >
                  <Trash2 size={15} strokeWidth={1.85} aria-hidden="true" />
                  <span>Clear Cart</span>
                </button>
              ) : (
                <div className="clear-confirm-row">
                  <span className="clear-confirm-text">Clear entire bag?</span>
                  <div className="clear-confirm-buttons">
                    <button
                      type="button"
                      className="btn-confirm-cancel"
                      onClick={() => setConfirmClear(false)}
                      disabled={isClearing}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn-confirm-yes"
                      onClick={async () => {
                        await onClearCart();
                        setConfirmClear(false);
                      }}
                      disabled={isClearing}
                    >
                      {isClearing ? (
                        <Loader2 size={14} className="spin" />
                      ) : (
                        "Confirm"
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                className="btn-continue-shopping"
                onClick={onClose}
              >
                <span>Continue Shopping</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

export default CartPanel;
