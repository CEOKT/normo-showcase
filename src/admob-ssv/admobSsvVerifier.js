/**
 * admobSsvVerifier — AdMob ödüllü reklam Sunucu Tarafı Doğrulaması (SSV).
 *
 * PROBLEM
 * Ödüllü reklamda ödül istemci tarafında verilirse, kullanıcı isteği taklit
 * edip reklamı izlemeden ödül (kredi, premium hak) alabilir. Google bunu
 * çözmek için SSV sunar: reklam tamamlanınca Google, SENİN sunucuna imzalı
 * bir callback atar. İmza doğrulanmadan verilen ödül, doğrulanmamış paradır.
 *
 * BU MODÜL
 * Callback'i, Google'ın açık anahtar sunucusundan çekilen anahtarlarla
 * ECDSA/SHA-256 üzerinden doğrular. Hiçbir sır tutmaz — doğrulama tamamen
 * açık anahtar kriptografisi. Anahtarlar döner (rotate), o yüzden key_id'ye
 * göre önbelleklenir ve bilinmeyen key_id'de yeniden çekilir.
 *
 * TASARIM KARARLARI
 * - İmzalanan içerik, query string'in `signature` ve `key_id`'DEN ÖNCEki
 *   ham hâli. Parse edilip yeniden birleştirilirse imza bozulur; ham dilim
 *   kullanılır.
 * - Google web-safe base64 gönderir (`-`/`_`), Node standart base64 bekler;
 *   normalize edilir.
 * - Replay koruması çağırana bırakılır: doğrulanmış her (transaction_id)
 *   yalnızca bir kez ödüllendirilmeli. Örnek altta.
 *
 * Bir gerçek üretim uygulamasından (Normo) çıkarılmıştır.
 */

const crypto = require("crypto");

const ADMOB_KEY_URL =
  "https://www.gstatic.com/admob/reward/verifier-keys.json";
const ADMOB_KEY_TTL_MS = 24 * 60 * 60 * 1000; // anahtarlar günde bir tazelenir

let keyCache = { fetchedAt: 0, keys: new Map() };

/**
 * key_id'ye karşılık gelen PEM açık anahtarı döndürür.
 * Önbellek bayatsa veya key_id bilinmiyorsa anahtar sunucusundan yeniden çeker
 * (anahtarlar döndüğü için bilinmeyen id normaldir, hata değil).
 */
async function getVerifierKey(keyId) {
  const id = String(keyId);
  const fresh = Date.now() - keyCache.fetchedAt < ADMOB_KEY_TTL_MS;
  if (fresh && keyCache.keys.has(id)) return keyCache.keys.get(id);

  const resp = await fetch(ADMOB_KEY_URL);
  if (!resp.ok) throw new Error(`anahtar sunucusu ${resp.status}`);
  const json = await resp.json();

  const map = new Map();
  for (const k of json?.keys || []) {
    if (k?.keyId != null && k?.pem) map.set(String(k.keyId), k.pem);
  }
  keyCache = { fetchedAt: Date.now(), keys: map };
  return map.get(id);
}

/**
 * ECDSA/SHA-256 imza doğrulaması.
 * @param {string} content İmzalanan ham içerik (query string dilimi).
 * @param {string} signatureB64 web-safe base64 imza.
 * @param {string} pem Google'ın açık anahtarı.
 * @returns {boolean}
 */
function verifySignature(content, signatureB64, pem) {
  const normalized = signatureB64.replace(/-/g, "+").replace(/_/g, "/");
  const sig = Buffer.from(normalized, "base64");
  const verifier = crypto.createVerify("SHA256");
  verifier.update(content, "utf8");
  verifier.end();
  return verifier.verify(pem, sig); // EC anahtar + DER imza (Node varsayılanı)
}

/**
 * Ham SSV callback URL'ini doğrular.
 *
 * AdMob callback biçimi:
 *   https://sunucun/ssv?<veri>&signature=<sig>&key_id=<id>
 * İmza, `signature=`'DAN ÖNCEsine kadar olan query string'i kapsar.
 *
 * @param {string} rawQuery `?`'den sonraki ham query string.
 * @returns {Promise<{ok: boolean, reason?: string, params?: URLSearchParams}>}
 */
async function verifyAdmobSsv(rawQuery) {
  const sigIndex = rawQuery.indexOf("&signature=");
  if (sigIndex === -1) {
    return { ok: false, reason: "imza yok" };
  }

  // İmzalanan içerik: signature'dan ÖNCEsi. Parse edilmiş param'lardan
  // yeniden kurulursa sıra/escaping değişir ve imza bozulur.
  const signedContent = rawQuery.slice(0, sigIndex);
  const params = new URLSearchParams(rawQuery);

  const signature = params.get("signature");
  const keyId = params.get("key_id");
  if (!signature || !keyId) {
    return { ok: false, reason: "signature/key_id eksik" };
  }

  const pem = await getVerifierKey(keyId);
  if (!pem) {
    return { ok: false, reason: `bilinmeyen key_id: ${keyId}` };
  }

  const gecerli = verifySignature(signedContent, signature, pem);
  if (!gecerli) {
    return { ok: false, reason: "imza doğrulanmadı" };
  }

  return { ok: true, params };
}

module.exports = { verifyAdmobSsv, verifySignature, getVerifierKey };
