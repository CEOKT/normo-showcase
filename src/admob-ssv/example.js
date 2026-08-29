/**
 * AdMob SSV doğrulayıcının Express ile kullanımı + replay koruması.
 *
 * Doğrulama imzayı kontrol eder ama AYNI callback'in iki kez gelmesini
 * engellemez — Google ağ koşullarında tekrar deneyebilir. Bu yüzden her
 * transaction_id yalnızca BİR kez ödüllendirilmeli. Aşağıda bellek içi bir
 * örnek var; üretimde bunu kalıcı bir depoda (DB, Redis) tut.
 */

const express = require("express");
const { verifyAdmobSsv } = require("./admobSsvVerifier");

const app = express();

// Ödüllendirilmiş işlemler — üretimde kalıcı depo kullan.
const odullendirilen = new Set();

app.get("/admob-ssv", async (req, res) => {
  // Ham query string şart: req.query parse edilmiş hâli, imzayı bozar.
  const rawQuery = req.url.split("?")[1] || "";

  const sonuc = await verifyAdmobSsv(rawQuery);
  if (!sonuc.ok) {
    console.warn("[admob-ssv] reddedildi:", sonuc.reason);
    // Google 200 dışını başarısızlık sayıp yeniden dener; reddi de 200 dönüp
    // ama ödül VERMEYEREK bildiriyoruz.
    return res.status(200).send("gecersiz");
  }

  const txId = sonuc.params.get("transaction_id");
  const userId = sonuc.params.get("user_id"); // client SSV'de custom data olarak yollar

  // ── REPLAY KORUMASI ──
  if (txId && odullendirilen.has(txId)) {
    return res.status(200).send("zaten islendi");
  }
  if (txId) odullendirilen.add(txId);

  // Buraya ödül mantığı: userId'ye kredi ekle, premium ver, vb.
  console.log(`[admob-ssv] doğrulandı → ödül: user=${userId} tx=${txId}`);

  return res.status(200).send("ok");
});

module.exports = app;
