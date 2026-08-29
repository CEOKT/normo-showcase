/**
 * RevenueCat webhook handler örneği.
 *
 * İki güvenlik katmanı, ikisi de FAIL-CLOSED:
 *
 * 1. YETKİ — RevenueCat panelinde ayarlanan paylaşılan sır (Authorization
 *    header) doğrulanır. Sır tanımsızsa uç 503 döner, "herkese açık" hâle
 *    GELMEZ. Bu uç premium YAZIYOR; korumasız kalırsa herkes sahte olay
 *    gönderip istediği kullanıcıya premium verebilir.
 *
 * 2. SINIFLANDIRMA — classifyRevenueCatEvent güvenli varsayılanla çalışır
 *    (bkz. classifyEvent.js). Tanımadığı olay premium durumunu değiştirmez.
 */

const express = require("express");
const { classifyRevenueCatEvent } = require("./classifyEvent");

const app = express();
app.use(express.json());

const WEBHOOK_AUTH = process.env.REVENUECAT_WEBHOOK_AUTH;

app.post("/revenuecat-webhook", async (req, res) => {
  // 1. Yetki — fail-closed
  if (!WEBHOOK_AUTH) {
    // Sır ortamda yoksa açık kalmaktansa reddet.
    return res.status(503).json({ ok: false, error: "webhook yapılandırılmamış" });
  }
  if (req.get("authorization") !== WEBHOOK_AUTH) {
    return res.status(401).json({ ok: false, error: "yetkisiz" });
  }

  const event = req.body?.event || {};
  const userId = event.app_user_id;
  if (!userId) {
    return res.status(400).json({ ok: false, error: "app_user_id yok" });
  }

  // 2. Sınıflandırma — saf, güvenli varsayılan
  const karar = classifyRevenueCatEvent(event);

  if (karar.action === "ignore") {
    // 200 dönüyoruz ki RevenueCat yeniden denemesin; ama hiçbir şey yazmıyoruz.
    return res.status(200).json({ ok: true, ignored: true });
  }

  // await setServerPremium(userId, karar.isPremium, karar.expiresAtMs);
  console.log(
    `[webhook] ${userId} → premium=${karar.isPremium} (${karar.action})`,
  );

  return res.status(200).json({ ok: true });
});

module.exports = app;
