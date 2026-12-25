# dupcii ↔ NöbetMatik PRO: hesapla geçiş kurulumu (sözleşme v1)

> **5.13.0:** Geçiş kuruluysa bu belgeyi yeniden uygulama; ek kurulum `NOBETMATIK-ORTAK.md` dosyasındadır.

Bu dosya **NöbetMatik PRO tarafında çalışan Claude** içindir. dupcii tarafı hazır (sürüm 5.11.0) ve buradaki dosyalarla uçtan uca denendi. Senin işin NöbetMatik tarafını kurmak.

Birlikte verilen dosyalar:

| Dosya | Ne yapacaksın |
|---|---|
| `gecis.php` | Protokolün tamamı. NöbetMatik'e kopyala, **kurallarını değiştirme**. |
| `gecis-baglanti.php` | NöbetMatik'e bağlanan 10 işlev. Adları ve dönüş biçimleri kalsın, **içlerini** NöbetMatik'in koduna göre yaz. |
| `deneme-site.php` | Sahte üyeli küçük site; çalışan örnek. Gerçek siteye **yüklenmez**. |

NöbetMatik PHP değilse `gecis.php`'yi aynı davranışla kendi diline çevir; bağlayıcı olan aşağıdaki sözleşmedir.

## 1. Ne kuruyoruz

- Kişi bir uygulamada girişliyken diğerine tek tıkla, şifre girmeden geçer. İki yön de aynı çalışır.
- **İlk geçişte bir kez** bilgi paylaşımını onaylar ve iki hesabını bağlar. Sonrasında ekran görmez.
- Karşıda hesabı ya da birimi yoksa uygun ekrana yönlenir.
- Başlangıçta yalnız yönetici ve sorumlular kullanır (`kim = yonetim`).

### Değişmez kurallar
1. **E-posta aynı diye hesap birleştirilmez, oturum açılmaz.** Bağ, kişi iki tarafta da girişliyken ya da (ortak çalışma dosyaları kuruluysa) e-posta kutusunun kendisinde olduğunu 6 haneli kodla kanıtlayınca kurulur.
2. **Yetki taşınmaz.** `manager` yalnız bilgidir. NöbetMatik'te kimseye yeni yetki ya da servis erişimi vermez. Tek istisna: sistem yöneticisinin dupcii'de onayladığı birim eşlemesi (`lead_units`) ve `sorumlu` işlemi.
3. **Birim ada bakılarak eşlenmez.** Eşlemeyi dupcii tutar, `peer_units` ile bildirir. Yalnız kişinin zaten erişebildiği servis seçilir.
4. **Bağ, iki taraf da aynı bağı söylüyorsa geçerlidir:** gelen `peer_sub`, sizdeki `sub` ile aynı olmalı. Değilse bağlama ekranı açılır.
5. Kodlar tek kullanımlıktır, veritabanında yalnız SHA-256 özeti durur, 60 saniyede biter. İstisna: geçiş kodu (`code`) ilk kullanımından sonra en çok 30 saniye aynı yanıtı verir, çünkü telefon aynı adresi hem tarayıcıda hem yüklü uygulamada açabiliyor. `link` anahtarı kesin tek kullanımlıktır.
6. **`state` olmadan gelen kod hesap bağlatamaz.** Yalnız zaten bağlı hesabı, ekranda onayla açar.
7. Şifreyle giriş olduğu gibi kalır. iframe kullanılmaz; geçiş hep sayfa yönlendirmesidir.
8. T.C. kimlik no, telefon, şifre, nöbet ve hasta bilgisi bu yolla gönderilmez.
9. İki adımlı doğrulama açıksa geçişte de istenir.

## 2. Kurulum adımları

