# EventRelay API

[![CI](https://github.com/oktayhaktan0/eventrelay-api/actions/workflows/ci.yml/badge.svg)](https://github.com/oktayhaktan0/eventrelay-api/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

EventRelay is a compact webhook delivery service for applications that need signed events, idempotent publishing and bounded retries without a large dependency footprint. The API is implemented with the Node.js standard library and runs locally or in a minimal Docker image.

## Capabilities

- Event-type subscriptions
- HMAC-SHA256 request signatures
- Idempotency keys for duplicate protection
- Configurable retry schedules
- Delivery history and health endpoints
- One-megabyte request limit
- Zero runtime dependencies

## Run locally

```bash
npm ci
npm start
```

Create a subscription:

```bash
curl -X POST http://localhost:3000/subscriptions \
  -H 'content-type: application/json' \
  -d '{"eventType":"invoice.paid","url":"https://example.com/webhooks","secret":"replace-me"}'
```

Publish an event:

```bash
curl -X POST http://localhost:3000/events \
  -H 'content-type: application/json' \
  -H 'idempotency-key: invoice-42' \
  -d '{"type":"invoice.paid","payload":{"invoiceId":"inv_42"}}'
```

## Verify signatures

Compute `HMAC_SHA256(secret, timestamp + "." + rawBody)` and compare it with the hexadecimal value in `x-eventrelay-signature`. Always use a constant-time comparison in production consumers.

## Docker

```bash
docker build -t eventrelay-api .
docker run --rm -p 3000:3000 eventrelay-api
```

## Production roadmap

This repository keeps state in memory to make the delivery semantics easy to inspect. A production deployment can replace the stores with PostgreSQL and a durable queue while preserving the same relay interface.

## Development

```bash
npm run check
npm test
```

## License

MIT © [Oktay Haktan](https://github.com/oktayhaktan0)
