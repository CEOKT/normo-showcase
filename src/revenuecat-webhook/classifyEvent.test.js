/**
 * classifyRevenueCatEvent testleri.
 *
 * Webhook mantığının saf olmasının sebebi bu dosya: premium kararını cihaz,
 * ağ ya da DB olmadan doğrulayabilmek. Buradaki her senaryo gerçek bir
 * güvenlik ya da doğruluk kaygısını belgeliyor.
 *
 * Çalıştırma: node --test  (Node 18+)
 */

const { test } = require("node:test");
const assert = require("node:assert");
const { classifyRevenueCatEvent } = require("./classifyEvent");

const SIMDI = 1_700_000_000_000;
const gelecek = SIMDI + 86_400_000;
const gecmis = SIMDI - 86_400_000;

test("ilk satın alma premium veriyor", () => {
  const r = classifyRevenueCatEvent(
    { type: "INITIAL_PURCHASE", expiration_at_ms: gelecek },
    SIMDI,
  );
  assert.equal(r.action, "grant");
  assert.equal(r.isPremium, true);
});

test("süresi geçmiş yenileme premium vermiyor", () => {
  const r = classifyRevenueCatEvent(
    { type: "RENEWAL", expiration_at_ms: gecmis },
    SIMDI,
  );
  assert.equal(r.isPremium, false);
});

test("iptal, süre dolana kadar premium bırakıyor", () => {
  // İptal ettiği an premiumun kesilmesi, ödediği süreyi çalmak olurdu.
  const r = classifyRevenueCatEvent(
    { type: "CANCELLATION", expiration_at_ms: gelecek },
    SIMDI,
  );
  assert.equal(r.action, "grant");
  assert.equal(r.isPremium, true);
});

test("iade premium geri alıyor", () => {
  const r = classifyRevenueCatEvent({ type: "REFUND" }, SIMDI);
  assert.equal(r.action, "revoke");
  assert.equal(r.isPremium, false);
});

test("TEST olayı premium durumuna DOKUNMUYOR", () => {
  // Panelden gönderilen test olayı üretimde premium yazmamalı.
  const r = classifyRevenueCatEvent(
    { type: "TEST", expiration_at_ms: gelecek },
    SIMDI,
  );
  assert.equal(r.action, "ignore");
  assert.equal(r.isPremium, undefined);
});

test("bilinmeyen olay güvenli varsayılana düşüyor", () => {
  const r = classifyRevenueCatEvent(
    { type: "SUBSCRIBER_ALIAS" },
    SIMDI,
  );
  assert.equal(r.action, "ignore");
});

test("tür yoksa da dokunmuyor", () => {
  assert.equal(classifyRevenueCatEvent({}, SIMDI).action, "ignore");
});

test("süresiz satın alma (expiration yok) aktif sayılıyor", () => {
  const r = classifyRevenueCatEvent({ type: "NON_RENEWING_PURCHASE" }, SIMDI);
  assert.equal(r.isPremium, true);
});