1. NöbetMatik kodunu oku: oturum açma işlevi, üye tablosu, seçili servis, yönetici / sorumlu yetkisi, giriş sonrası geri dönüş, `api.php` yönlendirmesi.
2. `gecis.php` ve `gecis-baglanti.php` dosyalarını ekle, `gecis-baglanti.php` içindeki işlevleri doldur (Bölüm 3).
3. Giriş noktasını bağla. **CSRF / oturum denetiminden ve JSON başlığından önce** çalışmalı, çünkü hem tarayıcı sayfası hem sunucu isteği buradan geçer:
   ```php
   if (($_GET['action'] ?? '') === 'gecis') {
       require_once __DIR__ . '/gecis-baglanti.php';
       require_once __DIR__ . '/gecis.php';
       gecis_calistir();
       exit;
   }
   ```
   Beklenen adres: `https://uzmanhemsire.com.tr/api.php?action=gecis`. Başka adres seçersen dupcii'deki ayara o girilir.
4. Yönetim ekranına ayar bölümü ekle: Açık / kapalı, dupcii geçiş adresi, ortak anahtar (kayıtlıysa yalnız "kayıtlı" yazsın), kim kullanabilir. Varsayılan **kapalı**.
5. **"dupcii'ye geç"** düğmesini, `gc_izinli(gc_kullanici())` doğruysa göster. Bağlantısı: `gc_bizim('git')`. Liste sayfasında `gc_bizim('git', ['to' => 'liste'])`.
6. Hesap ayarlarına bağlı dupcii hesabını (`gc_hesap($u)['karsi_ad']`) ve `gc_form('kaldir', 'Bağı kaldır')` düğmesini koy.
7. Üye silinirken `gecis_hesap_silindi($uid)` çağır.
8. İsteğe bağlı: giriş sayfasına "dupcii hesabıyla giriş" bağlantısı: `gc_bizim('basla')`.
9. `gc_sayfa()` ekranlarını NöbetMatik'in kendi tasarımıyla çiz; telefonda taşmasın.
10. Bölüm 6'daki denetimleri yap.

Tablolar (`gecis_hesap`, `gecis_kod`) ilk kullanımda kendiliğinden oluşur. Dosya SQLite ile denendi; söz dizimi MySQL / MariaDB'ye uygun yazıldı ama orada **denenmedi**, sen dene.

## 3. Dolduracağın işlevler

| İşlev | Dönen |
|---|---|
| `gc_db()` | NöbetMatik'in PDO bağlantısı (hata kipi exception) |
| `gc_ayar()` | `acik` (bool), `adres` (bu sitenin geçiş adresi), `karsi_adres` (dupcii geçiş adresi), `anahtar`, `kim` (`yonetim` \| `herkes`) |
| `gc_kullanici()` | Girişli kişi ya da `null` |
| `gc_kullanici_bul($id)` | Etkin üye ya da `null` (askıda / silinmişse `null`) |
| `gc_servisleri($id)` | Kişinin erişebildiği servis numaraları (metin dizisi) |
| `gc_oturum_ac($id, $servis)` | Normal girişteki oturum açma: oturum numarası yenilenir, günlük yazılır, `$servis` varsa o seçilir. İki adımlı doğrulama açıksa kod ekranına yönlendirip `exit` |
| `gc_giris_adresi($don)`, `gc_kayit_adresi($don)` | Giriş / kayıt sayfası; bitince `$don` adresine dönmeli. **Yalnız kendi sitenin adresi kabul edilmeli** |
| `gc_ana_adres($hedef)` | `ana` ya da `liste` için açılacak sayfa |
| `gc_sayfa($baslik, $icerik)` | Kısa ekranı çizer |

Kişi dizisi:
```php
['id' => '42', 'created_at' => '2026-01-05 10:20:00', 'name' => 'Ad Soyad', 'email' => 'kisi@ornek.com',
 'email_verified' => true, 'title' => 'Hemşire', 'manager' => true,
 'unit' => ['id' => '7', 'name' => 'Yoğun Bakım', 'hospital' => 'Örnek Hastanesi']]   // servis seçili değilse null
```
- `id` ve `unit.id` **metin** olmalı ve hiç değişmemeli. `unit.id` yalnız `A-Z a-z 0-9 _ . : -` içerir, en çok 100 karakter.
- `created_at` hesabın açılış anıdır. Silinen numara yeni hesaba verilirse eski bağ böyle anlaşılır.
- `email_verified`: adres gerçekten doğrulandıysa `true`. Emin değilsen `false`; o zaman dupcii üyelik isteği düğmesini göstermez.
- `manager`: serviste listeyi hazırlayan / yöneten kişi.

