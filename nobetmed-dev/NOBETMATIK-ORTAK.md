# dupcii ↔ NöbetMatik PRO: ortak çalışma kurulumu (tek seferlik)

Bu dosya **NöbetMatik PRO tarafında çalışan Claude** içindir. Hesapla geçiş orada zaten kurulu ve çalışıyor. Bu kurulum onun üstüne bir kez yapılır. Sonradan açılan hastane, birim ve listeler için **NöbetMatik'te yeniden kurulum, ayar ya da kod değişikliği gerekmez**: eşlemeyi ve kararları dupcii tutar.

| Dosya | Ne yapacaksın |
|---|---|
| `gecis.php` | Eskisinin **üzerine yaz**. Kurallarını değiştirme. Önce fark al: bu dosyada kendi değişikliğin varsa dur ve site sahibine sor. |
| `ortak.php` | Yeni, aynı klasöre kopyala. **Dokunma.** |
| `ortak-baglanti.php` | Yeni. İçi örnektir; 8 işlevin **yalnız içini** NöbetMatik'in koduna göre yaz. |
| `deneme-site.php`, `gecis-baglanti-ornek.php` | Sahte üyeli çalışan örnek. Siteye **yüklenmez**. |

`gecis-baglanti.php` dosyana, geçiş ayarlarına ve ortak anahtara **dokunma**. `gecis.php`, iki yeni dosya yanındaysa onları kendiliğinden yükler; yeni adres ya da anahtar yoktur. Tablolar (`ortak_liste`, `ortak_istek`) ilk kullanımda oluşur.

## 1. Ne kuruyoruz

1. **Liste:** dupcii'deki aylık nöbet listesi (Google E-Tablolar, Excel, canlı tablo) her değişiklikte NöbetMatik'e gelir ve orada **salt okunur** görünür.
2. **Birim:** dupcii servis listesini okur, sistem yöneticisi onaylayınca (ya da otomatik ayarı açıksa) eksik servisi NöbetMatik'te açar.
3. **Sorumlu:** Bir tarafta sorumlu olan kişi diğerinde de aynı birimin sorumlusu yapılabilir.
4. **Aynı e-posta:** Kişi şifre girmeden hesabını bağlar. E-posta kutusunun kendisinde olduğu 6 haneli kodla kanıtlanır.

### Değişmez kurallar
- **Bir ayın tek kaynağı vardır.** dupcii'den gelen ay NöbetMatik'te düzenlenemez, dağıtılamaz, dupcii'ye geri aktarılamaz. dupcii gönderimi kapatınca ay serbest kalır.
- NöbetMatik'te hazırlanmış çizelge **silinmez**, üstüne yazılmaz. `ort_ay_dolu` doğruysa dupcii gönderimi durdurur ve sorumluya sorar.
- **Sistem yöneticiliği asla verilmez.** `ort_sorumlu_ekle` yalnız o servisin sorumluluğunu ekler, var olan başka yetkiyi değiştirmez.
- E-posta eşitliği tek başına hesap açmaz. `ort_eposta_kanitli` yalnız gerçekten kanıtlanmış (doğrulama bağlantısı, Google) ve **sonradan değişmemiş** adres için `true` döner; emin değilsen `false` yaz.
- Listede ad, unvan ve nöbet bilgisi gelir. E-posta, telefon, T.C. kimlik no ve hasta bilgisi gelmez.

## 2. Dolduracağın işlevler (`ortak-baglanti.php`)

| İşlev | Dönen |
|---|---|
| `ort_servisler()` | Etkin servislerin hepsi: `[['id','name','hospital','sorumlular' => [['name','email']]]]`. `id`, `gecis-baglanti.php`'deki `unit.id` ile **aynı** metin. Sistem yöneticisi `sorumlular`da yer almaz |
| `ort_servis_ac($ad, $hastane)` | Yeni servis numarası (metin). Aynı adlı hastane varsa onu kullan, yoksa aç |
| `ort_sorumlu_ekle($servis, $ad, $eposta, $unvan, $davet)` | Kişi numarası. Hesap yoksa rastgele şifreyle açar; `$davet` ise şifre belirleme e-postası gönderir |
| `ort_eposta_bul($eposta)` | Etkin kişinin numarası ya da `null`. Sistem yöneticisi hesabı için `null` |
| `ort_eposta_kanitli($id)` | `bool` |
| `ort_eposta_gonder($eposta, $konu, $metin)` | `bool`; gönderilemediyse `false` |
| `ort_ay_dolu($servis, $ym)` | O servis ve ayda NöbetMatik'te hazırlanmış çizelge var mı (`$ym` = `2026-12`) |
| `ort_liste_geldi($servis, $ym)` | Liste geldi / değişti / kalktı. Önbellek temizleme gibi işler; boş kalabilir |

## 3. Ekranlarda yapılacaklar

`ortak.php` şu işlevleri verir (önce `gecis-baglanti.php` ve `gecis.php` yüklenmeli):

