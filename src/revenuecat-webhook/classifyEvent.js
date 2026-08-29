/**
 * classifyRevenueCatEvent — abonelik webhook olayını premium kararına indirger.
 *
 * PROBLEM
 * RevenueCat, satın alma/yenileme/iptal dışında TEST, SUBSCRIBER_ALIAS,
 * TRANSFER gibi bilgilendirme olayları da gönderir. Naif bir handler
 * ("bilinmeyen olay = premium ver") bu olaylarla yanlışlıkla premium yazar —
 * hatta RevenueCat panelinden gönderilen bir TEST olayı bile.
 *
 * TASARIM KARARI: GÜVENLİ VARSAYILAN
 * Olaylar AÇIKÇA üç kümeye ayrılır: ver, geri al, dokunma. Tanımadığımız her
 * olay "dokunma" (premium durumunu değiştirme). Bu, "önce doğru olanı yap,
 * emin değilsen hiçbir şey yapma" ilkesinin webhook karşılığı.
 *
 * Bu SAF bir fonksiyon: yan etkisi yok, cihaz/DB gerektirmez, birebir test
 * edilebilir (bkz. classifyEvent.test.js). Yetkilendirme ve yazma ayrı katman.
 *
 * Bir gerçek üretim uygulamasından (Normo) çıkarılmıştır.
 */

const REVOKE = new Set(["EXPIRATION", "BILLING_ISSUE", "REFUND"]);
const GRANT = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "UNCANCELLATION",
  "PRODUCT_CHANGE",
  "NON_RENEWING_PURCHASE",
  "SUBSCRIPTION_EXTENDED",
]);

/**
 * @param {object} event RevenueCat webhook `event` gövdesi.
 * @param {number} [now] Şu anki zaman (ms) — test için enjekte edilebilir.
 * @returns {{action: "grant"|"revoke"|"ignore", isPremium?: boolean, expiresAtMs: number|null}}
 */
function classifyRevenueCatEvent(event, now = Date.now()) {
  const type = String(event?.type || "").toUpperCase();
  const expiresAtMs =
    typeof event?.expiration_at_ms === "number"
      ? event.expiration_at_ms
      : null;

  if (REVOKE.has(type)) {
    return { action: "revoke", isPremium: false, expiresAtMs };
  }

  if (GRANT.has(type)) {
    // Süre bilgisi varsa ona güven; yoksa (süresiz satın alma) aktif say.
    const isPremium = expiresAtMs !== null ? expiresAtMs > now : true;
    return { action: "grant", isPremium, expiresAtMs };
  }

  if (type === "CANCELLATION") {
    // İptal etse bile ödediği süre dolana kadar premium kalır.
    const isPremium = expiresAtMs !== null ? expiresAtMs > now : false;
    return { action: "grant", isPremium, expiresAtMs };
  }

  // TEST, SUBSCRIBER_ALIAS, TRANSFER, bilinmeyen: premium durumuna DOKUNMA.
  return { action: "ignore", expiresAtMs };
}

module.exports = { classifyRevenueCatEvent, REVOKE, GRANT };
