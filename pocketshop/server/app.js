const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const getSql = require("./db");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders,
  });
}

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET doit être configuré en production.");
  }
  return "local-only-secret-change-before-deployment";
}

function getUserId(request) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  if (!token) return null;

  try {
    const payload = jwt.verify(token, getSecret());
    return Number.isInteger(payload.id) ? payload.id : null;
  } catch {
    return null;
  }
}

function createToken(user) {
  return jwt.sign({ id: Number(user.id), name: user.name }, getSecret(), {
    expiresIn: "7d",
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function expectedCheckoutError(error) {
  return error.code === "P0001" && error.message.startsWith("checkout:");
}

async function handleRequest(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const rewrittenPath = url.searchParams.get("path");
  let pathname = rewrittenPath || url.pathname;
  pathname = pathname.replace(/^\/api(?=\/|$)/, "").replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  try {
    if (method === "GET" && pathname === "/health") {
      return json({ status: "ok" });
    }

    const sql = getSql();

    if (method === "GET" && pathname === "/products") {
      const products = await sql`SELECT id, slug, name, category, description,
        price, stock, image FROM products ORDER BY id`;
      return json(products);
    }

    if (method === "POST" && pathname === "/auth/register") {
      const body = await readJson(request);
      const name = typeof body?.name === "string" ? body.name.trim() : "";
      const email =
        typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const password =
        typeof body?.password === "string" ? body.password : "";
      if (!name || !email || password.length < 8) {
        return json(
          { error: "Nom, e-mail et mot de passe (8 caractères minimum) requis." },
          400,
        );
      }

      const passwordHash = await bcrypt.hash(password, 12);
      let users;
      try {
        users = await sql`
          INSERT INTO users (name, email, password_hash)
          VALUES (${name}, ${email}, ${passwordHash})
          RETURNING id, name, email, balance
        `;
      } catch (error) {
        if (error.code === "23505") {
          return json({ error: "Cette adresse e-mail est déjà utilisée." }, 409);
        }
        throw error;
      }

      const user = users[0];
      return json(
        { token: createToken(user), user: { ...user, id: Number(user.id) } },
        201,
      );
    }

    if (method === "POST" && pathname === "/auth/login") {
      const body = await readJson(request);
      const email =
        typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const password =
        typeof body?.password === "string" ? body.password : "";
      if (!email || !password) {
        return json({ error: "Adresse e-mail et mot de passe requis." }, 400);
      }

      const users = await sql`
        SELECT id, name, email, password_hash, balance
        FROM users WHERE email = ${email}
      `;
      const user = users[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return json({ error: "Adresse e-mail ou mot de passe incorrect." }, 401);
      }

      const { password_hash: _passwordHash, ...safeUser } = user;
      return json({
        token: createToken(user),
        user: { ...safeUser, id: Number(user.id) },
      });
    }

    if (method === "GET" && pathname === "/me") {
      const userId = getUserId(request);
      if (!userId) return json({ error: "Connexion requise." }, 401);
      const users = await sql`
        SELECT id, name, email, balance FROM users WHERE id = ${userId}
      `;
      if (!users[0]) return json({ error: "Compte introuvable." }, 404);
      return json({ ...users[0], id: Number(users[0].id) });
    }

    if (method === "GET" && pathname === "/cart") {
      const userId = getUserId(request);
      if (!userId) return json({ error: "Connexion requise." }, 401);
      const items = await sql`
        SELECT p.id, p.slug, p.name, p.price, p.image, p.stock, c.quantity
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.user_id = ${userId}
        ORDER BY p.name
      `;
      const count = items.reduce((sum, item) => sum + item.quantity, 0);
      const total = items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      );
      return json({ items, count, total });
    }

    if (method === "POST" && pathname === "/cart") {
      const userId = getUserId(request);
      if (!userId) return json({ error: "Connexion requise." }, 401);
      const body = await readJson(request);
      const productId = Number(body?.productId);
      if (!Number.isInteger(productId) || productId < 1) {
        return json({ error: "Produit invalide." }, 400);
      }

      const inserted = await sql`
        INSERT INTO cart_items (user_id, product_id, quantity)
        SELECT ${userId}, ${productId}, 1
        WHERE EXISTS (
          SELECT 1 FROM products WHERE id = ${productId} AND stock > 0
        )
        ON CONFLICT (user_id, product_id)
        DO UPDATE SET quantity = cart_items.quantity + 1
        WHERE cart_items.quantity < (
          SELECT stock FROM products WHERE id = ${productId}
        )
        RETURNING quantity
      `;
      if (!inserted.length) {
        const products = await sql`
          SELECT stock FROM products WHERE id = ${productId}
        `;
        if (!products.length) {
          return json({ error: "Produit introuvable." }, 404);
        }
        return json({ error: "Stock insuffisant." }, 409);
      }
      return json({ ok: true, quantity: inserted[0].quantity }, 201);
    }

    const cartItemMatch = pathname.match(/^\/cart\/(\d+)$/);
    if ((method === "PUT" || method === "DELETE") && cartItemMatch) {
      const userId = getUserId(request);
      if (!userId) return json({ error: "Connexion requise." }, 401);
      const productId = Number(cartItemMatch[1]);

      if (method === "DELETE") {
        await sql`
          DELETE FROM cart_items
          WHERE user_id = ${userId} AND product_id = ${productId}
        `;
        return json({ ok: true });
      }

      const body = await readJson(request);
      const quantity = Number(body?.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) {
        return json({ error: "Quantité invalide." }, 400);
      }
      const updated = await sql`
        UPDATE cart_items
        SET quantity = ${quantity}
        WHERE user_id = ${userId}
          AND product_id = ${productId}
          AND ${quantity} <= (
            SELECT stock FROM products WHERE id = ${productId}
          )
        RETURNING quantity
      `;
      if (!updated.length) {
        return json({ error: "Produit absent du panier ou stock insuffisant." }, 409);
      }
      return json({ ok: true, quantity: updated[0].quantity });
    }

    if (method === "POST" && pathname === "/checkout") {
      const userId = getUserId(request);
      if (!userId) return json({ error: "Connexion requise." }, 401);
      try {
        const orders = await sql`
          SELECT * FROM checkout_order(${userId})
        `;
        return json(
          { orderId: Number(orders[0].order_id), total: orders[0].total },
          201,
        );
      } catch (error) {
        if (expectedCheckoutError(error)) {
          return json(
            { error: error.message.replace(/^checkout:\s*/, "") },
            400,
          );
        }
        throw error;
      }
    }

    return json({ error: "Route introuvable." }, 404);
  } catch (error) {
    if (error.statusCode === 503) {
      return json({ error: error.message }, 503);
    }
    console.error("Erreur API PocketShop :", error);
    return json({ error: "Erreur interne du serveur." }, 500);
  }
}

module.exports = { handleRequest };
