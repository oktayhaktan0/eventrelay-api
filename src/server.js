import { createServer } from "node:http";
import { EventRelay } from "./relay.js";

const relay = new EventRelay();
const port = Number(process.env.PORT || 3000);

function send(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function body(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 1_000_000) throw new Error("request body exceeds 1 MB");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

const server = createServer(async (request, response) => {
  try {
    if (request.method === "GET" && request.url === "/health") return send(response, 200, { status: "ok" });
    if (request.method === "GET" && request.url === "/deliveries") return send(response, 200, { data: relay.listDeliveries() });
    if (request.method === "POST" && request.url === "/subscriptions") return send(response, 201, relay.addSubscription(await body(request)));
    if (request.method === "POST" && request.url === "/events") {
      const input = await body(request);
      const idempotencyKey = request.headers["idempotency-key"];
      return send(response, 202, await relay.publish({ ...input, idempotencyKey }));
    }
    return send(response, 404, { error: "not_found" });
  } catch (error) {
    return send(response, 400, { error: error instanceof Error ? error.message : "invalid_request" });
  }
});

server.listen(port, () => console.log(`EventRelay listening on http://localhost:${port}`));
