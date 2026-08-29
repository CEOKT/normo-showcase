/**
 * offlineAnalyticsQueue — üçüncü taraf SDK'sız, çevrimdışı dayanıklı olay kuyruğu.
 *
 * NEDEN KENDİ KATMANIN
 * Bir mobil uygulamada olayları (funnel adımları, retention sinyalleri)
 * toplamak için üçüncü taraf SDK şart değil ve genelde istenmez: her SDK
 * paket boyutu, gizlilik yükü ve senin görmediğin ağ trafiği getirir. İhtiyaç
 * çoğu zaman basittir — olayları biriktir, toplu gönder, ağ yoksa kaybetme.
 *
 * BU MODÜL
 * - Olaylar bellekte + kalıcı depoda (AsyncStorage vb.) birikir.
 * - Toplu (batch) gönderilir; her olay için ayrı istek değil.
 * - Gönderim başarısızsa kuyrukta KALIR, sonra yeniden denenir.
 * - Kuyruk sınırlı: taşarsa en eskiler düşer (bellek koruması), en yeniler
 *   korunur — funnel'da son adımlar daha bilgilendiricidir.
 *
 * Depolama enjekte ediliyor (storage arayüzü), böylece platformdan bağımsız
 * ve test edilebilir. Bir gerçek üretim uygulamasından (Normo) çıkarılmıştır.
 */

const MAX_QUEUE = 500;
const BATCH = 50;

/**
 * @param {object} cfg
 * @param {(events: object[]) => Promise<void>} cfg.gonder Toplu gönderim; hata fırlatırsa kuyrukta kalır.
 * @param {{get: (k:string)=>Promise<string|null>, set:(k:string,v:string)=>Promise<void>}} cfg.storage
 * @param {string} [cfg.anahtar]
 */
function createAnalyticsQueue({ gonder, storage, anahtar = "analytics_queue" }) {
  let queue = [];
  let flushing = false;
  let restored = false;

  async function restore() {
    if (restored) return;
    restored = true;
    try {
      const ham = await storage.get(anahtar);
      const parsed = ham ? JSON.parse(ham) : null;
      if (Array.isArray(parsed)) queue = parsed.slice(-MAX_QUEUE);
    } catch {
      /* bozuk kayıt: boş başla, tek satır yüzünden her şeyi kaybetme */
    }
  }

  async function persist() {
    try {
      await storage.set(anahtar, JSON.stringify(queue));
    } catch {
      /* yazamamak sessiz: olay zaten bellekte, sonraki flush'ta denenecek */
    }
  }

  async function track(name, props = {}) {
    await restore();
    queue.push({ name, props, ts: Date.now() });
    // Taşarsa en YENİleri koru; funnel'da son adımlar daha değerli.
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    await persist();
  }

  /**
   * Kuyruğu partiler hâlinde gönderir. Bir parti başarısızsa DURUR ve
   * kalanı kuyrukta bırakır — sıra korunur, veri kaybolmaz.
   */
  async function flush() {
    await restore();
    if (flushing || queue.length === 0) return;
    flushing = true;
    try {
      while (queue.length > 0) {
        const parca = queue.slice(0, BATCH);
        await gonder(parca); // hata fırlatırsa aşağıdaki satıra gelinmez
        queue = queue.slice(parca.length);
        await persist();
      }
    } catch {
      // Ağ yoksa sessiz kal: kuyruk duruyor, bir sonraki flush'ta devam.
    } finally {
      flushing = false;
    }
  }

  return { track, flush };
}

module.exports = { createAnalyticsQueue, MAX_QUEUE, BATCH };
