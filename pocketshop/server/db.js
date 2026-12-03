const { neon } = require("@neondatabase/serverless");

let connection;
let connectionString;

function getSql() {
  const currentConnectionString = process.env.DATABASE_URL;
  if (!currentConnectionString) {
    const error = new Error(
      "DATABASE_URL absent. Configurez la connexion PostgreSQL Neon dans pocketshop/.env.",
    );
    error.statusCode = 503;
    throw error;
  }

  if (!connection || connectionString !== currentConnectionString) {
    connection = neon(currentConnectionString);
    connectionString = currentConnectionString;
  }
  return connection;
}

module.exports = getSql;