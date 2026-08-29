# Normo — Engineering Showcase

Bu depo, [Normo](https://play.google.com/store) uygulamasının üretim kod
tabanından çıkarılmış, **kendi başına çalışan ve sırsız** üç bileşen içerir.
Amaç uygulamanın kopyasını paylaşmak değil — üretim sisteminde alınan
**mühendislik kararlarını** göstermek: güvenlik sınırları, güvenli
varsayılanlar ve test edilebilir saf mantık.

> Normo, 8 ayda tek kişi tarafından geliştirilen bir uyku/enerji uygulaması
> (React Native + Node). Bu bileşenler o gerçek sistemden alınmıştır; oyuncak
> örnekler değil.

---

## Bileşenler

### 1. `src/admob-ssv` — AdMob ödül doğrulaması
Ödüllü reklamın **gerçekten izlendiğini** sunucuda kanıtlayan SSV doğrulayıcı.
- ECDSA/SHA-256, Google'ın açık anahtar sunucusuna karşı
- İmzalanan içeriği ham query string diliminden alır (parse edilirse imza bozulur)
- Web-safe base64 normalizasyonu, dönen anahtarlar için key_id önbelleği
- Replay koruması deseni (`example.js`)

**Neden ilginç:** İstemciye güvenmeyen bir para/ödül sınırı. İmza doğrulanmadan
verilen ödül, doğrulanmamış paradır.

### 2. `src/revenuecat-webhook` — abonelik olayı sınıflandırması
Abonelik webhook'unu premium kararına indirgeyen **saf fonksiyon** + fail-closed
handler.
- Olaylar açıkça üç kümeye: ver / geri al / dokunma
- **Güvenli varsayılan:** tanınmayan olay premium durumunu değiştirmez
  (TEST, SUBSCRIBER_ALIAS gibi olaylar yanlışlıkla premium yazamaz)
- İptal, ödenen süre dolana kadar premiumu korur
- Yetki fail-closed: paylaşılan sır yoksa uç 503, "açık" değil
- 8 birim testi (`node --test`)

**Neden ilginç:** Bu uç premium *yazıyor*. "Emin değilsen hiçbir şey yapma"
ilkesinin webhook karşılığı.

### 3. `src/analytics` — SDK'sız çevrimdışı olay kuyruğu
Üçüncü taraf analitik SDK'sı olmadan, çevrimdışı dayanıklı olay toplama.
- Toplu gönderim, başarısızsa kuyrukta kalır ve yeniden denenir
- Sınırlı kuyruk: taşarsa en yeniler korunur
- Kalıcı depodan geri yükleme, bozuk kayda karşı dayanıklı
- Depolama enjekte edilebilir → platformdan bağımsız, test edilebilir
- 5 birim testi

**Neden ilginç:** İhtiyaç çoğu zaman bir SDK'dan küçüktür. Paket boyutu ve
gizlilik yükü olmadan, kaybolmayan olay toplama.

---

## Çalıştırma

```bash
node --test src/revenuecat-webhook src/analytics
```

Node 18+ (yerleşik test koşucusu ve `fetch`). Harici bağımlılık yok; Express
örnekleri için `npm i express`.

---

## Bu depoda OLMAYAN

Bilinçli olarak yok: sunucu sırları, admin paneli, kimlik/oturum mimarisi,
AI proxy, veritabanı şeması, çeviri dosyaları ve uygulamanın kendisi. Bunlar
özel depoda kalır. Buradaki her dosya sırsızdır ve tek başına anlaşılır.

## Lisans
MIT — bkz. [LICENSE](LICENSE).
