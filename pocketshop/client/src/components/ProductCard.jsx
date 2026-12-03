import { formatPrice } from "../api";

function ProductCard({ product, busy, onAdd }) {
  const outOfStock = product.stock < 1;

  return (
    <article className="card">
      <div className="card-image-wrap">
        <img src={product.image} alt={product.name} loading="lazy" />
      </div>
      <div className="card-body">
        <span className="card-category">{product.category}</span>
        <h3>{product.name}</h3>
        <p className="card-description">{product.description}</p>
        <strong className="card-price">{formatPrice(product.price)}</strong>
        <div className="card-footer">
          <span className={outOfStock ? "stock-label out-of-stock" : "stock-label"}>
            {outOfStock ? "Épuisé" : `${product.stock} en stock`}
          </span>
          <button
            className="button button-primary button-small"
            disabled={busy || outOfStock}
            onClick={onAdd}
          >
            Ajouter au panier
          </button>
        </div>
      </div>
    </article>
  );
}

export default ProductCard;