1. **Çizelge sayfası:** `ort_ay_dupciiden($servis, $ym)` doğruysa kendi çizelgen yerine dupcii listesini göster. En kısası `echo ort_liste_html($servis, $ym)`; kendi tablonla çizeceksen `ort_liste_al($servis, $ym)`. Üstte "dupcii'den geliyor, burada değiştirilemez" yazsın.
2. **Sunucu tarafında kilit:** Aynı koşulda hücre kaydetme, otomatik dağıtım, ay silme / kopyalama ve "dupcii'ye aktar" işlemlerini **reddet** (yalnız düğmeyi gizlemek yetmez).
3. **Ay seçici:** `ort_aylar($servis)` içindeki aylar da listelensin.
4. **Üye görünümü** ("nöbetlerim", takvim): o ay için veriyi `ort_liste_al`'dan al. Kişinin satırı: `hesap` alanı dolu ise `gc_hesap($u)['sub']` ile eşleşen, değilse adı aynı olan **tek** kişi.
5. Bu ay için rapor, puantaj ya da istek ekranı varsa ya dupcii verisini kullansın ya da "bu ay dupcii'den geliyor" desin; boş / yanlış sonuç göstermesin.

## 4. Sözleşme (sunucudan sunucuya, POST JSON, `Authorization: Bearer <ortak anahtar>`)

Hazır yazıldı; bilgi için. Hata: `{"ok":false,"error":"…","kod":"…"}`.

| op | Gövde | Yanıt |
|---|---|---|
| `ping` | `{}` | eskisi + `"ozellik":["birimler","birim_ac","sorumlu","liste","liste_sil"]` |
| `birimler` | `{}` | `{"ok":true,"birimler":[…]}` |
| `birim_ac` | `{"istek","name","hospital","sorumlu"}` | `{"ok":true,"id","yeni","not"}`; aynı `istek` yinelenirse aynı servis döner |
| `sorumlu` | `{"birim","sorumlu":{"name","email"}}` | `{"ok":true}` |
| `liste` | `{"birim","liste","ad","ym","surum","uzerine","kisiler"}` | `{"ok":true,"degisti","message"}`; 404 `birim_yok`, 409 `dolu`; eski `surum` yok sayılır |
| `liste_sil` | `{"birim","liste","ym"}` | `{"ok":true}` |

`kisiler`: `[{"ad","unvan","hesap","gunler":[{"g":1,"kod":"08-16","ad":"Gündüz","tur":"shift","saat":8,"bas":"08:00","bit":"16:00"}]}]`. `tur`: `shift` nöbet, `leave` izin, `off` boş, `role` görev.

## 5. Bitti demeden önce

Örneği gör: `gecis-baglanti-ornek.php` dosyasını boş bir klasöre `gecis-baglanti.php` adıyla, diğer PHP dosyalarıyla birlikte koy; `GECIS_KLASOR` ile boş bir veri klasörü göster. Sonra **deneme kopyasında**, uydurma verilerle:

- [ ] Yanlış anahtarla beş yeni işlem 401; geçiş kapalıyken 503
- [ ] `ping` yanıtında beş `ozellik` var; eski hesapla geçiş iki yönde de çalışıyor
- [ ] `birimler` bütün etkin servisleri ve sorumlularını veriyor, sistem yöneticisi ve pasif üye yok
- [ ] `birim_ac` aynı istekle iki kez çağrılınca tek servis açılıyor
- [ ] `sorumlu` var olan üyeye yalnız o servisin sorumluluğunu ekliyor; başka servis ve yetki değişmiyor
- [ ] Liste gelince ay salt okunur; kaydetme, dağıtım, silme ve aktarma isteği **sunucuda** reddediliyor
- [ ] Hazırlanmış çizelgesi olan aya `liste` 409 `dolu` veriyor; çizelge duruyor
- [ ] `liste_sil` sonrası ay yeniden düzenleniyor, eski çizelge yerinde
- [ ] Aynı e-postayla geçişte kod isteniyor; yanlış, süresi geçmiş ve 5 kez hatalı kod reddediliyor
- [ ] Türkçe karakterler ve 60+ kişilik liste doğru; MySQL kullanılıyorsa orada denendi (dupcii tarafında yalnız SQLite ile denendi)
- [ ] Ekranlar telefonda taşmıyor

## 6. Canlıya alma (site sahibi yapar)

1. NöbetMatik'in yedeği alınır, güncelleme yüklenir. dupcii 5.13.0 yüklenir. Sıra önemli değil; ikisi de yüklenene kadar yeni bölümler yalnız "kurulmamış" der.
2. dupcii › Sistem › Site ve yedek › **NöbetMatik birimleri** › Yenile. Önce **tek birim** bağlanır.
3. O birimin sorumlusu dupcii'de listenin ⋯ menüsü › NöbetMatik bağlantısı › **NöbetMatik'e göndermeye başla** der; bir ay karşılaştırılır.
4. Sorun yoksa diğer birimler bağlanır. "Otomatik bağla ve aç" ayarı en son, istenirse açılır.
5. İki sitenin aydınlatma metnine şu eklenir: birim sorumlularının ad ve e-postası ile nöbet listesindeki ad, unvan ve nöbet bilgisi iki uygulama arasında paylaşılır.
