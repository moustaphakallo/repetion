require("dotenv").config({ path: require("node:path").join(__dirname, "../.env") });

const { createServer } = require("node:http");
const { handleRequest } = require("./app");

const port = Number(process.env.PORT) || 4000;

const server = createServer(async (incoming, outgoing) => {
  const chunks = [];
  for await (const chunk of incoming) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const headers = new Headers();

  for (const [name, value] of Object.entries(incoming.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, item);
    } else if (value) {
      headers.set(name, value);
    }
  }

  const init = { method: incoming.method, headers };
  if (body.length && incoming.method !== "GET" && incoming.method !== "HEAD") {
    init.body = body;
    init.duplex = "half";
  }

  try {
    const request = new Request(
      `http://${headers.get("host")}${incoming.url}`,
      init,
    );
    const response = await handleRequest(request);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error("Erreur du serveur HTTP :", error);
    outgoing.writeHead(500, {
      "Content-Type": "application/json; charset=utf-8",
    });
    outgoing.end(JSON.stringify({ error: "Erreur interne du serveur." }));
  }
});

server.listen(port, () => {
  console.log(`API PocketShop sur http://localhost:${port}`);
});