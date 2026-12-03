import { useEffect, useState } from "react";
import { api, formatPrice } from "./api";
import ProductCard from "./components/ProductCard";
import "./App.css";

function App() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({ items: [], count: 0, total: 0 });
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("products");
  const [authMode, setAuthMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;

    api("/products")
      .then((items) => {
        if (active) setProducts(items);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });

    if (localStorage.getItem("token")) {
      Promise.all([api("/me"), api("/cart")])
        .then(([account, cartData]) => {
          if (!active) return;
          setUser(account);
          setCart(cartData);
        })
        .catch(() => {
          localStorage.removeItem("token");
          if (active) setUser(null);
        });
    }

    return () => {
      active = false;
    };
  }, []);

  function showMessage(message) {
    setError("");
    setNotice(message);
  }

  function showError(message) {
    setNotice("");
    setError(message);
  }

  async function refreshCart() {
    const data = await api("/cart");
    setCart(data);
    return data;
  }

  async function addToCart(product) {
    if (!user) {
      setAuthMode("login");
      setPage("auth");
      showError("Connectez-vous pour ajouter un article au panier.");
      return;
    }

    setBusy(true);
    try {
      await api("/cart", { method: "POST", body: { productId: product.id } });
      await refreshCart();
      showMessage(`${product.name} a été ajouté au panier.`);
    } catch (requestError) {
      showError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateQuantity(productId, quantity) {
    setBusy(true);
    try {
      await api(`/cart/${productId}`, {
        method: "PUT",
        body: { quantity },
      });
      await refreshCart();
    } catch (requestError) {
      showError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeFromCart(productId) {
    setBusy(true);
    try {
      await api(`/cart/${productId}`, { method: "DELETE" });
      await refreshCart();
      showMessage("Article retiré du panier.");
    } catch (requestError) {
      showError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const endpoint =
        authMode === "register" ? "/auth/register" : "/auth/login";
      const result = await api(endpoint, {
        method: "POST",
        body: form,
      });
      localStorage.setItem("token", result.token);
      setUser(result.user);
      await refreshCart();
      setForm({ name: "", email: "", password: "" });
      setPage("products");
      showMessage(
        authMode === "register"
          ? "Votre compte PocketShop est créé."
          : "Vous êtes connecté.",
      );
    } catch (requestError) {
      showError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    setBusy(true);
    try {
      const order = await api("/checkout", { method: "POST" });
      const account = await api("/me");
      setUser(account);
      setCart({ items: [], count: 0, total: 0 });
      showMessage(
        `Commande #${order.orderId} confirmée pour ${formatPrice(order.total)}.`,
      );
    } catch (requestError) {
      showError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    localStorage.removeItem("token");
    setUser(null);
    setCart({ items: [], count: 0, total: 0 });
    setPage("products");
    showMessage("Vous êtes déconnecté.");
  }

  function navigate(nextPage) {
    setError("");
    setNotice("");
    setPage(nextPage);
    if (nextPage === "cart" && !user) {
      setAuthMode("login");
      setPage("auth");
      showError("Connectez-vous pour consulter votre panier.");
    }
  }

  return (
    <div className="site-shell">
      <header className="topbar">
        <button className="brand" onClick={() => navigate("products")}>
          PocketShop
        </button>
        <nav className="main-nav" aria-label="Navigation principale">
          <button
            className={page === "products" ? "nav-link active" : "nav-link"}
            onClick={() => navigate("products")}
          >
            Produits
          </button>
          <button
            className={page === "cart" ? "nav-link active" : "nav-link"}
            onClick={() => navigate("cart")}
          >
            Panier <span className="cart-count">{cart.count}</span>
          </button>
          {user ? (
            <>
              <span className="account-name">{user.name}</span>
              <button className="nav-link" onClick={logout}>
                Déconnexion
              </button>
            </>
          ) : (
            <button
              className={page === "auth" ? "nav-link active" : "nav-link"}
              onClick={() => {
                setAuthMode("login");
                navigate("auth");
              }}
            >
              Connexion
            </button>
          )}
        </nav>
      </header>

      <main className="page-content">
        <section className="welcome-banner">
          <div>
            <span className="eyebrow">La boutique du quotidien</span>
            <h1>Bienvenue sur PocketShop</h1>
            <p>Achetez vos produits et payez avec votre portefeuille.</p>
          </div>
          {user && (
            <div className="wallet">
              <span>Mon portefeuille</span>
              <strong>{formatPrice(user.balance)}</strong>
            </div>
          )}
        </section>

        {(error || notice) && (
          <div
            className={error ? "message message-error" : "message message-success"}
            role={error ? "alert" : "status"}
          >
            {error || notice}
            <button
              aria-label="Fermer le message"
              onClick={() => {
                setError("");
                setNotice("");
              }}
            >
              ×
            </button>
          </div>
        )}

        {page === "products" && (
          <section aria-labelledby="products-heading">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Notre sélection</span>
                <h2 id="products-heading">Produits</h2>
              </div>
              <span className="product-count">
                {products.length} articles disponibles
              </span>
            </div>
            {loadingProducts ? (
              <p className="empty-state">Chargement des produits…</p>
            ) : error && products.length === 0 ? (
              <div className="empty-state">
                <p>Le catalogue n’est pas disponible pour le moment.</p>
                <button className="button button-outline" onClick={() => window.location.reload()}>
                  Réessayer
                </button>
              </div>
            ) : (
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    busy={busy}
                    onAdd={() => addToCart(product)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {page === "auth" && (
          <section className="form-panel">
            <span className="eyebrow">Votre compte</span>
            <h2>{authMode === "register" ? "Créer un compte" : "Connexion"}</h2>
            <p className="panel-intro">
              Retrouvez votre panier et votre portefeuille PocketShop.
            </p>
            <form className="auth-form" onSubmit={submitAuth}>
              {authMode === "register" && (
                <label>
                  Nom complet
                  <input
                    autoComplete="name"
                    required
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                  />
                </label>
              )}
              <label>
                Adresse e-mail
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                />
              </label>
              <label>
                Mot de passe
                <input
                  type="password"
                  autoComplete={
                    authMode === "register" ? "new-password" : "current-password"
                  }
                  minLength={8}
                  required
                  value={form.password}
                  onChange={(event) =>
                    setForm({ ...form, password: event.target.value })
                  }
                />
              </label>
              <button className="button button-primary" disabled={busy}>
                {busy
                  ? "Veuillez patienter…"
                  : authMode === "register"
                    ? "Créer mon compte"
                    : "Se connecter"}
              </button>
            </form>
            <p className="form-switch">
              {authMode === "register"
                ? "Vous avez déjà un compte ?"
                : "Pas encore de compte ?"}{" "}
              <button
                onClick={() => {
                  setAuthMode(authMode === "register" ? "login" : "register");
                  setError("");
                }}
              >
                {authMode === "register" ? "Se connecter" : "Créer un compte"}
              </button>
            </p>
          </section>
        )}

        {page === "cart" && user && (
          <section aria-labelledby="cart-heading">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Vos achats</span>
                <h2 id="cart-heading">Mon panier</h2>
              </div>
            </div>
            {cart.items.length === 0 ? (
              <div className="empty-state">
                <h3>Votre panier est vide</h3>
                <p>Découvrez notre sélection et ajoutez vos produits préférés.</p>
                <button
                  className="button button-primary"
                  onClick={() => navigate("products")}
                >
                  Voir les produits
                </button>
              </div>
            ) : (
              <div className="cart-layout">
                <div className="cart-list">
                  {cart.items.map((item) => (
                    <article className="cart-item" key={item.id}>
                      <img src={item.image} alt="" />
                      <div className="cart-item-info">
                        <h3>{item.name}</h3>
                        <span>{formatPrice(item.price)} l’unité</span>
                        <button
                          className="remove-link"
                          disabled={busy}
                          onClick={() => removeFromCart(item.id)}
                        >
                          Retirer
                        </button>
                      </div>
                      <div className="quantity-control" aria-label={`Quantité de ${item.name}`}>
                        <button
                          aria-label="Diminuer la quantité"
                          disabled={busy || item.quantity <= 1}
                          onClick={() =>
                            updateQuantity(item.id, item.quantity - 1)
                          }
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          aria-label="Augmenter la quantité"
                          disabled={busy || item.quantity >= item.stock}
                          onClick={() =>
                            updateQuantity(item.id, item.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </div>
                      <strong className="cart-line-total">
                        {formatPrice(item.price * item.quantity)}
                      </strong>
                    </article>
                  ))}
                </div>
                <aside className="order-summary">
                  <h3>Récapitulatif</h3>
                  <div>
                    <span>Sous-total</span>
                    <strong>{formatPrice(cart.total)}</strong>
                  </div>
                  <div>
                    <span>Solde disponible</span>
                    <strong>{formatPrice(user.balance)}</strong>
                  </div>
                  <div className="summary-total">
                    <span>Total</span>
                    <strong>{formatPrice(cart.total)}</strong>
                  </div>
                  <button
                    className="button button-primary checkout-button"
                    disabled={busy || cart.items.length === 0}
                    onClick={checkout}
                  >
                    {busy ? "Traitement…" : "Payer avec mon portefeuille"}
                  </button>
                  <p>Paiement de démonstration via le solde de votre compte.</p>
                </aside>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div>
            <strong>PocketShop</strong>
            <p>Achetez simplement et payez avec votre portefeuille.</p>
            <span className="demo-label">Boutique de démonstration</span>
          </div>
          <nav aria-label="Navigation de pied de page">
            <button onClick={() => navigate("products")}>Produits</button>
            <button onClick={() => navigate("cart")}>Panier</button>
            <button
              onClick={() => {
                setAuthMode("login");
                navigate("auth");
              }}
            >
              Connexion
            </button>
          </nav>
          <small>© 2026 PocketShop. Tous droits réservés.</small>
        </div>
      </footer>
    </div>
  );
}

export default App;
