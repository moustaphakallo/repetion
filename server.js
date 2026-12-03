const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./db");
const { auth, SECRET } = require("./middleware/auth");

const app = express();
app.use(cors());
app.use(express.json());

// ---------- Produits ----------
app.get("/api/products", (req, res) => {
  res.json(db.prepare("SELECT * FROM products ORDER BY id").all());
});

// ---------- Authentification ----------
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: "Champs manquants" });
  try {
    const hash = await bcrypt.hash(password, 10);
    const { lastInsertRowid } = db
      .prepare(
        "INSERT INTO users (name, email, password, balance) VALUES (?, ?, ?, 100000)",
      )
      .run(name, email, hash);
    const token = jwt.sign({ id: lastInsertRowid, name }, SECRET, {
      expiresIn: "7d",
    });
    res.status(201).json({ token, user: { id: lastInsertRowid, name, email } });
  } catch {
    res.status(409).json({ error: "Email déjà utilisé" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !(await bcrypt.compare(password, user.password)))
    return res.status(401).json({ error: "Identifiants incorrects" });
  const token = jwt.sign({ id: user.id, name: user.name }, SECRET, {
    expiresIn: "7d",
  });
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email },
  });
});

app.get("/api/me", auth, (req, res) => {
  const user = db
    .prepare("SELECT id, name, email, balance FROM users WHERE id = ?")
    .get(req.user.id);
  res.json(user);
});

// ---------- Panier ----------
app.get("/api/cart", auth, (req, res) => {
  const items = db
    .prepare(
      `
    SELECT p.id, p.name, p.price, p.image, p.stock, c.quantity
    FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.user_id = ?`,
    )
    .all(req.user.id);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  res.json({ items, count, total });
});

app.post("/api/cart", auth, (req, res) => {
  const { productId } = req.body;
  const product = db
    .prepare("SELECT stock FROM products WHERE id = ?")
    .get(productId);
  if (!product) return res.status(404).json({ error: "Produit introuvable" });
  db.prepare(
    `
    INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, 1)
    ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = quantity + 1`,
  ).run(req.user.id, productId);
  res.status(201).json({ ok: true });
});

app.delete("/api/cart/:productId", auth, (req, res) => {
  db.prepare("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?").run(
    req.user.id,
    req.params.productId,
  );
  res.json({ ok: true });
});

// ---------- Commande (paiement par portefeuille) ----------
app.post("/api/checkout", auth, (req, res) => {
  const userId = req.user.id;
  try {
    const order = db.transaction(() => {
      const items = db
        .prepare(
          `
        SELECT c.product_id, c.quantity, p.name, p.price, p.stock
        FROM cart_items c JOIN products p ON p.id = c.product_id
        WHERE c.user_id = ?`,
        )
        .all(userId);

      if (items.length === 0) throw new Error("Panier vide");

      for (const i of items)
        if (i.quantity > i.stock)
          throw new Error(`Stock insuffisant : ${i.name}`);

      const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
      const { balance } = db
        .prepare("SELECT balance FROM users WHERE id = ?")
        .get(userId);
      if (balance < total) throw new Error("Solde insuffisant");

      db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(
        total,
        userId,
      );

      const { lastInsertRowid: orderId } = db
        .prepare("INSERT INTO orders (user_id, total) VALUES (?, ?)")
        .run(userId, total);

      for (const i of items) {
        db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?").run(
          i.quantity,
          i.product_id,
        );
        db.prepare(
          "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)",
        ).run(orderId, i.product_id, i.quantity, i.price);
      }

      db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(userId);
      return { orderId, total };
    })();

    res.status(201).json(order);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.listen(4000, () => console.log("API sur http://localhost:4000"));
