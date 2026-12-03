const { afterEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { handleRequest } = require("./app");

const originalDatabaseUrl = process.env.DATABASE_URL;

afterEach(() => {
  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
});

test("health endpoint works without a database connection", async () => {
  delete process.env.DATABASE_URL;
  const response = await handleRequest(
    new Request("http://localhost:4000/api/health"),
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("catalog endpoint explains when Neon is not configured", async () => {
  delete process.env.DATABASE_URL;
  const response = await handleRequest(
    new Request("http://localhost:4000/api/products"),
  );

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /DATABASE_URL/);
});

test("API preflight requests are accepted", async () => {
  const response = await handleRequest(
    new Request("http://localhost:4000/api/products", { method: "OPTIONS" }),
  );

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
});