## 4. Sözleşme

İki sitenin de tek geçiş adresi vardır; işlem `op` ile seçilir. dupcii adresi: `https://dupcii.com/api.php?action=gecis`

### Tarayıcı (GET, 302 ile yönlendirme)

| op | Parametre | İş |
|---|---|---|
| `basla` | `to` = `ana` \| `liste` | `state` üretir (oturumda, 15 dk), karşının `izin` adresine gönderir |
| `izin` | `state`, `v=1` | Kişi girişli değilse giriş, onay vermemişse onay ekranı. Sonra karşının `don` adresine `code` + aynı `state` |
| `don` | `code`, `state` | `state` karşılaştırılır, kod sunucudan kimliğe çevrilir, oturum açılır ya da bağlama ekranı gelir |
| `don` | `hata`, `state` | `hata` = `vazgecti` \| `yetki` \| `kapali` |

`state` 16–128 karakter, `A-Z a-z 0-9 _ -`. Yönlenilecek adres **asla istekten alınmaz**, hep ayardaki karşı adrestir.

```
Kişi NöbetMatik'te "dupcii'ye geç" der
 NöbetMatik git → dupcii basla → NöbetMatik izin → dupcii don → (sunucudan) NöbetMatik token → dupcii açılır
```
Ters yön aynısıdır. Geçişi hep **hedef site başlatır**: böylece kimse başkasını kendi hesabıyla girmiş duruma düşüremez.

**Telefona yüklü dupcii uygulaması (iPhone):** oturum tarayıcıyla ortak değildir. dupcii bu durumda doğrudan NöbetMatik `don` adresine `code` ile, `state` **olmadan** gelir. Bağlı hesapta "… olarak devam edin" ekranı çıkar; bağlı değilse akış `basla` ile yeniden başlar.

### Sunucudan sunucuya (POST, JSON)

Başlıklar: `Content-Type: application/json`, `Authorization: Bearer <ortak anahtar>`. Anahtar iki yönde aynıdır, sabit süreli karşılaştırılır (`hash_equals`), yanlışsa 401.
Başarı: `200 {"ok":true,…}`. Hata: 4xx / 5xx `{"ok":false,"error":"Türkçe açıklama"}`.

