/**
 * offlineAnalyticsQueue testleri — çalıştırma: node --test
 *
 * Depolama enjekte edilebildiği için bellek içi sahte bir storage yeterli;
 * cihaz gerekmiyor.
 */

const { test } = require("node:test");
const assert = require("node:assert");
const { createAnalyticsQueue } = require("./offlineQueue");

function sahteStorage() {
  const m = new Map();
  return {
    get: async (k) => (m.has(k) ? m.get(k) : null),
    set: async (k, v) => void m.set(k, v),
    _dump: () => m,
  };
}

test("olaylar toplu gönderiliyor", async () => {
  const gonderilen = [];
  const q = createAnalyticsQueue({
    storage: sahteStorage(),
    gonder: async (parca) => void gonderilen.push(...parca),
  });
  await q.track("a");
  await q.track("b");
  await q.flush();
  assert.equal(gonderilen.length, 2);
});

test("gönderim başarısızsa kuyrukta kalıyor", async () => {
  let denendi = 0;
  const q = createAnalyticsQueue({
    storage: sahteStorage(),
    gonder: async () => {
      denendi++;
      throw new Error("ağ yok");
    },
  });
  await q.track("a");
  await q.flush(); // patlar
  await q.flush(); // yeniden dener
  assert.equal(denendi, 2); // olay kaybolmadı, tekrar denendi
});

test("ağ gelince kaldığı yerden gönderiyor", async () => {
  let agVar = false;
  const gonderilen = [];
  const q = createAnalyticsQueue({
    storage: sahteStorage(),
    gonder: async (parca) => {
      if (!agVar) throw new Error("ağ yok");
      gonderilen.push(...parca);
    },
  });
  await q.track("a");
  await q.flush(); // başarısız
  agVar = true;
  await q.flush(); // başarılı
  assert.equal(gonderilen.length, 1);
});

test("kalıcı depodan geri yükleniyor", async () => {
  const storage = sahteStorage();
  const q1 = createAnalyticsQueue({ storage, gonder: async () => {} });
  await q1.track("kalici");

  // Yeni örnek, aynı depo → uygulama yeniden açılmış gibi
  const gonderilen = [];
  const q2 = createAnalyticsQueue({
    storage,
    gonder: async (parca) => void gonderilen.push(...parca),
  });
  await q2.flush();
  assert.equal(gonderilen.length, 1);
  assert.equal(gonderilen[0].name, "kalici");
});

test("bozuk kayıt her şeyi kaybettirmiyor", async () => {
  const storage = sahteStorage();
  await storage.set("analytics_queue", "{bozuk json");
  const q = createAnalyticsQueue({ storage, gonder: async () => {} });
  await q.track("yeni"); // patlamamalı
  assert.ok(true);
});
