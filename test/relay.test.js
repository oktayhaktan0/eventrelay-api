import assert from "node:assert/strict";
import test from "node:test";
import { EventRelay, signPayload } from "../src/relay.js";

test("signs payloads deterministically", () => {
  assert.equal(signPayload("secret", "1700000000", "{}"), signPayload("secret", "1700000000", "{}"));
  assert.notEqual(signPayload("other", "1700000000", "{}"), signPayload("secret", "1700000000", "{}"));
});

test("delivers matching events and preserves idempotency", async () => {
  const calls = [];
  const transport = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 204 };
  };
  const relay = new EventRelay({ transport, retryDelays: [0] });
  relay.addSubscription({ eventType: "invoice.paid", url: "https://example.com/hooks", secret: "test-secret" });

  const first = await relay.publish({ type: "invoice.paid", payload: { amount: 42 }, idempotencyKey: "invoice-42" });
  const duplicate = await relay.publish({ type: "invoice.paid", payload: { amount: 42 }, idempotencyKey: "invoice-42" });

  assert.equal(first.duplicate, false);
  assert.equal(first.deliveries[0].status, "delivered");
  assert.equal(duplicate.duplicate, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].options.headers["x-eventrelay-signature"], /^sha256=[a-f0-9]{64}$/);
});

test("retries unsuccessful deliveries", async () => {
  let attempts = 0;
  const relay = new EventRelay({
    transport: async () => ({ ok: ++attempts === 3, status: attempts === 3 ? 200 : 503 }),
    retryDelays: [0, 0, 0],
  });
  relay.addSubscription({ eventType: "build.failed", url: "https://example.com/hooks", secret: "secret" });
  const result = await relay.publish({ type: "build.failed", payload: {}, idempotencyKey: "build-7" });
  assert.equal(result.deliveries[0].attempts, 3);
  assert.equal(result.deliveries[0].status, "delivered");
});