| op | Gövde | Yanıt |
|---|---|---|
| `ping` | `{}` | `{"ok":true,"v":1,"site":"nobetmatik","acik":true}` (dupcii'de `site` = `dupcii`). Geçiş kapalıyken de yanıtlar |
| `token` | `{"code"}` | `{"ok":true,"kimlik":{…}}`; kod geçersiz ya da kullanılmışsa 400 |
| `bagla` | `{"link_token","sub","name"}` | Hesabı bağlayan taraf çağırır; `sub` ve `name` **çağıran** taraftaki hesabındır. `{"ok":true}` |
| `coz` | `{"sub"}` | Bağını kaldıran hesabın `sub` değeri. `{"ok":true}` |

`token`, `bagla` ve `coz` geçiş kapalıyken 503 döner.

`kimlik` (NöbetMatik'in dupcii'ye verdiği):
```json
{ "v": 1, "iss": "nobetmatik", "sub": "n_0f3c…", "peer_sub": "d_91ab… ya da null",
  "name": "Ad Soyad", "email": "kisi@ornek.com", "email_verified": true, "title": "Hemşire", "manager": true,
  "unit": { "id": "7", "name": "Yoğun Bakım", "hospital": "Örnek Hastanesi" },
  "peer_units": [], "to": "ana", "link_token": "64 onaltılık karakter" }
```
- `sub`: kişiye özel, rastgele, değişmez (8–100 karakter). Üye numarası **gönderilmez**.
- `peer_sub`: sizde bu hesaba bağlı karşı hesabın `sub` değeri. Bağ yoksa `null`.
- `peer_units`: dupcii'den gelir; bu dupcii birimine eşlenmiş NöbetMatik servis numaraları. NöbetMatik boş dizi gönderir.
- `link_token`: 30 dakika geçerli, tek kullanımlık; yalnız `bagla` için.
- dupcii'den gelen kimlikte `iss` = `dupcii`. `iss` ya da `v` farklıysa reddedin.

## 5. Durumlar

| Durum | NöbetMatik'te | dupcii'de |
|---|---|---|
| Bağlı | Doğrudan açılır | Doğrudan açılır |
| Bağlı değil, girişli | Bağlama ekranı | Bağlama ekranı |
| Bağlı değil, girişsiz | "Giriş yapıp bağla" + varsa kayıt | "Giriş yapıp bağla" + birim eşliyse üyelik isteği (yönetici onaylar) |
| Birim karşıda yok | Kişinin kendi seçili servisi açılır | Davet isteme / birim açma başvurusu |
| Tarayıcıda başka hesap açık | "… olarak devam edin" onayı | Aynı |
| Bağ bir tarafta kaldırılmış | Yeniden bağlama ekranı | Aynı |

Servis ↔ birim eşlemesini dupcii sorar: iki tarafta da yönetici / sorumlu olan kişiye bir kez "Bu ikisi aynı birim mi?" denir. NöbetMatik'te bunun için bir şey yapmana gerek yok.

## 6. Bitti demeden önce

Önce örneği çalıştırıp akışı gör (`GECIS_KLASOR` boş bir klasör; içine `ayar.json`: `{"acik":true,"karsi_adres":"…","anahtar":"…"}`). Sonra NöbetMatik'in **deneme kopyasında**, uydurma üyelerle:

- [ ] Yanlış anahtarla dört sunucu işlemi de 401
- [ ] `ping` doğru yanıt veriyor
- [ ] Aynı kod ikinci kez 400; 60 saniyeden eski kod 400
- [ ] Değiştirilmiş ya da başka tarayıcıdan `state` reddediliyor
- [ ] `state` olmadan gelen kod bağlama ekranı açmıyor
- [ ] Aynı e-postalı ama bağsız hesaba girilmiyor
- [ ] İlk geçiş: onay → giriş → bağlama; ikinci geçiş iki yönde de ekransız
- [ ] Bir tarafta bağ kaldırılınca diğer taraftan da girilmiyor
- [ ] Kişi erişimi olmayan servise düşmüyor
- [ ] Askıdaki / silinmiş üye giremiyor; iki adımlı doğrulama atlanmıyor
- [ ] Giriş ve kayıt sayfasının geri dönüşü yalnız kendi siteni kabul ediyor
- [ ] Geçiş kapalıyken düğme görünmüyor, adres çalışmıyor
- [ ] Ekranlar telefonda taşmıyor; MySQL kullanılıyorsa orada denendi

## 7. Canlıya alma sırası (site sahibi yapar)

1. dupcii 5.11.0 ve NöbetMatik güncellemesi yüklenir. Geçiş ikisinde de kapalı gelir.
2. dupcii › Sistem yönetimi › Site ve yedek › **NöbetMatik PRO ile hesapla geçiş**: ortak anahtar oluşturulur (bir kez görünür).
3. Anahtar ve dupcii geçiş adresi NöbetMatik ayarına girilir, orada geçiş açılır.
4. dupcii'de NöbetMatik geçiş adresi girilir, "Geçiş açık" işaretlenip kaydedilir, **Bağlantıyı dene** ile denetlenir.
5. Bir sorumlu hesabıyla iki yön de denenir.
6. İki sitenin aydınlatma metnine ad, e-posta, unvan ve birim bilgisinin geçişte paylaşıldığı eklenir.

Anahtarı sohbete, kaynak koda, depoya ya da ekran görüntüsüne koyma. Site sahibi iki ayar ekranına kendisi girer. Anahtar sızarsa dupcii'den yenilenir; eskisi hemen geçersiz olur.

## 8. Mevcut liste aktarımıyla ilişkisi

"dupcii'ye aktar" ve geri bildirim (`ext_swap`) bağlantıları olduğu gibi kalır; onların anahtarları ayrıdır ve burada kullanılmaz. İstersen başarılı aktarım iletisinin yanına "dupcii'de aç" düğmesi koy: `gc_bizim('git', ['to' => 'liste'])`.
