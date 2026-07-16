import { createHmac, randomUUID } from "node:crypto";

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function signPayload(secret, timestamp, body) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export class EventRelay {
  #subscriptions = new Map();
  #events = new Map();
  #deliveries = [];
  #transport;
  #retryDelays;

  constructor({ transport = fetch, retryDelays = [0, 250, 1000] } = {}) {
    this.#transport = transport;
    this.#retryDelays = retryDelays;
  }

  addSubscription({ eventType, url, secret }) {
    if (!eventType || !url || !secret) throw new Error("eventType, url and secret are required");
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error("subscription URL must use HTTP or HTTPS");
    const subscription = { id: randomUUID(), eventType, url: parsed.toString(), secret };
    this.#subscriptions.set(subscription.id, subscription);
    return { ...subscription, secret: undefined };
  }

  async publish({ type, payload, idempotencyKey }) {
    if (!type || !idempotencyKey) throw new Error("type and idempotencyKey are required");
    if (this.#events.has(idempotencyKey)) return { ...this.#events.get(idempotencyKey), duplicate: true };

    const event = { id: randomUUID(), type, payload, idempotencyKey, createdAt: new Date().toISOString() };
    this.#events.set(idempotencyKey, event);
    const targets = [...this.#subscriptions.values()].filter((item) => item.eventType === type);
    const deliveries = await Promise.all(targets.map((subscription) => this.#deliver(event, subscription)));
    return { eventId: event.id, duplicate: false, deliveries };
  }

  listDeliveries() {
    return this.#deliveries.map((delivery) => ({ ...delivery }));
  }

  async #deliver(event, subscription) {
    const body = JSON.stringify({ id: event.id, type: event.type, data: event.payload, createdAt: event.createdAt });
    let lastStatus = 0;

    for (let attempt = 1; attempt <= this.#retryDelays.length; attempt += 1) {
      await sleep(this.#retryDelays[attempt - 1]);
      const timestamp = Math.floor(Date.now() / 1000).toString();
      try {
        const response = await this.#transport(subscription.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-eventrelay-id": event.id,
            "x-eventrelay-timestamp": timestamp,
            "x-eventrelay-signature": `sha256=${signPayload(subscription.secret, timestamp, body)}`,
          },
          body,
        });
        lastStatus = response.status;
        if (response.ok) return this.#record(event, subscription, attempt, "delivered", lastStatus);
      } catch {
        lastStatus = 0;
      }
    }

    return this.#record(event, subscription, this.#retryDelays.length, "failed", lastStatus);
  }

  #record(event, subscription, attempts, status, responseStatus) {
    const delivery = { id: randomUUID(), eventId: event.id, subscriptionId: subscription.id, attempts, status, responseStatus };
    this.#deliveries.push(delivery);
    return delivery;
  }
}
