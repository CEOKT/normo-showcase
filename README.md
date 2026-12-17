# Normo: engineering showcase

Three self-contained, secret-free modules taken from the production codebase of **[Normo](https://normoapp.com)**, a sleep, energy and habit-tracking app I built on my own (React Native client, Node.js backend), live on [Google Play](https://play.google.com/store/apps/details?id=com.ceokt.normo) and the App Store (Türkiye).

This is not a copy of the app. It shows the engineering decisions behind it: security boundaries, safe defaults and pure logic that can be tested.

---

## Modules

### 1. `src/admob-ssv`: rewarded-ad verification
A server-side verifier (SSV) that proves a rewarded ad was really watched.
- ECDSA/SHA-256 against Google's public key server
- Verifies the raw query-string slice (parsing and re-serialising breaks the signature)
- Web-safe base64 normalisation and a `key_id` cache for rotating keys
- A replay-protection pattern (`example.js`)

**Why it matters:** a reward granted without a verified signature is unverified money. The server does not trust the client.
(Normo has since removed ads; this module is kept as an example of the pattern.)

### 2. `src/revenuecat-webhook`: subscription event classification
A **pure function** that reduces a subscription webhook to a premium decision, plus a fail-closed handler.
- Events fall into three explicit sets: grant, revoke, ignore
- **Safe default:** an unknown event never changes premium status (events like `TEST` or `SUBSCRIBER_ALIAS` cannot grant premium by accident)
- A cancellation keeps premium until the paid period ends
- Fail-closed auth: with no shared secret configured, the endpoint returns 503 instead of staying open
- 8 unit tests (`node --test`)

**Why it matters:** this endpoint writes premium status, so "if unsure, do nothing" is the rule.

### 3. `src/analytics`: offline event queue without an SDK
Offline-tolerant event collection with no third-party analytics SDK.
- Batched sends; failed batches stay queued and are retried
- Bounded queue: on overflow, the newest events are kept
- Restores from persistent storage and survives corrupted records
- Storage is injected, so the logic is platform-independent and testable
- 5 unit tests

**Why it matters:** often what you need is smaller than an SDK. No bundle-size or privacy cost, and no lost events.

---

## Running the tests

```bash
node --test src/revenuecat-webhook src/analytics
```

Node 18+ (built-in test runner and `fetch`). No external dependencies; run `npm i express` for the Express examples.

---

## Not in this repository

On purpose: server secrets, the admin panel, auth and session design, the AI proxy, the database schema, translation files and the app itself. Those stay in the private repository. Every file here is secret-free and understandable on its own.

## License
MIT. See [LICENSE](LICENSE).
