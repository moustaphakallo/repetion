require("dotenv").config({ path: require("node:path").join(__dirname, "../.env") });

const getSql = require("./db");

const products = [
  ["imprimante", "Imprimante", "Informatique", "Imprimante compacte pour le bureau et la maison.", 160000, 5],
  ["lunettes-soleil", "Lunettes de soleil", "Mode", "Monture légère avec protection solaire.", 28000, 18],
  ["chaise-bureau", "Chaise de bureau", "Maison", "Chaise ergonomique pour travailler confortablement.", 180000, 6],
  ["bouteille-isotherme", "Bouteille isotherme", "Maison", "Bouteille réutilisable qui garde vos boissons à température.", 12000, 30],
  ["sac-main", "Sac à main", "Mode", "Sac élégant avec fermeture sécurisée.", 40000, 16],
  ["souris-sans-fil", "Souris sans fil", "Informatique", "Souris optique sans fil pour un bureau bien rangé.", 18000, 22],
  ["clavier-mecanique", "Clavier mécanique", "Informatique", "Clavier précis pour travailler et jouer.", 65000, 14],
  ["tablette-tactile", "Tablette tactile", "Électronique", "Tablette polyvalente pour vos activités quotidiennes.", 220000, 10],
  ["sac-a-dos", "Sac à dos", "Mode", "Sac à dos pratique avec plusieurs compartiments.", 30000, 25],
  ["montre-connectee", "Montre connectée", "Électronique", "Suivez votre activité et vos notifications.", 45000, 12],
  ["casque-bluetooth", "Casque Bluetooth", "Électronique", "Casque sans fil confortable avec son immersif.", 25000, 20],
  ["smartphone-android", "Smartphone Android", "Électronique", "Smartphone Android avec grand écran tactile.", 85000, 15],
  ["enceinte-portable", "Enceinte portable", "Électronique", "Enceinte Bluetooth compacte pour écouter partout.", 35000, 19],
  ["appareil-photo", "Appareil photo", "Électronique", "Appareil photo numérique pour vos souvenirs.", 145000, 7],
  ["ordinateur-portable", "Ordinateur portable", "Informatique", "Ordinateur portable pour le travail et les études.", 390000, 8],
  ["chaussures-sport", "Chaussures de sport", "Mode", "Chaussures légères pour vos séances de sport.", 55000, 11],
  ["lampe-bureau", "Lampe de bureau", "Maison", "Lampe orientable pour éclairer votre espace de travail.", 22000, 17],
  ["ecran-hd", "Écran HD", "Informatique", "Écran haute définition pour travailler et regarder vos contenus.", 175000, 9],
  ["batterie-externe", "Batterie externe", "Électronique", "Batterie compacte pour recharger vos appareils en déplacement.", 18000, 24],
  ["fauteuil-relax", "Fauteuil relax", "Maison", "Fauteuil confortable pour vous détendre à la maison.", 210000, 4],
];

async function migrate() {
  const sql = getSql();

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      balance INTEGER NOT NULL DEFAULT 500000 CHECK (balance >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price > 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      image TEXT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS cart_items (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
      PRIMARY KEY (user_id, product_id)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS orders (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id),
      total BIGINT NOT NULL CHECK (total > 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS order_items (
      id BIGSERIAL PRIMARY KEY,
      order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price INTEGER NOT NULL CHECK (unit_price > 0)
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS cart_items_user_id_idx ON cart_items(user_id)`;
  await sql`CREATE INDEX IF NOT EXISTS orders_user_id_idx ON orders(user_id)`;

  await sql.query(`
    CREATE OR REPLACE FUNCTION checkout_order(p_user_id BIGINT)
    RETURNS TABLE(order_id BIGINT, total BIGINT)
    LANGUAGE plpgsql
    AS $$
    DECLARE
      current_balance INTEGER;
      order_total BIGINT;
      new_order_id BIGINT;
    BEGIN
      SELECT balance INTO current_balance
      FROM users
      WHERE id = p_user_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'checkout: Compte introuvable.';
      END IF;

      IF NOT EXISTS (SELECT 1 FROM cart_items WHERE user_id = p_user_id) THEN
        RAISE EXCEPTION 'checkout: Votre panier est vide.';
      END IF;

      PERFORM p.id
      FROM products p
      JOIN cart_items c ON c.product_id = p.id
      WHERE c.user_id = p_user_id
      FOR UPDATE OF p;

      IF EXISTS (
        SELECT 1
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.user_id = p_user_id AND c.quantity > p.stock
      ) THEN
        RAISE EXCEPTION 'checkout: Le stock d’un produit est insuffisant.';
      END IF;

      SELECT SUM(c.quantity * p.price) INTO order_total
      FROM cart_items c
      JOIN products p ON p.id = c.product_id
      WHERE c.user_id = p_user_id;

      IF current_balance < order_total THEN
        RAISE EXCEPTION 'checkout: Solde du portefeuille insuffisant.';
      END IF;

      UPDATE users SET balance = balance - order_total WHERE id = p_user_id;
      INSERT INTO orders (user_id, total)
      VALUES (p_user_id, order_total)
      RETURNING id INTO new_order_id;

      INSERT INTO order_items (order_id, product_id, quantity, unit_price)
      SELECT new_order_id, c.product_id, c.quantity, p.price
      FROM cart_items c
      JOIN products p ON p.id = c.product_id
      WHERE c.user_id = p_user_id;

      UPDATE products p
      SET stock = p.stock - c.quantity
      FROM cart_items c
      WHERE c.user_id = p_user_id AND c.product_id = p.id;

      DELETE FROM cart_items WHERE user_id = p_user_id;
      RETURN QUERY SELECT new_order_id, order_total;
    END;
    $$
  `);

  for (const [slug, name, category, description, price, stock] of products) {
    await sql`
      INSERT INTO products (slug, name, category, description, price, stock, image)
      VALUES (
        ${slug},
        ${name},
        ${category},
        ${description},
        ${price},
        ${stock},
        ${`/products/${slug}.svg`}
      )
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        category = EXCLUDED.category,
        description = EXCLUDED.description,
        price = EXCLUDED.price,
        image = EXCLUDED.image
    `;
  }

  console.log(`Base Neon prête : ${products.length} produits disponibles.`);
}

migrate().catch((error) => {
  console.error("Échec de la migration Neon :", error);
  process.exitCode = 1;
});
