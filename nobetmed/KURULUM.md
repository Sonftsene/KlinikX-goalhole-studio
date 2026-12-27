# dupcii — Hostinger Kurulum Rehberi

Klinik ekibiniz için duyuru, protokol, eğitim ve nöbet çizelgesi portalı.
PHP 8.0+ olan her paylaşımlı sunucuda (Hostinger dahil) ek kurulum gerektirmeden çalışır.

## 1. Yükleme (5 dakika)

1. Hostinger hPanel → **Dosya Yöneticisi** → `public_html` klasörünü açın.
   (Alt klasöre de kurabilirsiniz, ör. `public_html/portal`.)
2. ZIP dosyasını yükleyin ve **Çıkart (Extract)** deyin. `index.php` doğrudan bu klasörde olmalı.
3. `data` ve `uploads` klasörlerinin izni **755** olsun (Hostinger'da varsayılan).
4. hPanel → **SSL** bölümünden ücretsiz SSL'i açın ve **HTTPS'e zorla (Force HTTPS)** seçeneğini etkinleştirin.
5. Sitenizi açın.
   - Paketiniz size özel hazırlandıysa (içinde `INITIAL_ADMIN_*` dolu bir `config.php` varsa) yönetici hesabınız hazırdır: e-posta adresiniz ve size verilen **geçici şifre** ile giriş yapın, ilk girişte kendi şifrenizi belirleyin.
   - Aksi halde ilk ekranda **kurum adı** ve **ilk yönetici hesabını** oluşturun.

Veritabanı ilk açılışta otomatik oluşur (`data/` klasöründe, tahmin edilemez bir adla). SQL içe aktarmanıza gerek yoktur.

Ayarları değiştirmek isterseniz (MySQL, Google ile giriş, ilk yönetici) `config.sample.php` dosyasının bir kopyasını **`config.php`** adıyla oluşturup onu düzenleyin. Paket `config.php` içermez; böylece güncellemelerde ayarlarınız asla ezilmez.

### Yeni sürüme güncelleme

**Önerilen yol (4.24 ve sonrası):** Sistem yönetimi › **Site ve yedek** › **Güncelleme** bölümünden yeni `dupcii-hostinger.zip` dosyasını seçip **Güncellemeyi uygula**. Tek birimli kurulumda bu bölüm Ayarlar › Genel'dedir.
- Dosyalar birkaç saniyede değişir. O sırada yapılan işlemler bekletilir ve kendiliğinden tamamlanır, kimsenin işi yarıda kalmaz.
- Açık sayfalarda yazılanlar silinmez. Ayrıntılar §37'de.

Dosya yöneticisiyle güncelleyecekseniz önce aynı bölümden **Bakım modu**nu açın, bitince kapatın.

Verileriniz `data/` (veritabanı) ve `uploads/` (dosyalar) klasörlerindedir; ayarlarınız `config.php` dosyasındadır. Güncellemede bunlara dokunmayın.

1. hPanel → **Dosya Yöneticisi** → `public_html`. Paket `data`, `uploads` ve `config.php` içermez; bunlar yerinde kalır. İsterseniz önce `data` ve `uploads` klasörleriyle `config.php` dosyasını bilgisayarınıza indirin (yedek).
2. Yeni ZIP'i `public_html` içine yükleyin. Aynı adlı ZIP zaten varsa önce eskisini silin.
3. ZIP'e sağ tıklayıp **Çıkart (Extract)** deyin. Dosya Yöneticisi “dosya zaten var” diye sorarsa **Üzerine yaz / Değiştir (Replace / Overwrite)** seçin, “ikisini de tut / yeniden adlandır (Keep both / Rename)” **seçmeyin**: o zaman yeni dosyalar `api (1).php` gibi adlarla kaydedilir ve eski kod çalışmaya devam eder.
4. Sitenizi açın; veritabanı kendiliğinden güncellenir.

Yanlışlıkla “yeniden adlandır” seçildiyse: `(1)`, `_1` gibi eklerle oluşan dosyaları silin ve ZIP'i yeniden **üzerine yazarak** çıkartın. `data` ve `uploads` klasörlerini silmeyin. Uygulama, veritabanı adı kaybolsa bile `data/` içindeki eski veritabanını bulup kendiliğinden kullanır; kurulum ekranı açılırsa yeni hesap oluşturmadan önce sayfayı yenileyin.

## 2. İlk ayarlar (önerilen)

Yönetici olarak giriş yaptıktan sonra sol menüden:

- **Nöbet listeleri** → Hazır gelen iki listenin (*Hemşire Nöbet Listesi*, *Personel Nöbet Listesi*) adını **⋯ → Yeniden adlandır** ile değiştirin ve Excel dosyalarınızı yükleyin.
- **Bölüm ve birimler** → Servislerinizi (Yoğun Bakım, Acil…) düzenleyin.
- **Ayarlar** → Üye kaydı türünü seçin:
  - *Onaylı kayıt* (varsayılan): Herkes kayıt olur, siz onaylayınca giriş yapar.
  - *Açık kayıt*: Kayıt olan hemen girer.
  - *Kapalı*: Yalnızca sizin eklediğiniz kullanıcılar.
- **Kullanıcılar** → Ekibi ekleyin. Şifre boş bırakılırsa geçici şifre üretilir.

## 3. Yetkiler

| Yetki | Neler yapabilir |
|---|---|
| **Yönetici** | Her şey: kullanıcılar, bölümler, ayarlar, içerik onayı, nöbet listeleri |
| **Yayıncı** | Onaysız yayın, ekibin içeriklerini onaylama, nöbet listelerini yükleme ve düzenleme |
| **Üye** | Görüntüleme, okundu onayı; eklediği içerikler onaya düşer |

Sorumlu hemşireye *Yönetici*, yardımcısına ve eğitim hemşiresine *Yayıncı* vermeniz önerilir.

## 4. E-posta bildirimleri (önerilir)

1. hPanel → **E-postalar** → alan adınızda bir adres oluşturun, ör. `bildirim@alanadiniz.com`.
2. Portalda **Yönetim → Ayarlar → E-posta bildirimleri**:
   - *E-posta bildirimlerini aç*
   - Gönderen e-posta ve kullanıcı adı: `bildirim@alanadiniz.com`, şifre: o adresin şifresi
   - SMTP sunucusu `smtp.hostinger.com`, port `465`, güvenlik `SSL`
3. **Ayarları kaydet** → **Bana test e-postası gönder**. Gelmezse gereksiz (spam) klasörüne bakın; hata varsa **Gönderim geçmişi** nedenini gösterir.
4. **Hangi durumlarda e-posta gitsin?** bölümünden olayları seçin:
   - Yeni duyuru / içerik yayınlandığında
   - Nöbet listesi güncellendiğinde
   - Onay bekleyen içerik gönderildiğinde (yöneticilere ve yayıncılara)
   - Yeni üyelik başvurusu geldiğinde (yöneticilere)
   - Üyelik onaylandığında (başvurana)

E-postalar sayfa yanıtı gönderildikten sonra arka planda yollanır, portal yavaşlamaz. Gönderilemeyenler otomatik olarak tekrar denenir.
Zamanlanmış görevlerin (hatırlatmalar, sabah özeti, haftalık yedek) saatinde çalışması için cron görevi kurun (bkz. bölüm 13).

Ek olarak:
- Zorunlu okumalarda **Okumayanlara e-posta ile hatırlat** düğmesi çıkar.
- Giriş ekranında **Şifremi unuttum** çalışır (1 saat geçerli, tek kullanımlık bağlantı).
- Kullanıcı eklerken giriş bilgileri e-postayla gönderilebilir.
- Her kişi **Hesabım** sayfasından bildirim tercihini seçer: **Anlık** (her duyuruda e-posta), **Sabah özeti** (günde tek e-posta) veya **Kapalı**. Nöbet hatırlatmaları ve hesap e-postaları her zaman gider.

## 5. Şifremi unuttum ve geçici şifreler

- E-posta ayarlıysa kişi giriş ekranındaki **Şifremi unuttum** ile kendi şifresini yeniler.
- Yönetici her zaman **Kullanıcılar → ⋯ → Geçici şifre oluştur** diyebilir.
- Geçici şifreyle giren herkes, devam etmeden önce kendi şifresini belirlemek zorundadır.

## 6. MySQL kullanmak isterseniz (isteğe bağlı)

SQLite yüzlerce kullanıcı için yeterlidir. Yine de MySQL isterseniz:

1. hPanel → **Veritabanları → MySQL** → yeni veritabanı ve kullanıcı oluşturun.
2. `config.php` dosyasında (yoksa `config.sample.php`'yi `config.php` adıyla kopyalayın) `DB_DRIVER` değerini `'mysql'` yapın, `DB_NAME`, `DB_USER`, `DB_PASS` alanlarını doldurun.
3. Siteyi açın; tablolar otomatik oluşur.

## 7. Google ile giriş (isteğe bağlı)

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **OAuth istemci kimliği** → *Web uygulaması*.
2. **Yetkili JavaScript kaynakları** kısmına site adresinizi ekleyin (ör. `https://portal.hastaneniz.com`).
3. Oluşan istemci kimliğini `config.php` içindeki `GOOGLE_CLIENT_ID` satırına yapıştırın.

Google ile gelen yeni kişiler de kayıt ayarınıza (onaylı / açık / kapalı) tabidir.

## 8. Nöbet listeleri (Excel)

- Nöbet listeleri **Excel dosyası olarak yüklenir** ve sitede doğrudan, Excel'deki gibi açık görünür: renkler, kalın yazılar, kenarlıklar, birleştirilmiş hücreler, sütun genişlikleri, dondurulmuş satır/sütunlar ve birden fazla sayfa (alt sekmeler).
- Desteklenen biçimler: `.xlsx`, `.xlsm`, `.xls`, `.ods`, `.csv` (PDF veya fotoğraf da yüklenebilir).
- İstediğiniz kadar liste açabilir, her birine ad verebilirsiniz. Listeler arasındaki geçiş anında olur.
- Listeyi güncellemek için **Yeni sürüm yükle** deyin. Son 15 sürüm saklanır. Yanlış dosya yüklenirse **⋯ → Önceki sürümler** bölümünden geri alabilirsiniz.
- Ekip üyeleri listede arama yapabilir. **Beni bul** düğmesi, kendi adlarının geçtiği hücreleri işaretler.
- Liste yüklenince ana sayfaya otomatik olarak “… nöbet listesi güncellendi” duyurusu düşer (Ayarlar → Otomatik duyuru; isterseniz zorunlu okuma yapılabilir) ve seçiliyse ekibe e-posta gider.
- **Nöbetlerim:** Liste yüklendiğinde (yükleyen kişinin tarayıcısında) kişi başı nöbetler okunur. Herkes **Nöbetlerim** sayfasında sıradaki nöbetini, aylık nöbet/saat/fazla mesai özetini görür ve nöbetlerini **telefon takvimine** ekleyebilir. Eşleştirme ad soyada göre yapılır; listedeki ad ile portaldaki ad aynı olmalıdır.
- Listenin ayı otomatik bulunur. Yanlışsa liste başlığının altındaki **Ayı değiştir** bağlantısıyla düzeltin.
- **Nöbet sekmesi** tek yerde üç bölümden oluşur: **Takvimim** (renkli ay takvimi; bir güne dokununca o gün kimlerle çalıştığınız görünür), **Kim nöbette** (gün gün nöbetçiler ve ekip rehberi: tek dokunuşla arama, WhatsApp) ve **Liste** (nöbet listesinin aslı).
- Renkler her yerde aynıdır: sarı gündüz, lacivert gece, yeşil 24 saat, gri izin, turkuaz görev (ör. Sorumlu).
- **Nöbet kodları:** Ayarlar › Nöbet › Nöbet kodları bölümünden kısaltmaların anlamını, saatlerini ve türünü düzenleyin (ör. “8 16” = Gündüz 08–16). Kaydedince listeler yeniden okunur.
- Excel listede **Sadece ben** düğmesi, yalnızca başlıkları ve sizin satırınızı gösterir.

### 8a. Google E-Tablolar'dan otomatik güncelleme

Liste Google E-Tablolar'da tutuluyorsa (siz yalnızca **görüntüleyen** olsanız bile) uygulama onu kendiliğinden izler:

1. **Ayarlar › Nöbet › Google E-Tablolar bağlantısı** bölümüne tablonun adresini yapıştırın ve **Yalnızca bana paylaşıldı** seçiliyken **Kaydet** deyin.
2. Ekranda çıkan kodu kopyalayın. Tabloyu görebildiğiniz Google hesabıyla **script.google.com** adresini açın, yeni projeye kodu yapıştırıp kaydedin.
3. Üstteki listeden **kur** işlevini seçip **Çalıştır**'a basın ve izin verin (Gelişmiş → projeye git → İzin ver). Bu sizin kendi betiğinizdir; veriler yalnızca sizin sitenize gider.
4. İlk veri gelince uygulamada tablodaki sekme türleri listelenir (ör. “3. BASAMAK”, “2. BASAMAK”). Her türü bir nöbet listesine bağlayın veya **+ Yeni liste oluştur** deyin. Her ayın sekmesi (KASIM 3, BASAMAK · ARALIK 3.BASAMAK …) aynı listeye kendiliğinden eklenir.

**Birden fazla tablo:** Aynı bölümde **Tablo ekle** ile başka Google tabloları da ekleyebilirsiniz. Türü **Nöbet listesi** olan tabloların nöbetleri takvime işlenir; **Yalnızca görüntülenen tablo** (ör. hasta listesi) menüde “Tablolar” altında salt okunur görünür. Kod hangi tabloları göndereceğini uygulamadan öğrenir; yeni tablo eklediğinizde kodu yeniden yapıştırmanız gerekmez (3.8.0'dan önceki kodu kurduysanız bir kez yeni kodla değiştirin). Yalnızca görüntülenen tablolarda **“Hastanın Adı Soyadı”** sütunundaki adların yerine, dosya sunucuya kaydedilmeden önce yatak numarası yazılır (Ayşe Yılmaz → Yatak 12; istenirse Ayşe Y. ya da A. Y. — bkz. §92). Tam ad uygulamada ve indirilen dosyada bulunmaz. Sütun başlığı ve biçim tablonun yanındaki **Değiştir** ile ayarlanır. TC, tanı gibi bilgiler de özel nitelikli kişisel veridir (KVKK); kurumunuzun izni olmadan paylaşmayın.

Liste görüntüsünde yalnızca o listeye ait sekmeler görünür (ör. 3. Basamak listesinde yalnızca “… 3. BASAMAK” ayları); açılışta bu ayın sekmesi seçilidir.

**Görünen sekmeler:** Her tablonun yanındaki **Görünen sekmeler › Seç** ile ekibin göreceği sekmeleri işaretleyin (nöbet tablosu ve hasta listesi için). İşaretlenmeyen sekmelerin içeriği uygulamaya hiç kaydedilmez; nöbet tablosunda o sekmelerdeki nöbetler de okunmaz. Tekrar işaretleyince geri gelir.

Sonrasında sorumlu Excel'i düzenledikçe yaklaşık 1–2 dakika içinde (Google kodu her dakika kontrol eder; 3.10.3'ten önce kurduysanız kodu bir kez yenisiyle değiştirip **kur**'u çalıştırın): liste görüntüsü, herkesin Takvimi, Kim nöbette ve hatırlatmalar güncellenir; nöbeti değişen kişiye “Nöbetinde değişiklik var” bildirimi gider. Bağlı listelere uygulamadan dosya yüklenemez, kimse listeyi uygulamada değiştiremez.
Tablo “bağlantıya sahip herkes görüntüleyebilir” olarak paylaşıldıysa betik gerekmez; ikinci seçeneği seçmeniz yeterli (sunucu her 5 dakikada kendisi indirir; zamanlanmış görev önerilir, bkz. 13. bölüm).

### 8b. Günlük blok yerleşimi ve taraf listesi (kura)

**Nöbet › Taraf / Bloklar** sayfasında yayıncı ve yönetici o günkü nöbetçileri bloklara yerleştirir: **Otomatik dağıt** gereken sayılara göre önce herkesi kendi tarafına koyar, eksik taraf için diğer taraftan en az geçmiş kişiler arasından kura çeker (muaflar hariç; 24 saat tutan kişi gün boyu aynı blokta kalır). Sonuç **Kaydet**'le kesinleşir; elle de düzenlenebilir. Son yerleşim ana sayfada herkese görünür, her adın yanında parantez içinde karşı tarafa geçiş sayısı yazar. Herkes geçmiş veya ileri bir günü seçip o günün yerleşimine bakabilir. Geçmişe dönük geçiş sayıları yayıncı/yönetici tarafından elle girilebilir. Gereken nöbetçi sayıları ve muafiyetler **Ayarlar › Nöbet**'tedir.

- **Sorumlular ekibi:** Taraf sayfasındaki “Sorumlular ekibi · sabit kişiler” kartından sabit kişileri seçin. Nöbetteyseler her zaman Sorumlular'a yerleşir, otomatik dağıtımda A/B/C'ye ve kuraya girmez. İstisna olarak bir kişi aynı gün en fazla 2 yerde olabilir (ör. 08-16 Sorumlular, 16-08 A blok); saatler çakışamaz.
- **Elle düzenleme:** Kişiye dokunup başka bloğa/tarafa/Sorumlular'a taşıyın, gündüz-gece bölün.
- **Oflama:** Gündüz, gece veya 24 saat “oflandı” işaretlenir; oflanan kısım blok sayısına ve karşıya geçişe dahil olmaz.
- **Çağrılan kişi:** Eksik olunca o gün listede olmayan birini bloğa veya Sorumlular'a ekleyin; hesaba dahil olur.
- **Nöbete gelecek kişi:** (ör. hasta yatışı olursa gelecek kişi) A/B/C'den ayrı satırda görünür, hesaba girmez; gelince “Geldi” ile bir yere alınır.
- **WhatsApp'ta paylaş:** Yönetici ve yayıncı kaydedilmiş günü **Paylaş** ile tablo görseli olarak WhatsApp'a gönderebilir (veya metin olarak kopyalayabilir).
- **Nöbet hesaplarına dahil edilmeyenler:** Listede adı olup nöbet düzenine girmeyen kişiler (ör. yaşlı bakım personeli) Kullanıcılar menüsünden veya Ayarlar › Nöbet'ten işaretlenir; yerleşime, kuraya, sayımlara, çağrıya ve değişime hiç girmez.

Eski yöntem: **Nöbet › Taraf** sayfasında taraflar tanımlanır (ör. 3. Basamak → B blok, 2. Basamak → A blok ve C blok) ve her taraf bir nöbet listesine bağlanır. Bir gün karşı tarafa personel gerekince o gün nöbetçi olanlar arasından **Kura çek** denir: önce hiç ya da en az geçmiş olanlar seçilir, eşitlik varsa aralarında kura çekilir. Gece içeren nöbetler (16-08, 08-08) 1 geçiş sayılır; 08-16 sayılmaz. Sayfada aylık tablo (kim hangi gün nerede), kişi başı aylık ve toplam geçiş sayısı, adaylar ve kura sonucu kayıtlı görünür. Kura başka yerde çekildiyse **Elle kaydet** kullanılır. Kaydı o gün nöbette olanlar veya sorumlular yapabilir.

### 8c. Nöbet değişimi ve devri

Takvimde kendi nöbet gününüze dokunup **Değiş / Devret** deyin: yalnızca kurallara uyan kişiler ve günler listelenir (üst üste en fazla 24 saat — 24 saat çıkışına nöbet eklenemez; nöbetler arası en fazla 4 boş gün — 5 günlük boşluk olamaz; izinli günler boşluk sayılmaz). Kurallar Ayarlar › Nöbet bölümünden değiştirilebilir. İstek karşı tarafa gider; kabul edilince sorumluya “Excel'e işlenecek” olarak bildirilir. Sorumlu Excel'i güncelleyince istek kendiliğinden “Listeye işlendi” olur.

### 8d. Nöbet istekleri, ilanlar, eksik personel

- **İstekler (Nöbet › İstekler):** Yayıncı ay için istek dönemi açar ve son tarih belirler. Herkes **boşluk** ve **yıllık izin** isteğini takvimden ya da “2,3,4 boşluk; 15-19 izin” diye yazarak girer; son tarihten 2 gün önce hatırlatma gider. Yönetim sekmesinde gün gün yoğunluk haritası, adil ret önerisi, kura, gerekçeli onay/ret ve Excel çıktısı vardır. Liste gelince onaylı istekle çakışan nöbetler uyarılır.
- **Nöbet ilanı (Nöbet › İlanlar):** Takvimde kendi nöbetinize **İlana koy** deyin. Panoda ilan sahibi görünür; başvuranları ve alanı yalnız ilan sahibi, yayıncılar ve yönetici görür. Yalnız kurallara (16 saat dinlenme, 48 saat, 5 gün boşluk) uyan kişiler başvurabilir.
- **Eksik personel (Yönetim › Eksik personel):** Bir gün eksik olduğunda kurallara uyan adaylar (o gün nöbeti yok, izinli değil, 16 saat dinlenmiş, 48 saat / 5 gün boşluk olmaz, muaf değil) ve kaydırılabilecek kişiler sıralı listelenir; Excel indirilebilir, seçilenlere “Gelebilir misin?” sorulur.
- **Değişim geçmişi (Yönetim › Değişim geçmişi):** Tüm değişim, devir, ilan ve çağrı kayıtları, yalnız yayıncılar.
- Sonuçlanan değişim isteklerini herkes kendi listesinden kaldırabilir; sorumlu hatalı isteği silebilir veya “İşlendi” diye kapatabilir.

### 8e. Kişisel ayarlar

- **Hesabım › Görünüm:** açık / koyu / otomatik mod, 8 renk paleti, gece siyahı, köşe ve yoğunluk, yazı boyutu; **Ana sayfam** ile kartları gizleme ve sıralama. Ayarlar hesaba kaydedilir, her cihazda aynı görünür.
- **Hesabım › Ücretim:** normal fazla mesai, resmî tatil ve bayram saat ücretleri; aylık tahmini tutar Nöbetlerim sayfasında görünür. Ücretleri yalnızca kişinin kendisi görür (yönetici dahil kimse göremez).
- **Hesabım › Bildirimler › Nöbet hatırlatmam:** “bir gün önce saat X” ve/veya “nöbetten X saat önce”.
- Ana sayfada sıradaki nöbete (veya nöbetin bitişine) canlı geri sayım.
- Resmî tatil ve bayramlar takvimde işaretlidir; **Ayarlar › Nöbet**'ten düzenlenir (dini bayram tarihleri Diyanet takvimine göre girilmiştir, gerekirse düzeltin).

## 9. Dosya yükleme

- **Her tür dosya** yüklenebilir. PDF, Excel, Word (.docx), görsel, video, ses ve metin dosyaları sitede doğrudan açılır. Diğerleri (PowerPoint, eski .doc, zip vb.) indirilerek açılır.
- **Boyut sınırı yoktur.** Dosyalar küçük parçalar halinde gönderildiği için sunucunun PHP yükleme sınırına takılmaz. Tek sınır hosting paketinizin disk alanıdır.
- İsterseniz `config.php` → `MAX_UPLOAD_MB` ile dosya başına bir sınır koyabilirsiniz (0 = sınırsız).

## 10. Yedekleme

- **Ayarlar → Yedekleme:** tek tıkla veritabanı yedeği veya dosyalar dahil tam yedek indirilir.
- Veritabanı **her hafta otomatik** yedeklenir; son 4 otomatik ve son 8 elle alınmış yedek `data/backups` klasöründe saklanır (tarayıcıdan erişilemez). Yedeklere kişilerin ücret bilgileri girmez.

Tüm veriler iki yerdedir: `data/` (veritabanı ve yedekler) ve `uploads/` (yüklenen dosyalar). Hostinger'ın otomatik yedekleri de bunları kapsar.

## 11. Gizlilik ve güvenlik

- Site arama motorlarına kapalıdır (`robots.txt`, `X-Robots-Tag` başlığı ve sayfa etiketleri).
- Giriş yapmayan kişi hiçbir içerik, nöbet listesi veya dosya göremez.
- Misafir bağlantıları varsayılan olarak **kapalıdır**. Ayarlar → Gizlilik bölümünden açılırsa, yetkililer tek bir içeriği süreli bağlantıyla paylaşabilir. Kapatıldığında tüm bağlantılar anında geçersiz olur.
- `data`, `uploads` ve `inc` klasörlerine tarayıcıdan doğrudan erişim engellidir; dosyalar yalnızca yetki kontrolünden sonra indirilir.
- Yüklenen dosyalar sunucuda uzantısız (`.bin`) saklanır, bu yüzden yüklenen hiçbir dosya sunucuda çalıştırılamaz.
- Şifreler tek yönlü şifrelenir; 15 dakikada 8 hatalı denemeden sonra giriş geçici olarak kilitlenir.

## 12. Telefonda uygulama gibi kullanma

Siteyi telefonda açın → tarayıcı menüsü → **Ana ekrana ekle**. Portal, kendi simgesiyle uygulama gibi açılır.

- **Telefon bildirimleri:** Hesabım → Bildirimler → **Bildirimleri aç** (ayrıntı: 22. bölüm). Android'de tarayıcıdan çalışır; **iPhone'da** önce “Ana Ekrana Ekle” yapılmalı (iOS 16.4 ve üstü), sonra ana ekrandaki simgeden açılıp izin verilmelidir. Yönetici Ayarlar → Telefon bildirimleri bölümünden tamamen kapatabilir. Sunucuda ek bir şey gerekmez (anahtarlar otomatik oluşur, PHP OpenSSL yeterli).
- **Çevrimdışı görüntüleme:** Bir kez açılan duyurular, nöbet listeleri, Nöbetlerim ve PDF/Excel dosyaları internet yokken de açılır. Çıkış yapınca bu cihazdaki kayıtlar silinir.
- **Parmak izi / Face ID ile giriş:** Hesabım → **Bu cihaza ekle**. Sonraki girişlerde şifre gerekmez. Site **HTTPS** ile açılmalıdır (Hostinger'da ücretsiz SSL'i açın).

## 13. Zamanlanmış görevler (cron) — önerilir

hPanel → **Gelişmiş → Cron Jobs** → *Özel*: her **5 dakikada** bir şu komut:

```
/usr/bin/php /home/u123456789/domains/alanadiniz.com/public_html/cron.php
```

(`u123456789` ve `alanadiniz.com` kısmını kendi hesabınıza göre yazın; tam yolu Dosya Yöneticisi’nde `public_html` klasörünün üstünde görürsünüz.) Bu görev şunları saatinde yapar:

- **Nöbet hatırlatması:** nöbetten bir gün önce (varsayılan 18:00) kişiye e-posta ve telefon bildirimi
- **Sabah özeti:** “Sabah özeti” seçenlere tek e-posta (bugünkü nöbet, yeni duyurular, okunacaklar)
- **Okuma hatırlatması:** zorunlu okumayı X gün içinde yapmayanlara otomatik hatırlatma
- **Belge gözden geçirme:** geçerlilik tarihi yaklaşan protokol/formlar için uyarı
- **Haftalık yedek** ve eski kayıtların temizliği

Cron kurmasanız da bu görevler site ziyaret edildikçe arka planda çalışır; cron yalnızca saatinde çalışmalarını garanti eder. Saatler ve gün sayıları **Ayarlar → Hatırlatmalar ve sabah özeti** bölümünden değiştirilir.

## 14. Ekibi hızlıca eklemek

- **QR ile kayıt:** Kullanıcılar → **QR ile kayıt** → yazdırıp servise asın. Okutan kişi kayıt formuna gider (varsayılan olarak sizin onayınızla aktifleşir).
- **Listeden davet et:** Nöbet listelerinde adı geçip hesabı olmayan herkes listelenir. E-posta yazdıklarınıza davet e-postası gider; diğerleri için kişiye özel bağlantı oluşur (WhatsApp'tan gönderin). Davetle gelen kişi onay beklemeden girer; bağlantı tek kullanımlıktır ve 60 gün geçerlidir.

## 15. Diğer kolaylıklar

- **Ana sayfa:** En üstte tek “Bugün” kartı: sıradaki/süren nöbetiniz, okumanız gerekenler, yeni içerik ve (yöneticiye) onay bekleyenler.
- **Yönetici kurulum listesi:** Ana sayfada; liste, nöbet okuma, ekip daveti, e-posta, zamanlanmış görev ve SSL adımlarını tamamlandıkça işaretler.
- **İlk açılış tanıtımı:** Yeni gelen herkese 3 adımlık kısa tanıtım; Hesabım › Görünüm’den tekrar açılır.
- **Hesabım (profil ayarları):** Sağ üstteki yuvarlak profil resminize dokunun. Sekmeler:
  - **Profil:** profil fotoğrafı (telefon kamerası/galeri; kare kırpılır, yalnızca giriş yapanlar görür), ad soyad, ünvan, cep telefonu, dahili ve e-posta adresi (şifreyle onaylanır). Birimi yönetici değiştirir.
  - **Bildirimler:** e-posta (Anlık / Sabah özeti / Kapalı) ve telefon bildirimleri.
  - **Güvenlik:** şifre, parmak izi / Face ID, çıkış.
  - **Görünüm:** büyük yazı ve açık/koyu tema. **Gönderilerim:** gönderdiğiniz içerikler.
  - Yönetici, uygunsuz bir profil fotoğrafını Kullanıcılar › ⋯ › Profil fotoğrafını kaldır ile silebilir.
- **Bildirim zili:** sağ üstte; duyurular, liste güncellemeleri ve hatırlatmalar “Bugün / Bu hafta / Daha eski” diye gruplanır.
- **Duyuru şablonları:** Yeni içerikte “Şablondan başla” (denetim, eğitim, toplantı…); kendi metninizi “Şablon olarak kaydet” ile ekleyin.
- **Geçerlilik / gözden geçirme tarihi:** Protokol ve formlara tarih girin; yaklaşınca yöneticilere uyarı gider, Okuma raporu sayfasında listelenir.
- **Okuma raporu:** Zorunlu okumalarda kim, ne zaman okudu; **Excel olarak indir** (denetimlerde kanıt).
- **İşlem günlüğü:** Kim, ne zaman, ne yaptı (giriş, yayın, silme, liste yükleme, ayar değişikliği…).
- **Belge içinde arama:** Arama kutusu PDF, Word ve Excel eklerinin içindeki metni de arar.
- **WhatsApp ile paylaş:** İçerik ekranındaki WhatsApp düğmesi, portal bağlantısını gruba gönderir (içerik yine yalnızca giriş yapanlara açıktır).

## 16. Birden çok hastane ve birim (4.0)

Aynı siteyi başka birimler ve başka hastaneler de kullanabilir. **Kod tek, veriler ayrı:** her birimin kendi veritabanı ve dosya klasörü vardır; bir birimin kullanıcısı başka birimin kişilerini, nöbetlerini, hasta listelerini, dosyalarını ve bildirimlerini göremez.

1. **Sistem yöneticisi hesabı (bir kez):** İlk birimin yöneticisi **Yönetim → Ayarlar → Güvenlik → Sistem yönetimi** kartından hesabı oluşturur. Telefonunuza Google Authenticator veya Microsoft Authenticator kurun, ekrandaki QR kodu okutun ve uygulamanın verdiği 6 haneli kodu girin. Anahtarı güvenli bir yere not edin.
2. **Giriş:** Giriş ekranının altındaki **Sistem yönetimi** bağlantısı → e-posta + şifre + uygulamadaki kod. Bu hesap birimlerin içeriğini görmez; 30 dakika işlem yapılmazsa oturum kapanır.
3. **Hastane ve birim ekleme:** Sistem yönetimi → **Hastane ekle** → hastanenin altında **Birim ekle** → **Yönetici ekle** (ad, e-posta). Geçici şifre bir kez gösterilir; ilk girişte değiştirilir. İsterseniz e-posta (SMTP) ayarları başka bir birimden kopyalanır.
4. **Herkes aynı adresten girer:** E-posta ve şifre kişiyi kendi birimine götürür. Bir kişi yalnız bir birimde hesap açabilir. Birim yöneticisi ekibini kendi biriminden davet eder (QR ve davet bağlantıları birime özeldir).
5. **Dondurma:** Bir birim veya hastanenin tüm birimleri geçici olarak kapatılabilir; veriler silinmez, açınca kaldığı yerden devam eder.
6. **Cron:** Tek cron görevi yeterlidir; her birim ayrı ayrı çalıştırılır.

Mevcut kurulumunuz güncellemede hiçbir şey taşınmadan **ilk birim** olarak kaydolur; adresler, şifreler ve veriler aynen kalır. (Çok birimli yapı SQLite ile çalışır; MySQL kurulumları tek birimli kalır.)

## 17. Modüller ve roller (4.1)

**Modülleri açıp kapatmak (sistem yöneticisi):** Sistem yönetimi → hastanenin ⋯ menüsü → **Modüller (hastane geneli)**, ya da birimin ⋯ menüsü → **Modüller (bu birim)**. Birim için “Hastaneye uy / Açık / Kapalı” seçilir. Modüller: Nöbet listeleri ve takvim, Taraf / blok yerleşimi, Nöbet istekleri, Nöbet ilanı ve değişim, Eksik personel çağrısı, Değişim geçmişi, Telefon rehberi, Fazla mesai ücreti. Nöbet listeleri kapanırsa ona bağlı modüller de kapanır. Kapalı modül menüde görünmez ve sunucuda da kapanır; veriler silinmez, açınca geri gelir. Duyurular, belgeler, okuma takibi ve kullanıcılar her zaman açıktır.

**Roller (birim yöneticisi):** Yönetim → Ayarlar → **Güvenlik → Roller ve yetkiler → Rol ekle**. Her modül için kişinin **Göremez / Kullanır / Yönetir** olacağını seçin (ör. “Eksik sorumlusu”: Eksik personel çağrısı = Yönetir). Rolü kişiye **Kullanıcılar → Düzenle → Birime özel rol** ile verin. Rolü olmayan kişide temel yetki geçerlidir: Yayıncı yönetir, Üye kullanır. Yönetici her zaman tam yetkilidir. “Yönetir” verilen kişiye o modülün sorumlu bildirimleri de gider.

## 18. Hastane ortak alanları (4.2)

Aynı hastanedeki birimler iki şeyi paylaşır; başka hastaneler hiçbirini göremez.

**Ortak telefon rehberi:** Telefon rehberinde **Numara ekle** derken “Kimler görsün?” → **Tüm hastane** (varsayılan) ya da **Yalnız birimimiz**. Hastane rehberindeki numarayı yalnız ekleyen birim düzenleyip silebilir; diğer birimler numaranın yanında hangi birimin eklediğini görür. Excel'den / yapıştırarak eklerken “Hastane rehberine ekle” seçilebilir. Yönetici, biriminin mevcut numaralarını **Birim numaralarını hastaneye taşı** düğmesiyle tek seferde ortak rehbere aktarabilir.

**Hastane belgeleri:** Soldaki menüde **Hastane belgeleri** (sistem yöneticisi modülü kapatmadıysa). Yayıncı/yönetici **Belge ekle** ile protokol, talimat, form veya duyuru yayımlar; PDF, Word, Excel, resim eklenebilir, isteğe bağlı “Okudum, anladım” onayı istenir. Belge hastanedeki tüm birimlerde görünür ve diğer birimlere bildirim gider. Belgeyi yalnız yayımlayan birim düzenler veya kaldırır. **Okuma raporu**nda kendi biriminizin kişileri adıyla, diğer birimler yalnız sayıyla görünür (başka birimin personel adları gösterilmez). Hasta bilgisi içeren belge eklemeyin.

## 19. Mesajlaşma (4.3)

Üst çubuktaki konuşma balonu (veya soldaki **Mesajlar**). Her birimin **birim grubu** kendiliğinden vardır; birimin tüm etkin kişileri içindedir.

- **Birebir sohbet:** Yeni sohbet → kişiyi seçin. Kendi biriminizdeki kişilerle, aynı grupta olduğunuz kişilerle ve diğer birimlerden “Hastanedeki diğer birimler beni bulabilsin” seçeneğini açmış kişilerle yazışabilirsiniz.
- **Grup:** Yönetici / yayıncı (ya da rolünde “Mesajlaşma: Yönetir” olan) **Yeni grup kur** ile grup açar. Kendi biriminden herkesi; hastanenin diğer birimlerinden yönetici ve sorumluları ekleyebilir (ör. “Sorumlu hemşireler” grubu).
- **Grup yöneticisi:** grup bilgisinden ad/açıklama, “Yalnız yöneticiler yazsın” (duyuru grubu), üye ekle/çıkar, yönetici yap; herkesten mesaj silme. Herkes kendi mesajını herkesten silebilir, sohbeti sessize alabilir, gruptan çıkabilir.
- Fotoğraf (telefonda küçültülerek), PDF/Word/Excel ve diğer dosyalar (en fazla 25 MB) gönderilir; yalnız sohbetin üyeleri açabilir. Yanıtla, metni kopyala, kimler okudu.
- **KVKK:** T.C. kimlik numarası içeren mesaj gönderilmeden reddedilir. Hasta adı ve hasta bilgisi paylaşmayın.
- Bildirim: aynı birimdeki kişiye anında; başka birimdeki grup üyesine en geç ~5 dakika içinde (zamanlanmış görev). Sohbet açıkken yeni mesajlar birkaç saniyede gelir.

**4.4 ile eklenenler:**
- **Sesli mesaj:** yazı kutusunun yanındaki mikrofon → kayıt başlar, tekrar dokununca gönderilir (en fazla 5 dk). Tarayıcı mikrofon izni ister. Güncellemede yeni `.htaccess` dosyası da yüklenmeli (mikrofon yalnız kendi sitemize açıktır).
- **Anket:** ataç → Anket; tek ya da çok seçimli. Oy verenleri anketi açan ve grup yöneticisi görür.
- **Tepki:** mesajın ⋯ menüsünün üstündeki 👍 ❤️ 😂 😮 😢 🙏; aynısına tekrar dokununca kalkar.
- **İlet:** ⋯ → İlet → sohbeti seçin (fotoğraf/dosya da kopyalanır, “İletildi” yazar).
- **Sabitle:** ⋯ → Sabitle (grupta yönetici, birebirde iki taraf). Sohbetin üstünde çubuk olarak görünür.
- **@bahsetme:** “@” yazınca üyeler önerilir. Adı geçen kişiye sohbeti sessize almış olsa bile bildirim gider.
- **Davet bağlantısı:** grup bilgisi → Davet bağlantısı (1/7/30 gün). Hastanenizdeki biri bağlantıyla gruba katılır; işiniz bitince kapatın.
- **Saklama süresi (KVKK):** grup bilgisi → Mesajları sakla (süresiz / 30 gün / 90 gün / 6 ay / 1 yıl / 2 yıl). Süresi geçen mesajlar ve dosyaları her gün kendiliğinden silinir.

**4.6 ile eklenenler (sohbet, grup ve gizlilik ayarları):**
- **Mesaj ayarları** (Mesajlar sayfasında ⚙): son görülme ve çevrimiçi (herkes / kişilerim / hiç kimse — kapatan başkalarınınkini de göremez), hakkımda ve kimler görsün, okundu bilgisi (birebirde karşılıklı; gruplarda hep açık), **beni gruplara kim ekleyebilir** (herkes / yalnız birimim / hiç kimse — eklenemeyenlere davet bağlantısı gönderilir), **diğer birimler beni bulabilsin** (açan kişiye hastanenin diğer birimlerinden özel mesaj yazılabilir), **bana kimler yazabilir**, yeni sohbetlerde varsayılan kaybolan mesaj süresi, engellenenler, yazı boyutu, sohbet arka planı, Enter ile gönder, fotoğrafları otomatik göster.
- “Kişilerim” = biriminiz + ortak grup ya da sohbetiniz olan kişiler. Başka hastanedekiler hiçbir ayarla görünmez.
- **Engelle:** birebir sohbette ⋯ → Engelle. Engellenen kişi size yazamaz, sizi gruba ekleyemez; ortak gruplarda mesajları görünmeye devam eder.
- **Sohbet listesi:** Tümü / Okunmamış / Gruplar / Arşiv süzgeçleri; satırın ⋯ menüsünden listede sabitle (en fazla 3), arşivle, okunmadı işaretle, sessize al (8 saat / 1 hafta / her zaman), sohbeti temizle, birebir sohbeti sil (yeni mesaj gelirse yeniden görünür, eski mesajlar gelmez).
- **Mesaj:** kendi yazı mesajınızı 15 dakika içinde düzenleyin (“düzenlendi” yazar), **benden sil**, yıldızla (Mesajlar → ★ Yıldızlı mesajlar).
- **Sohbet ⋯:** sohbette ara, medya / belgeler / bağlantılar, sessize al, sohbeti dışa aktar (.txt), temizle, engelle, sil. Başlıkta “çevrimiçi / son görülme” ve “yazıyor…”. Başlığa dokununca grup bilgisi ya da kişinin profili açılır.
- **Grup ayarları (grup yöneticisi):** grup fotoğrafı, grup bilgisini kimler düzenleyebilir (yöneticiler / tüm üyeler), kimler üye ekleyebilir, **yeni katılımcıları onayla** (davet bağlantısıyla gelenler yöneticinin onayını bekler), yalnız yöneticiler mesaj göndersin, saklama süresi (24 saat ve 7 gün de seçilebilir). Yönetici kendi yöneticiliğinden ayrılabilir (en az bir yönetici kalır).

## 20. Sistem yöneticisinin birime girmesi

Sistem yönetimi → birimin satırında **Birime gir**. Birimde yönetici yetkisiyle her şeyi görür ve yönetirsiniz (kişiler, nöbet listeleri, ayarlar, roller, belgeler); dondurulmuş birime de girilebilir. Ekranın üstünde “Sistem yöneticisi olarak … birimindesiniz” şeridi görünür; **Sistem paneline dön** ile çıkılır. Giriş, çıkış ve yapılan her işlem birimin kendi **İşlem günlüğü**ne “Sistem yöneticisi” adıyla yazılır. Sistem yöneticisi birimde bir kişi olmadığı için kişi listelerinde görünmez, bildirim almaz, birim adına mesaj yazmaz.

## 21. Nöbet çizelgesini portalda hazırlama (4.5)

Excel kullanmayan birimler için: **Nöbet → Çizelge** sekmesi (yönetici, yayıncı ya da rolünde “Nöbet çizelgesi hazırlama: Yönetir” olan; Google E-Tablolar’a bağlı listelerde kullanılmaz).

1. Listeyi ve ayı seçin. Taslak yoksa nöbete dahil kişilerle boş çizelge açılır (listede o ayın nöbetleri varsa onlar gelir). **+** ile kişi ekleyin, adına dokunup satırı temizleyin ya da çıkarın.
2. **Gereken kişi** sayılarını (hafta içi / hafta sonu-tatil, gündüz / gece) ve gündüz, gece kodlarını seçin.
3. **Fırça:** üstteki koddan birini seçip hücrelere dokunun; fırça seçili değilken hücreye dokununca kod listesi açılır. Onaylı istek günleri taralıdır (B boşluk, İ yıllık izin). Sağda kişi başı saat, altta gün gün gündüz/gece sayısı (eksikse kırmızı).
4. **Denetle:** dinlenme (en az 16 saat), üst üste çalışma (en fazla 24 saat), uzun boşluk (en fazla 4 gün), onaylı isteğe yazılan nöbet ve eksik günler listelenir; hücreler kırmızı çerçevelenir.
5. **Otomatik doldur:** eksik günlere kurallara ve onaylı isteklere uyan kişileri adalet sırasıyla yazar (ay içinde az saat → son 7 günde az nöbet → kura); dolu hücrelere dokunmaz.
6. **Yapıştır / CSV:** başka bir programdan (hastane bilgi sistemi dışa aktarımı dahil) kopyalanan tablo (ilk sütun ad, başlıkta gün numaraları) ya da “Ad; tarih; kod” satırları aktarılır.
7. Taslak 20 saniyede bir kendiliğinden kaydedilir; ekip görmez. **Yayınla:** çizelge Excel görünümüyle listenin yeni sürümü olur; Takvimim, Kim nöbette, blok yerleşimi, ilan, eksik çağrısı ve hatırlatmalar bu çizelgeyle çalışır. (Liste bir anda tek ay gösterir; gelecek ayı yayınlayınca liste o aya geçer, önceki ay sürümlerde kalır.)


## 22. Bildirimler (4.7)

**Anlık, sayfa yenilemeden:** Uygulama açıkken yeni mesaj, çağrı, duyuru ve diğer bildirimler birkaç saniye içinde sağ üstte (telefonda en üstte) kart olarak çıkar. Kartta gönderen, metin ve sitenin simgesi görünür; mesaj kartından **Yanıtla** ile sohbeti açmadan yanıt verilir, **Okundu say** ile kapatılır. Zil ve mesaj simgesindeki sayılar, sekme başlığı “(3) …” ve ana ekrana eklenmiş uygulamanın simgesindeki rozet de kendiliğinden güncellenir. Kısa bir ses ve (telefonda) titreşim olur.

**Telefona üstten bildirim:** Hesabım → Bildirimler → **Bildirimleri aç**. Uygulama kapalıyken de bildirim telefona, sitenin simgesi/logosuyla gelir (logo: Ayarlar → Genel → marka; yüklenmediyse dupcii simgesi). Aynı sohbetten art arda gelen mesajlar tek bildirimde toplanır; bildirimde **Sohbeti aç / Okundu say** düğmeleri vardır. Eksik personel çağrısı kapatılana kadar ekranda kalır.
- **Android:** Chrome ile siteyi açın → Bildirimler → Aç. “Uygulama olarak yükle” düğmesiyle ana ekrana ekleyin; bildirimler uygulama gibi üstten (açılır) gelir.
- **iPhone (iOS 16.4+):** Safari → Paylaş → **Ana Ekrana Ekle** → ana ekrandaki dupcii simgesinden açın → Bildirimler → Aç. iPhone Ayarlar → Bildirimler → dupcii'de “Afişler: Kalıcı” seçilirse bildirim üstte kalır.
- Bildirim içeriği telefona **uçtan uca şifreli** gider (Google/Apple içeriği göremez).

**Kişisel ayarlar (Hesabım → Bildirimler):** her kategori (mesajlar, eksik personel çağrısı, duyurular, hastane belgeleri, nöbet, değişim/ilan, istekler, onay bekleyenler, sistem) için ayrı ayrı “Telefon” ve “Ekranda”; **Duraklat** (1 saat / 8 saat / yarın sabaha kadar); **sessiz saatler** (bildirim sessiz gelir); kilit ekranında içeriği gösterme; ses ve titreşim; **Bildirim alan cihazlarım** (cihaz başına deneme, kaybolan cihazı kaldırma). E-posta tercihi artık telefon bildirimini etkilemez.

**Yönetici (Ayarlar → Bildirimler → Bildirim politikası):** kaç kişide telefon bildiriminin açık olduğu ve açmayanların listesi; kategori başına birim varsayılanları; **zorunlu** kategoriler (kişi kapatamaz; sessiz saat ve duraklatmada da gelir — varsayılan: eksik personel çağrısı); **telefonda içeriği gizle (KVKK)** — kilit ekranında yalnız “Yeni mesaj” gibi genel yazı; sessiz saatlere izin.

**Bildirim merkezi:** zil → **Tüm bildirimler**: kategori süzgeci, okunmamışlar, tek tek silme, tümünü okundu say, okunanları sil (bildirimler 90 gün saklanır).

Başka birimdeki grup üyelerine mesaj ve hastane belgesi bildirimi de artık zamanlanmış görevi beklemeden hemen gider (site kendi adresine imzalı kısa bir istek atar; zamanlanmış görev yedek olarak çalışmaya devam eder).

## 23. Mesajlaşma 4.8 — WhatsApp özellikleri

**Yazma çubuğu:** solda 😊 emoji paneli (son kullanılanlar + kategoriler), sağda 📎 Ekle ve 📷 Kamera; boşken mikrofon (sesli mesaj), yazınca gönder düğmesi. Yazdığınız ama göndermediğiniz mesaj **taslak** olarak kalır (listede “Taslak:”). Ekran görüntüsünü yapıştırabilir, bilgisayarda dosyaları sohbete sürükleyip bırakabilirsiniz.

**Göndermeden önce önizleme:** Fotoğraf, video ya da dosya seçince (galeri, kamera, yapıştırma, sürükle-bırak) her zaman önizleme açılır: altına açıklama yazabilir, tek seferlik seçebilir, **Gönder** ya da **Vazgeç** diyebilirsiniz. Yazı kutusunda yazılmış metin açıklamaya taşınır.

**Ekle:** Fotoğraf ve video (birden çok), **Kamera** (telefonda kamera uygulaması açılır; bilgisayarda tarayıcı içinden fotoğraf çekme ve video kaydı), Belge, **Tek seferlik fotoğraf/video** (alıcı bir kez açar, iletilemez, gönderen de açamaz; “Açıldı” görünür), **Konum** (Google Haritalar / OpenStreetMap ile açılır), **Kişi** (birim kişileri ve telefon rehberinden; kartta “Ara” ve “Mesaj”), Anket. Video en fazla 64 MB, diğer dosyalar 25 MB; videolar iPhone'da da oynar.

**Mesaja dokunma:**
- **Telefonda mesaja uzun basın** (bilgisayarda sağ tık ya da ⋯): üstte tepki emojileri (+ ile istediğiniz emoji), tek dokunuşla **Yanıtla, Yıldızla, Kopyala, İlet**; altta Özelden yanıtla, Seç, Düzenle, Sabitle, Bilgi (kimler okudu), Benden sil, Herkesten sil.
- **Mesajı sağa kaydırın** → alıntıyla yanıt. Alıntıya dokununca asıl mesaja gider.
- Bilgisayarda mesajın yanındaki 😊 → hızlı tepki, yıldız, yanıt.
- **Seç** ile birden çok mesajı birlikte yıldızlayın, kopyalayın, iletin ya da silin.
- Sesli mesajlarda **1× / 1,5× / 2×** hız; metindeki bağlantılar ve telefon numaraları tıklanır; tek emoji büyük görünür.
- Sohbete girince “**N okunmamış mesaj**” ayıracı ve aşağıda yeni mesaj sayılı “en alta in” düğmesi.

**Grupta gönderene dokunun** (ad ya da fotoğraf): profil açılır — **Mesaj**, **Sesli ara**, **Görüntülü ara**, **Telefonu ara** (birim kişisinin kayıtlı telefonu), engelle.

**Grup yöneticisi:** üye menüsünde **Yazmasını kısıtla** (okur ama yazamaz; birim grubunda da), **Gruptan çıkar ve engelle** (davet bağlantısıyla ya da eklenerek dönemez; grup bilgisinde “Gruptan engellenenler” → Engeli kaldır). **@herkes** ile gruptaki herkese (sessize alanlara da) seslenebilir.

**Sesli ve görüntülü arama:** birebir sohbetin üstündeki 📞 / 🎥 ya da profilden. Aranan kişiye uygulama kapalıyken de telefon bildirimi gider; açınca gelen arama ekranı çalar (Yanıtla / Reddet). Görüşmede sessize alma, kamera aç/kapa, kamerayı çevirme, küçültüp sohbete dönme. Ses ve görüntü cihazlar arasında doğrudan, şifreli akar; sunucudan geçmez, kaydedilmez. Sohbette “Sesli arama 2:31”, “Cevapsız arama” kaydı ve **Mesajlar › Aramalar** sekmesinde geçmiş. Hastanenin farklı birimleri arasında da çalışır.
- Yönetici: **Ayarlar › Genel › Sesli ve görüntülü arama** ile kapatabilir. Bazı hastane ağları / mobil operatörler doğrudan bağlantıyı engellerse orada bir **TURN sunucusu** (adres, kullanıcı adı, parola) tanımlayın; böylece arama her ağda çalışır.
- Güncellemede yeni `.htaccess` dosyası da yüklenmeli (kamera ve konum izni yalnız kendi sitemize açılır).

## 24. İzin bitişiği hafta sonu ve ekstra nöbet (4.9)

**İzin bitişiği hafta sonu:** Hafta içi en az 5 iş günü (Pazartesi–Cuma) izinli olan kişi, izninin **hemen öncesindeki** ve **hemen sonrasındaki** Cumartesi–Pazar günlerinde ekstra nöbete çağrılmaz. Eksik personel çağrısında (ve kaydırmada) “İzin hafta sonu” şartı olarak görünür, nedeni yazar. İzin: listedeki izin kodları (Yİ, Rp, İ…) ya da onaylı yıllık izin isteği; o haftadaki tam gün resmî tatil izin haftasına sayılır; iki haftalık izinde aradaki hafta sonu da korunur. Gün sayısı **Ayarlar › Nöbet › Nöbet kuralları**ndan değiştirilir (0 = kapalı).

**Nöbet devral (4.10):** Nöbet › **Ekstra nöbet** › **Nöbet devral**. Birinden nöbet almak istediğinizde, bugünden ay sonuna kadar **hem sizin alabileceğiniz hem de nöbet sahibinin bırakabileceği** tüm nöbetler gün gün, kişi kişi listelenir. Sizin için: o gün boş olmanız, boşluk/izin isteğinizin olmaması, dinlenme süresi, üst üste çalışma. Nöbet sahibi için: nöbeti bırakınca kendi boşluk kuralının bozulmaması. Kabul edilmiş değişimler hesaba katılır; ilana konmuş nöbetler “İlanda” rozetiyle üstte. Üstteki gün şeridinden bir güne dokununca **yalnız o gün** açılır ve uygun olmayan nöbetler de nedenleriyle (“Sen: …”, “Ayşe: …”) görünür; vardiya türüne göre süzülebilir. **İste** → nöbet sahibine bildirim gider; aynı sayfada “Senden nöbet isteyenler” bölümünden **Ver / Verme** der. Verince kurallar yeniden denetlenir, devir kaydı oluşur, sorumluya “Excel’e işlenecek” bildirimi gider; aynı nöbet için diğer istekler kapanır.

**Eksik çağrılarına gönüllü:** Nöbet › Ekstra nöbet › **Eksik çağrılarına gönüllü**. Kişi ay için “Ekstra nöbet istiyorum” der; hangi vardiyaları (24 saat / gündüz / gece) alabileceğini ve uygun tüm günler mi yoksa seçtiği günler mi olduğunu belirtir. İstek gününden ay sonuna kadar her gün, her vardiya için kurallara göre ✓/✗ ve nedeni listelenir: o gün nöbeti ya da izni olmaması, onaylı/bekleyen boşluk ve yıllık izin isteği, izin bitişiği hafta sonu, dinlenme süresi, üst üste çalışma (kabul edilmiş değişimler ve seçilmiş çağrılar dahil); gereken sayıya göre eksik olan günler işaretlenir. İstek verince sorumlulara bildirim gider.
- Sorumlu: aynı sayfada **İsteyenler** sekmesi — kimler istedi, gün gün kimler uygun, o gün kaç kişi eksik; satırdan doğrudan **Çağrı aç**.
- Eksik personel çağrısında ekstra nöbet isteyen ve uygun olan kişiler **“Ekstra istiyor”** rozetiyle en üstte çıkar.
- Kurallar her açılışta güncel listeye göre yeniden hesaplanır (liste değişirse uygun günler de değişir).

## 25. QR ile bilgisayara giriş ve bağlı cihazlar (4.11)

**Bilgisayarda şifresiz giriş:** Giriş ekranında **Telefonla QR kod okutarak giriş** → karekod çıkar. Telefonda dupcii açıkken **Hesabım › Güvenlik › Bilgisayarda oturum aç › QR kodu okut** (ya da telefonun kendi kamerasıyla okutun). Telefonda bilgisayarın tarayıcısı ve IP adresi görünür; **Onayla** deyince bilgisayar girer.
- Karekod 2 dakika geçerli ve tek kullanımlık; süresi dolunca yenisi kendiliğinden çıkar.
- Karekodun fotoğrafını çeken başkası giremez: oturum yalnız karekodu ekranında gösteren tarayıcıda açılır.
- Karekodu siz okutmadıysanız onaylamayın (başkası size karekod okutarak hesabınıza girmeye çalışıyor olabilir).
- Çok birimli kurulumda bilgisayar doğrudan sizin biriminize girer.

**Güvenli çıkış:** QR ile açılan bilgisayar oturumu **tarayıcı kapanınca** ve **8 saat işlem yapılmayınca** kendiliğinden kapanır (ortak bilgisayarlar için). Kendi bilgisayarınızda karekod ekranındaki “Bu bilgisayarda oturumum açık kalsın”ı açabilirsiniz.

**Bağlı cihazlar:** Hesabım › Güvenlik › **Bağlı cihazlar** — hesabınızın açık olduğu her cihaz (tarayıcı, giriş yolu, son etkinlik, IP). Herhangi birinde **Çıkış yap** ya da **Diğer tüm cihazlardan çıkış yap**: o cihaz bir sonraki işleminde giriş ekranına düşer ve o cihazdaki önbellek ve taslaklar silinir. Hesabım › Çıkış yap da bu cihazdaki oturumu kapatır.

## 26. Hastane yemek listesi (4.12)

**Listeyi yükleme (yöneticiler / “Yemek listesi: Yönetir” yetkisi olanlar):** Sol menü › **Yemek listesi** › **Liste yükle** → mutfağın aylık listesi (PDF, Excel ya da CSV). Okunan menü kaydetmeden önce gün gün tabloda gösterilir; yanlış bölünen ya da birleşen satırları düzeltip **Kaydet**. “Bu dosyada olmayan günleri sil” açıksa o ayın listesi tamamen yenilenir.
- PDF: “TARİH / KAHVALTI / ÖĞLE YEMEĞİ / AKŞAM YEMEĞİ” sütunlu tablo (aylık yemek listesi formu). Satır kıran yemekler (“Domates-” + “salatalık”) birleştirilir; sayfaya bölünen günler ve satırın ortasındaki tarihler doğru güne yazılır.
- Excel / CSV: aynı sütunlar. Tarih yalnız günün ilk satırındaysa alt satırlar aynı güne eklenir; hücrede alt alta ya da virgülle yazılmış yemekler ayrı kalem olur.
- **Elle gir:** ayın tüm günleri tabloda açılır (her satıra bir yemek). **Bu günü düzenle:** tek günü değiştirir.
- Çok birimli kurulumda liste hastanenin ortak veritabanındadır: bir birimin yüklediğini aynı hastanenin tüm birimleri görür.

**Görüntüleme:** Gün gün (oklar, gün şeridi, telefonda sağa/sola kaydırma) ya da **Ay** tablosu. Saate göre o an geçerli öğün **Şimdi**, ardından gelen **Sıradaki** olarak işaretlenir: kahvaltı 01:00'den, öğle 12:00'den, akşam 18:00'den itibaren (saatler yemek ayarlarından değişir). Nöbet günlerinde o nöbetin saatlerine düşen öğünler **Nöbetinde** olarak işaretlenir (ör. 08–08 nöbette öğle, akşam ve ertesi günün kahvaltısı; 16–08 nöbette akşam ve kahvaltı). Takvimim'de nöbet günü seçilince “Bu nöbetteki yemekler” de görünür.

**Ana sayfa kartı:** Şimdiki öğün ve oklarla sıradaki öğünler; nöbet yaklaşırken o nöbetin öğünleri. Kart Hesabım › Görünüm › Ana sayfam'dan ya da yemek ayarlarındaki “Ana sayfamda göster” ile kapatılır.

**Kim görür:** Yemek listesi › ayarlar (kaydırıcı simgesi):
- Yönetici: öğün saatleri ve birim varsayılanı (**Herkes, her gün** ya da **Yalnız nöbetçiler**).
- Herkes kendisi için: birimin ayarına uy / her gün göster / **yalnız nöbetlerimde göster** (nöbet sürerken ya da 18 saat içinde başlayacakken) / **gizle** (menüde ve ana sayfada görünmez). Aynı seçim Ayarlar › Genel'de de var.
- Modül sistem yöneticisi tarafından hastane ya da birim için kapatılabilir; rollerde “Yemek listesi” yetkisi ayrıca verilir.

## 27. Kişi kartı ve güvenlik güncellemesi (4.13)

**Kişi kartı:** Uygulamanın her yerinde bir kişinin adına ya da fotoğrafına dokununca kart açılır. Bu yerler:
- ana sayfa "Bugün nöbette" ve bloklar, ekip rehberi, telefon rehberindeki ekip
- nöbet ilanları ve başvurular, eksik personel çağrısı, ekstra nöbet / devral listeleri
- nöbet istekleri, duyuru yazarları, okuma raporu

Kartta şunlar bulunur:
- **Mesaj**, **Sesli ara**, **Görüntülü** (uygulama içi)
- **Telefon**, **SMS**, **WhatsApp**, **E-posta** (kişi izin verdiyse)
- dahili numara, son görülme
- **yaklaşan nöbetleri** (şu an nöbetteyse işaretli) ve izin günleri

Hesabı olmayan, yalnız listede adı geçen kişide nöbetler görünür.

**İletişim gizliliği (KVKK):** Hesabım › Kişisel bilgiler:
- "Cep telefonum ekip rehberinde görünsün" — varsayılan açık.
- "E-posta adresim ekip arkadaşlarıma görünsün" — varsayılan kapalı.

Yöneticiler ve sorumlular her zaman görür.

**QR girişi:** Bilgisayarda karekodun yanında 2 haneli bir sayı çıkar. Telefonda 3 sayıdan doğrusuna dokunmadan onay olmaz; yanlış sayı seçilirse karekod iptal olur. Size bağlantı gönderilerek hesabınıza girilmesine karşı.

**Yemek listesi sahipliği:** Çok birimli kurulumda hastanenin yemek listesini ilk yükleyen birim yönetir. Diğer birimler listeyi görür ve yalnız kendi görünürlük ayarını değiştirir. Yöneten birim, yemek ayarlarından "Liste yönetimini bırak" ile listeyi devredebilir.

**Güvenlik:**
- Şifre değişince diğer tüm cihazlardaki oturumlar kapanır; sıfırlanınca hepsi kapanır.
- Geçici şifreyle giren kişi şifresini değiştirmeden uygulamayı kullanamaz.
- Giriş denemeleri hesap başına da sınırlıdır. E-postanın kayıtlı olup olmadığı yanıttan anlaşılmaz.
- Davetsiz kayıt IP başına saatte 20 ile sınırlıdır.
- Nöbet listesi ve mesaj / hastane belgesi dosyaları rol yetkisine göre indirilir.
- Ortak bilgisayardaki (tarayıcı kapanınca biten) oturumda kişisel önbellek kalıcı tutulmaz.
- HTTPS'te HSTS açıktır.

## 28. 24 saatlik nöbetin gündüzünü / gecesini ayrı verme (4.14)

24 saatlik (08-08) nöbetin tamamı yerine yalnız **gündüzü (08-16)** ya da yalnız **gecesi (16-08)** de verilip alınabilir. Kalan kısım nöbet sahibinde kalır; o gün boşalmadığı için uzun boşluk kuralı etkilenmez.

**Nerede seçilir:**
- **Değiş / Devret** penceresinin Devret sekmesinde: Tümü / Yalnız gündüz / Yalnız gece.
- **Nöbetini ilana koy** penceresinde (Devret).
- **Ekstra nöbet › Nöbet devral** sayfasında. 24 saatlik nöbetlerde "Tümünü iste", "Gündüzü 08-16" ve "Gecesi 16-08" düğmeleri çıkar. Gündüz / Gece süzgeci, alınabilir parçası olan 24 saatlik nöbetleri de gösterir.

**Kurallar:** Alan kişi için dinlenme ve üst üste çalışma süresi parçaya göre denetlenir. Alanın o gün tamamlayan parçası varsa (ör. kendisi 08-16, gecesini alıyor) iki parça 24 saate birleşir.

**Excel'e işleme:** Sorumluya "Excel'e işlenecek" olarak hangi parçanın kime geçtiği yazılır (ör. "8 8, yalnız gündüz 08-16"). Excel'de veren 16-08 (ya da 08-16), alan diğer parça olarak güncellenince istek kendiliğinden "listeye işlendi" olur.

**Excel görüntüleyicide "Sadece ben":** Ad artık kelime kelime ve sırasıyla eşleşir. Adı benzeyen başka kişiler (ör. ad ve soyadı yer değiştirmiş biri ya da adının içinde sizin adınız geçen biri) artık sizin satırınız sayılmaz.

**4.14.1 görünüm düzeltmeleri:**
- Telefonda birden çok düğmesi olan satırlarda (ör. Nöbet devral) düğmeler yazının altına iner; yazı tam genişlikte kalır, kelimeler alt alta dizilmez.
- Masaüstünde Nöbet sekmeleri (Takvimim … Excel liste) tek satıra sığmazsa alt satıra geçer.
- Yatay kayan şeritler (gün şeridi, filtreler) fare tekerleğiyle ve basılı tutup sürükleyerek kaydırılır; ince kaydırma çubuğu da görünür.
- Geliştirici için `nobetmed-dev/audit-mobil.mjs` tüm sayfaları telefonda ve masaüstünde gezip sıkışan yazıyı, yatay taşmayı ve fareyle ulaşılamayan şeritleri raporlar (test setinin sonunda çalışır).

## 29. Abonelik ve ödeme (4.15)

> **4.32.0'dan itibaren abonelik kişi başınadır** (birim başına değil). Bu bölümdeki “birim” anlatımları için güncel kurallar **§52**'dedir; ödeme yöntemleri, PayTR / iyzico / havale kurulumu aynen geçerlidir.

Tamamı **sistem yöneticisi panelinde, "Abonelik ve ödeme" sekmesinde** yönetilir. Kurulumda her şey kapalıdır; siz açana kadar hiçbir birim bir şey görmez ve kısıtlanmaz. Yalnız çok birimli (SQLite) kurulumda çalışır; tek birimli MySQL kurulumunda abonelik yoktur.

### Anahtarlar (birbirinden bağımsız)
- **Abonelik sayfası birimlere görünsün:** Birim yöneticileri Yönetim › Abonelik sayfasında paketleri görür ve isterse öder. Kimse kısıtlanmaz. Yayılma döneminde gönüllü ödemeye açmak için kullanın.
- **Ödeme zorunluluğu:** Açıkken süresi dolan birim önce *ek süre* (varsayılan 7 gün) boyunca çalışır, sonra **ücretsiz pakete** düşer. Ücretsiz paket yoksa **salt okunur** olur: görüntüleme ve ödeme açık, yazma kapalı. Paketteki modüller ve kişi sınırı uygulanır.
  - Açarken aboneliği olmayan birimler için seçim sorulur: deneme başlat / ücretsiz tanımla / dokunma.
- **Yeni birimlere otomatik deneme:** Aboneliği olmayan birim ilk açılışta deneme süresini (varsayılan 30 gün) başlatır.
- **Hatırlatmalar:** Deneme ya da abonelik bitmeden 7, 3 ve 1 gün önce ve bitince birim yöneticilerine bildirim gider; her eşik bir kez.

### Birim işlemleri ("İşlemler" düğmesi)
- **Etkinleştir:** Bir paketi 1 / 3 / 6 ay, 1 yıl ya da belirli bir tarihe kadar açar (sözleşmeli kurum, havale vb.).
- **Deneme:** İstediğiniz gün sayısıyla deneme başlatır.
- **Uzat:** Denemeye ya da aboneliğe gün ekler.
- **Diğer:** Ücretsiz tanımla (süresiz, kısıtsız; pilot birim), Askıya al, Kaydı sıfırla, not.
- **Geçmiş:** Birimin abonelik olayları ve fatura bilgileri.
- Toplu: "Aboneliği olmayan tüm birimlere deneme başlat".

### Paketler
Ad, açıklama, aylık ve yıllık fiyat (TL, KDV hariç), kişi sınırı (0 = sınırsız), açık modüller, "ücretsiz paket" ve "satışta" işaretlerinden oluşur.
- Duyurular, belgeler, kullanıcılar ve ayarlar her pakette vardır.
- Örnek paketler (Temel ücretsiz, Profesyonel, Kurumsal) ve fiyatları yalnızca başlangıç içindir; satıştan önce fiyatları kendiniz belirleyin.
- Kullanılmış paket silinmez, satıştan kaldırılır.

### Ödeme (birim yöneticisi öder)
Yönetim › Abonelik sayfasında birim yöneticisi:
1. Fatura bilgilerini girer: unvan, vergi no ya da T.C. kimlik no, adres, il, telefon, e-posta.
2. Paketi ve aylık ya da yıllık dönemi seçer.
3. Sözleşmeyi onaylar (metin girildiyse).
4. Yöntemi seçer:
   - **PayTR:** Ödeme sayfası pencere içinde açılır. PayTR'nin imzalı bildirimi gelince abonelik uzar.
   - **iyzico:** iyzico ödeme sayfasına gider ve geri döner. Sonuç iyzico'dan imzalı sorguyla doğrulanır.
   - **Havale / EFT:** Banka bilgisi ve **ödeme kodu** gösterilir; açıklamaya bu kod yazılır. Para hesaba geçince panelde Ödemeler › ilgili kayıt › "Ödeme alındı" ile onaylarsınız.

Ödemeden sonra:
- Süre, kalan deneme ya da abonelik süresinin üstüne eklenir.
- Otomatik yenileme yoktur; bitişe yakın hatırlatma gider.
- Tutar her zaman sunucuda paketten hesaplanır.
- Aynı bildirim iki kez işlenmez; eksik tutar kabul edilmez.
- Kart bilgisi sunucuya hiç gelmez.

Paneldeki Ödemeler bölümünden fatura numarası girilir ve iade edilen ödemeler işaretlenir. Paranın iadesi sağlayıcı panelinden yapılır; abonelik süresini gerekirse elle kısaltın.

### PayTR kurulumu
1. PayTR'de mağaza başvurusu yapın; onaylanınca Mağaza Paneli › Bilgi sayfasında **Mağaza no**, **Mağaza parola** ve **Mağaza gizli anahtar** yazar.
2. Mağaza Paneli › Destek & Kurulum › Ayarlar › **Bildirim URL** alanına panelde gösterilen adresi girin: `https://siteniz/odeme.php?p=paytr`.
3. Panelde PayTR'yi açın, üç bilgiyi girin, **Test modu** açıkken PayTR test kartlarıyla deneyin, sonra test modunu kapatın.

### iyzico kurulumu
1. iyzico'da üye iş yeri başvurusu yapın. Önce **sandbox** (sandbox-merchant.iyzipay.com) hesabıyla deneyin.
2. Ayarlar › Firma Ayarları'ndaki **API anahtarı** ve **Gizli anahtar**ı panele girin; deneme ortamı açıkken deneyin, sonra canlı anahtarlarla deneme ortamını kapatın.
3. Dönüş adresi (`https://siteniz/odeme.php?p=iyzico`) ödeme başlatılırken otomatik gönderilir.

### Satışa geçmeden önce
- **Sözleşme metni:** Paneldeki "Mesafeli satış sözleşmesi ve ön bilgilendirme metni" alanını doldurun. Birim yöneticisi ödeme öncesi onaylar; onay (tarih, kişi, IP) ödeme kaydına yazılır.
- **Sağlayıcıların istedikleri:** PayTR ve iyzico başvuruda sitenizde iletişim bilgisi, iade/iptal koşulları, gizlilik ve KVKK metinleri ile mesafeli satış sözleşmesi görmek ister.
- **Fatura:** e-Fatura / e-Arşiv faturayı muhasebe programınızdan kesip numarasını panele girin.
- **Sunucu:** Hostinger'da PHP **cURL** eklentisi açık olmalı; kapalıysa panel uyarır. Site **HTTPS** üzerinden yayında olmalı.
- **KVKK:** Sağlık personeli verisi için sunucunun Türkiye'de olması, VERBİS kaydı ve hastanelerle veri işleme sözleşmesi önerilir.
- **Gizli anahtarlar:** Veritabanında şifreli saklanır ve panele geri gönderilmez. Değiştirmek için yeniden yazmanız yeterli.

## 30. Birim açma başvurusu ve doğrulama (4.16)

Yeni bir birimin sorumlusu portala kendisi başvurur; **hiçbir birim sistem yöneticisi onaylamadan açılmaz.** Yalnız çok birimli (SQLite) kurulumda çalışır. Kurulumda kapalıdır.

### Açmak
1. Sistem yönetimi › **Başvurular** › **Ayarlar** › "Birim başvurularını kabul et".
2. Giriş ekranında "Biriminiz portalda yok mu? **Birim açma başvurusu**" bağlantısı görünür. Doğrudan bağlantı: `https://siteniz/#/basvuru` (Ayarlar'daki "Bağlantıyı kopyala").
3. Doğrulama kodları ve sonuç e-postaları, e-posta ayarı yapılmış bir birimin (Ayarlar › E-posta) ayarıyla gider. Hangi birimin kullanılacağını Başvurular › Ayarlar'dan seçebilirsiniz. Hiçbir birimde e-posta ayarı yoksa kod gönderilemez ve başvurular "e-posta doğrulanmadı" işaretiyle gelir. O durumda başvuranı telefonla doğrulayın.

### Sorumlu ne yapar (başvuru adımları)
1. **E-posta:** Kullandığı e-postayı yazar ve gelen 6 haneli kodu girer. Kod 10 dakika geçerlidir ve 5 hatalı denemede kilitlenir. Bu e-posta birimdeki sorumlu (yayıncı) hesabı olur. Formda kurum e-postası istenmez; başvuran kurum e-postası kullandıysa inceleme ekranında güven işareti olarak görünür.
2. **Hastane:** Hastanesini arayıp seçer ve o hastanede portalı kullanan birimleri görür. Birimi zaten varsa yeni başvuru yerine o birimin sorumlusundan davet ister. Hastanesi listede yoksa "Hastanem listede yok" deyip hastanenin adını ve ilini yazar.
3. **Birim ve kendisi:** Birim adı, yaklaşık kişi sayısı, ad soyad, unvan, birimdeki görevi ve cep telefonu.
4. **Belge (isteğe bağlı ya da zorunlu):** Görevlendirme yazısı ya da kurum kimlik kartı (PDF, JPG ya da PNG, en fazla 3 MB). Fotoğraf telefonda küçültülür.
5. **Onaylar ve gönderim:** Beyan ve aydınlatma metni onaylanır, başvuru gönderilir. Sorumluya bir **takip bağlantısı** e-postayla gelir. Bu bağlantıdan durumu görür, istenen bilgiyi ya da belgeyi gönderir ya da başvurusunu geri çekip siler.

### Sahte birim açılmasını önleyen katmanlar
- **Elle onay:** Sistem yöneticisi onaylamadan birim açılmaz.
- **E-posta doğrulama:** Kod olmadan form açılmaz. Bir kişi yalnız bir birimde hesap açabildiği için başka birimde kayıtlı e-postayla başvuru yapılamaz. Aynı e-postayla ikinci bir bekleyen başvuru açılamaz.
- **Hastaneden teyit:** Başvurulan hastanede portalı kullanan birimlerin yöneticilerine bildirim gider. Ana sayfalarında "Bu kişiyi tanıyor musunuz?" kartı çıkar ve **Tanıyorum / Tanımıyorum** derler. Bu kartta başvuranın telefonu ve e-postası gösterilmez. Yanıtı yalnız sistem yöneticisi görür. Ayarlardan kapatılabilir.
- **Kopya birim uyarısı:** Aynı hastanede benzer adlı birim varsa başvurana uyarı çıkar ve sistem yöneticisi bunu kartta görür. Onay sırasında da ayrıca onay istenir.
- **Kötüye kullanım sınırları:**
  - Aynı internet bağlantısından saatte 12 kod ve günde 10 başvuru.
  - Aynı e-postaya saatte 4 kod.
  - Botlara görünmeyen bir tuzak alanı.
  - Geçersiz sayılan başvurunun e-postası istenirse engellenir.
- **Doğrulama düzeyi:** Her başvuru kartında bir özet görünür:
  - **Güçlü:** Doğrulanmış kurumsal e-posta ya da hastaneden "tanıyorum" yanıtı var, olumsuz işaret yok.
  - **Dikkat:** E-posta doğrulanmamış, "tanımıyorum" yanıtı var, kopya birim var ya da aynı bağlantıdan çok başvuru gelmiş.
  - **Olağan:** Diğer durumlar.
  - Zayıf başvurularda onaydan önce başvuranı ya da hastaneyi telefonla arayın.

### Sistem yöneticisi işlemleri (Başvurular sekmesi)
- **Onayla ve birimi aç:**
  - Hastane seçilir; yeni hastane gerekiyorsa açılır. Birim adı düzeltilebilir.
  - Birim açılır ve başvuran o birimin **sorumlusu (yayıncı)** olur; birim yöneticisi kendiliğinden atanmaz, gerekirse Birimler › **Yönetici ekle** ile siz atarsınız. Geçici şifre e-postayla gider (e-posta yoksa size bir kez gösterilir). İlk girişte kendi şifresini belirler. Birimi davet eden çalışanlar varsa onlar da üye olarak eklenir (bkz. §138).
  - Abonelikte "yeni birimlere otomatik deneme" açıksa deneme kendiliğinden başlar.
- **Bilgi iste:** Mesajınız başvurana e-postayla gider. Başvuran takip bağlantısından yanıt ve belge gönderir, başvuru yeniden "incelemede" olur. 60 gün yanıt gelmezse başvuru kapanır.
- **Reddet:** Gerekçe başvurana e-postayla gider ve durum sayfasında görünür.
- **Geçersiz:** Sahte ya da anlamsız başvurular için. E-posta gitmez; istenirse o adres bir daha başvuramaz.
- **Diğer:** Yeniden aç, iç not, kalıcı sil. Her işlem sistem günlüğüne yazılır.

### KVKK
- Belge sunucuda **şifreli** saklanır. Yalnız sistem yöneticisi açabilir. Karar verilince silinir.
- Reddedilen ya da geçersiz sayılan başvurular 90 gün sonra silinir. Onaylanan başvuruların telefon ve not gibi iletişim ayrıntıları 1 yıl sonra temizlenir.
- Başvuran takip bağlantısından başvurusunu istediği an geri çekip silebilir.
- Aydınlatma metni formda gösterilir ve onaylatılır. Kendi aydınlatma metniniz varsa ona da başvuru verilerini (amaç, saklama süresi, aktarım: aynı hastanedeki birim yöneticilerine ad, unvan ve birim adı) ekleyin.

## 31. Tanıtım sayfası, yasal sayfalar, KVKK ve sunucu dışı yedek (4.17)

Hepsi kurulumda kapalıdır. Çok birimli kurulumda **Sistem yönetimi › Site ve yedek** sekmesinden, tek birimli (MySQL) kurulumda **Yönetim › Ayarlar › Tanıtım ve yasal metinler** kartından yönetilir.

### Künye ve yasal metinler
1. **Künye:** Hizmeti sunan kişinin ya da şirketin bilgilerini doldurun: unvan, adres, vergi dairesi ve numarası, e-posta, telefon, barındırma sağlayıcısı (sunucu konumuyla), yetkili mahkeme. MERSİS ve KEP isteğe bağlıdır.
2. **Metinler:** Beş metin hazır taslak olarak gelir: KVKK Aydınlatma Metni, Gizlilik ve Çerez Politikası, Kullanım Koşulları, Mesafeli Hizmet Sözleşmesi, İptal ve İade Koşulları.
   - Yer tutucular (`{UNVAN}`, `{EPOSTA}` …) künyeden doldurulur. Boş kalan zorunlu bilgi metinde sarı `[…]` olarak görünür.
   - **Bu metinler genel taslaktır. Yayımlamadan önce bir avukata ya da KVKK danışmanına kontrol ettirin.** Özellikle iade süresi (taslakta 14 gün) bir işletme kararıdır.
   - Biçim: `## ` başlık, `- ` madde, `**kalın**`. "Taslağa döndür" özel değişikliği siler.
3. **Yayımla:** "Tanıtım ve yasal sayfaları yayımla" açılınca sayfalar herkese açılır:
   - Tanıtım: `https://siteniz/tanitim.php`
   - Yasal: `https://siteniz/yasal.php?s=kvkk`; diğerleri `s=gizlilik`, `s=kosullar`, `s=satis`, `s=iade`
   - Giriş ve kayıt ekranının altında bu sayfaların bağlantıları görünür. Başvuru formunda aydınlatma metni bağlantısı çıkar.
4. **PayTR / iyzico başvurusu:** Mağaza başvurusunda site adresi olarak tanıtım sayfasını, istenen sözleşme ve politika adresleri olarak yukarıdaki yasal sayfaları verin. İletişim bilgileri sayfaların altında künye olarak görünür.

### Tanıtım sayfası
- Sayfa görsellidir: üstte telefon görünümü, ardından sekiz özellik bölümü. Bölümler nöbet listeleri, değişim/devir, eksik personel, çizelge, mesajlaşma, duyuru ve protokoller, yemek ve rehber, bildirimler. Her bölümde uygulamanın arayüzünü gösteren bir çizim vardır.
- Ardından **Neden dupcii?** gelir: “alışılmış yol / dupcii ile” karşılaştırması; nöbet listesi, değişim, eksik personel, iletişim, duyuru, Türkiye’deki nöbet düzeni, hastane ölçeği ve kurulum başlıklarında. Rakip adı geçmez.
- Sonra roller (personel, sorumlu, hastane idaresi), güvenlik ve KVKK, nasıl başlanır, fiyatlar ve sık sorulanlar gelir.
- Görseller ekran görüntüsü değil, kodla çizilmiştir: paket küçük kalır, her ekranda net görünür. İçlerindeki adlar uydurmadır.
- Başlık ve alt metin değiştirilebilir; özellikler hazır gelir.
- "Biriminizi açın" düğmesi ve "Nasıl başlanır" bölümü yalnız birim başvurusu açıkken görünür.
- Fiyatlar yalnız "Abonelik sayfası birimlere görünsün" açıkken görünür.
- Sayfa arama motorlarına kapalıdır; bağlantı paylaşarak kullanılır.

### Aydınlatma metni bildirimi (KVKK)
- "Kullanıcılardan aydınlatma metnini okumalarını iste" açıkken her kullanıcı girişte metni görür ve "Okudum, bilgilendirildim" der. Tarih ve metnin sürümü kaydedilir.
- Metin ya da künye değişince sürüm değişir ve herkese yeniden gösterilir.

### Hesabım › Verilerim (KVKK md. 11)
- **Verilerimi indir:** Kişi kendi verisinin kopyasını tek bir dosya (JSON) olarak indirir. İçinde hesap, oturumlar, bildirimler, nöbet satırları, istekler, değişimler, ilanlar, gönderdiği mesajlar ve okuma kayıtları vardır. Şifre özeti ve güvenlik anahtarları dosyaya girmez.
- **Silme talebi:** Kişi hesabının silinmesini ister. Birim yöneticilerine bildirim gider ve Kullanıcılar listesinde **"Silme talebi"** rozeti çıkar. Yönetici kişiyi silerek talebi sonuçlandırır.
  - 20 gün dolunca yöneticiye hatırlatma gider. Yasal süre 30 gündür.
  - Kişi talebini geri alabilir.
  - Nöbet listelerindeki ad biriminizin resmi kaydı olduğu için listelerden çıkarılmaz.

### Sunucu dışı yedek (yalnız çok birimli kurulum)
Birim içindeki haftalık yedekler aynı sunucuda durur. Hosting hesabına bir şey olursa onlar da gider. Sunucu dışı yedek bu riski kapatır.

**Kurulum (Sistem yönetimi › Site ve yedek › Sunucu dışı yedek):**
1. Yedeklerin gideceği e-postayı yazın. Kurum dışı, sizin her zaman erişeceğiniz bir adres seçin.
2. En az 10 karakterlik bir **yedek şifresi** belirleyin. Şifreyi bir yere not edin: şifre olmadan yedek açılamaz ve e-postayla gönderilmez.
3. Günü seçin, "Haftalık yedek gönder"i açıp kaydedin. "Şimdi gönder" ile hemen deneyin.
4. Yedek e-postası, e-posta ayarı yapılmış bir birimin ayarıyla gider (bkz. 30. bölüm, başvuru e-postaları).

**Yedeğin içeriği:**
- Merkez, tüm birimler ve hastane ortak veritabanları tek bir AES-256 şifreli ZIP dosyasında.
- Yüklenen belge ve fotoğraflar eklenmez; onlar için Hostinger'ın kendi yedeğini kullanın.
- Dosya e-posta ek sınırını (varsayılan 20 MB) aşarsa gönderilmez; panelden **İndir** ile alınır.
- Sunucuda PHP zip eklentisi şifreli ZIP desteklemiyorsa panel uyarır.

**Açma:** Windows'ta 7-Zip ya da WinRAR, Mac'te Keka ya da The Unarchiver ile yedek şifresi girilerek. Windows'un kendi "Tümünü ayıkla"sı bu şifrelemeyi açamaz.

**Geri yükleme:** Her veritabanı dosyası, sunucudaki karşılığının **yerine ve onun adıyla** konur. Böylece sitenin dosya adı kayıtları (`.name.php`, `.dbname.php`) değişmeden kalır.
1. Yeni sunucuysa paketi kurup siteyi bir kez açın.
2. **Merkez:** `data/merkez/m-….sqlite` dosyasının yerine yedekteki `merkez/` dosyasını aynı adla koyun.
3. Merkez yerine konduktan sonra birimler sistem yönetiminde görünür. Her birimin giriş bağlantısını bir kez açın; böylece `data/b/<anahtar>/` klasörü oluşur.
4. **Birimler:** Yedekteki `birimler/<hastane>--<birim>--<anahtar>/` dosyası şu dosyanın yerine, aynı adla konur:
   - ilk kurulum birimi için `data/nm-….sqlite`,
   - diğer birimler için `data/b/<anahtar>/nm-….sqlite`.
5. **Hastaneler:** Yedekteki `hastaneler/<no>/` dosyası `data/h/<no>/h-….sqlite` dosyasının yerine, aynı adla konur.
6. Varsa yanındaki `-wal` ve `-shm` dosyalarını silin.

Emin değilseniz geri yüklemeyi destek alarak yapın.

### Canlıya almadan önce sizin yapmanız gerekenler
- **Cron:** Hostinger › Gelişmiş › Cron İşleri bölümünde 5 dakikada bir `cron.php` çalıştırın (bkz. 13. bölüm). Yoksa haftalık yedek, hatırlatmalar ve başvuru bildirimleri yalnız biri siteye girdiğinde çalışır.
- **E-posta teslimi (SPF / DKIM / DMARC):** Hostinger › E-postalar › alan adınız › DNS kayıtlarında SPF ve DKIM'in "etkin" olduğundan emin olun. DMARC için `v=DMARC1; p=none;` kaydı ekleyin. Bunlar yoksa doğrulama kodları ve giriş bilgileri spam klasörüne düşer.

## 32. Sistem sağlığı (4.18)

Canlıya geçmeden önce ve sorun çıktığında ilk bakılacak yer. Çok birimli kurulumda **Sistem yönetimi › Sistem sağlığı**, tek birimli kurulumda **Yönetim › Ayarlar › Sistem sağlığı › Denetle**.

Her madde **yeşil** (tamam), **sarı** (öneri), **kırmızı** (düzeltilmeli) ya da **gri** (bilgi) görünür; sarı ve kırmızıların altında nasıl düzeltileceği yazar. Panel hiçbir ayarı değiştirmez, yalnız okur.

- **Sunucu:**
  - PHP sürümü ve eklentileri, HTTPS
  - Dosya yükleme ve bellek sınırları, disk kullanımı
  - Klasör yazma izinleri, korumalı klasörler (.htaccess)
  - Veritabanı sürümü, saat dilimi
- **Zamanlanmış görevler:** Cron'un ve arka plan görevlerinin son çalışma zamanı. Cron 20 dakikadır çalışmadıysa kırmızı olur.
- **E-posta:**
  - Ayar var mı, son gönderim ne zaman, son 7 günde gönderilemeyenler.
  - Gönderen alan adının **SPF**, **DKIM** ve **DMARC** kayıtları, sunucunun DNS sorgusuyla.
  - **Deneme e-postası** düğmesi sistem yöneticisinin adresine e-posta gönderir. Gelen kutusuna mı, spam'e mi düştüğüne bakın.
- **Yedek:** Sunucu dışı yedeğin durumu ve son başarılı yedek; haftalık iç yedek.
- **Güvenlik:** config.php'de ilk yönetici bilgileri kalmış mı, hatalar ziyaretçiye gösteriliyor mu, sistem yönetimi hesabında iki adımlı doğrulama.
- **Yayın ve satış:**
  - Yasal sayfalar yayında mı, künye eksik mi.
  - Başvuru formu açıksa e-posta kodu gidebiliyor mu.
  - Ödeme yöntemleri açık mı, test modunda mı, cURL var mı.
- **Birimler:** Yöneticisi olmayan birimler; 30 gündür kimsenin girmediği birimler.
- **Sunucu hataları:** PHP hata günlüğünden (Hostinger'da genelde `public_html/error_log`) son 7 günün satırları. Sunucu yolları gizlenir. Sorun bildirirken bu satırları iletin.

## 33. Duyuru bandı, bağlantı paylaşma ve sohbette paylaşma (4.20)

### Duyuru bandı (Ayarlar › Genel › Duyuru bandı)
- **Metin:** En fazla 600 karakter. **Bağlantı ekle** düğmesi metindeki seçili kelimeye site içi bir sayfa (menüdeki sayfalardan seçilir) ya da bir web adresi verir. Metinde `[yazı](adres)` olarak görünür; okuyana yalnız yazı bağlantı olarak çıkar.
- **Renk:** Kırmızı (acil), turuncu (uyarı), mavi (bilgi), yeşil (olumlu), mor (duyuru).
- **Düğme:** İsteğe bağlı bir yazı ve bağlantı (ör. "Ayrıntılar" → bir gönderi ya da sayfa). Bağlantı listeden seçilebilir ya da yazılabilir; yalnız site içi (`#/…`) ve `https://` adresleri kabul edilir.
- **Başlangıç / bitiş:** Band yalnız bu aralıkta görünür. Boş bırakılırsa hemen başlar, siz kapatana kadar sürer.
- **Kimler görsün:** Herkes ya da yalnız yöneticiler ve yayıncılar.
- **Kapatma:**
  - Kapatılabilir; sayfa yenilenince yine görünür.
  - Kapatılabilir; duyuru değişene kadar görünmez.
  - Kapatılamaz (sabit).
- **Önizleme:** Yazarken bandın nasıl görüneceği hemen altında gösterilir.

### Sayfa bağlantısını paylaşma
- Her sayfanın başlığının yanında **Paylaş** düğmesi vardır. Pencerede sayfanın bağlantısı, **Bağlantıyı kopyala**, telefonun **Paylaş…** menüsü, **WhatsApp** ve **Sohbette paylaş** seçenekleri bulunur.
- Bağlantıyı açan kişi giriş yapmışsa doğrudan o sayfaya gelir; giriş yapmamışsa önce giriş ekranı açılır. Çok birimli kurulumda bağlantı birimin anahtarını taşır.
- Site içi bağlantılar (bant, gönderi, sohbet) uygulamanın içinde, aynı sekmede açılır. Sohbette tam adres yerine sayfanın adıyla (ör. "Takvimim") görünür.
- **Gönderi yazarken** de **Bağlantı ekle** ile seçili kelimeye bağlantı verilebilir.

### Taraf görselini sohbette paylaşma
- Taraf listesinde **Paylaş** penceresinde **Sohbette paylaş** düğmesi vardır. Oluşan görsel, seçilen sohbete (birim grubu, özel grup ya da kişi) resim olarak gider; not eklenebilir.
- WhatsApp'ta paylaşma, indirme ve metin olarak kopyalama aynen duruyor.

## 34. Basamak / liste ayrımı olmadan nöbet istekleri (4.21)

Bazı birimlerde kişiler ay ay farklı listede (ör. bir ay 2. basamak, bir ay 3. basamak) çalışır. İstekler toplanırken o ayın listesi henüz belli değildir; herkes isteğini yalnız aya yazar, sorumlu listeyi hazırlarken istekleri ilgili basamağa yerleştirir.

- **Dönem açarken** (Nöbet › İstekler › Dönem aç) **"Basamak / liste ayrımı yapma"** seçeneğini açın.
  - Üyeye liste sorulmaz; ekranında "İstekler tüm birim için toplanır" yazar.
  - Yönetim panelinde tüm birim tek grup ("Tüm birim") görünür. Kişi sayısı bütün listelerdeki kişilerin birleşimidir; gereken kişi sayıları tarafların toplamından hesaplanır.
  - Panoda ve kişi tablosunda liste adı gösterilmez.
- Seçim hatırlanır: bir kez açınca sonraki dönemlerde açık gelir. Açık bir dönemi **Düzenle** ile sonradan da bu şekle çevirebilirsiniz; girilmiş istekler korunur.
- Kişilerin hep aynı listede çalıştığı birimlerde seçeneği kapalı bırakın; istekler eskisi gibi listeye / tarafa göre ayrılır.

## 35. Bağlantı önizlemesi, sayfa listesi ve rol gözünden görme (4.22)

**WhatsApp / Telegram önizlemesi.** Sitenin bağlantısı paylaşılınca artık düz adres yerine dupcii logolu büyük bir kart çıkar (başlık, kısa açıklama, görsel). Bağlantıda birim belliyse başlıkta birimin adı yazar. Tanıtım ve yasal sayfalar da aynı kartı verir.
- Görsel: `assets/og-image.jpg` (1200 × 630). Kendi görselinizi kullanmak isterseniz aynı ad ve boyutta değiştirebilirsiniz (300 KB'tan küçük olsun).
- `robots.txt` arama motorlarına kapalı kalır; yalnız önizleme botlarına (WhatsApp, Facebook, Telegram, X, LinkedIn, Slack, Discord) izin verir. Giriş gerektiren içerik önizlemede görünmez.
- WhatsApp önizlemeyi bir süre önbellekte tutar: daha önce paylaşılmış bir bağlantı eski (düz) haliyle görünebilir. Denemek için adresin sonuna `?v=2` gibi bir ek koyun.
- Önizleme görselinin görünmesi için sitenin HTTPS ile açılması önerilir (Hostinger › SSL).

**Bağlantı ekle › Site içi sayfa.** Liste artık gruplu: Genel, Nöbet (Takvimim, Kim nöbette, Taraf listesi, İstekler, İlanlar, Ekstra nöbet, Çizelge, Excel liste ve nöbet listeleri), Bölümler, Yönetim ve Hesabım sekmeleri. Duyuru bandındaki düğme bağlantısı da aynı listeyi kullanır.

**Başka rolün gözünden gör (yönetici).** Sol alttaki adınıza tıklayın › **Başka rolün gözünden gör** › Yayıncı (sorumlu), Üye ya da birime özel bir rol seçin.
- Kimsenin hesabına girilmez; kendi hesabınızla, seçtiğiniz rolün menülerini ve sayfalarını görürsünüz.
- Önizleme **salt okunurdur**: gönderi, ilan, istek, ayar gibi değişiklikler bu sırada yapılamaz (yanlışlıkla üye adına işlem yapılmasın).
- Üstteki mor bant hangi rolün gözünden baktığınızı gösterir; **Rolü değiştir** ile başka role geçer, **Çık** ile kendi görünümünüze dönersiniz.
- Önizleme yalnız o tarayıcı oturumunda geçerlidir (telefonunuzdaki oturum etkilenmez); çıkış yapınca biter. İşlem günlüğüne “viewas” olarak yazılır.

## 36. Destek (4.23)

Herkes uygulamanın içinden destek talebi açabilir. Talep, konusuna göre doğru kişiye gider ve kişinin hangi hastane, birim ve rolden yazdığı kendiliğinden eklenir.

**Nereden açılır**
- Sol menüde **Destek** (telefonda menü düğmesiyle açılır). Yanıt gelince yanında sayı çıkar. Üst çubukta ayrıca düğme yoktur (4.27).
- Sol menüde **Destek**, adınıza tıklayınca açılan menüde **Destek**.
- Giriş ekranında **Giriş yapamıyorum**: hesabına giremeyen kişi ad, e-posta ve sorununu yazar. Yanıt e-postasına gelir; e-postadaki bağlantıdan yazışmayı izleyip yanıtlayabilir.

**İki ayrı yol**
- **Sorumlu desteği** (birim yöneticisi ve yayıncılar): kurulum ve ayarlar, Excel / nöbet listesi yükleme, kullanıcılar ve yetkiler, abonelik ve ödeme, hata, öneri. Hepsi doğrudan **sistem yöneticisine (dupcii destek)** gider.
- **Kullanıcı desteği** (üyeler), konuya göre ayrılır:
  - Birim konuları (“Nöbetim görünmüyor”, “İzin, istek, ilan ve değişimler”, “Diğer”) önce **birim sorumlusuna** gider. Sorumlu çözemezse **Destek ekibine ilet** ile tek tuşla sistem yöneticisine geçirir.
  - Teknik konular (giriş ve şifre, bildirim / e-posta, uygulama hatası, öneri) doğrudan **sistem yöneticisine** gider.
- Konu seçilince önce kısa hazır çözümler gösterilir. Çoğu soru form gönderilmeden çözülür; çözülmezse “Yine de yazmak istiyorum”.
- **Sık sorulanlar · Ne nereden yapılır** (Destek sayfasının başında, aranabilir): hesap, uygulama, nöbet, değişim, istek, mesaj, sorumlu işleri, birim yönetimi.
- **Herkes yalnız kendi yetkisiyle (ve altındaki yetkilerle) yapabileceklerini görür (4.25):**
  - Üye kendi hesabını, nöbetini ve değişimlerini görür.
  - Yayıncı ya da birime özel rolü olan kişi, bunlara ek olarak yalnız **yönettiği modüllerin** işlerini görür (ör. yalnız “İstekler: yönetir” ise istek dönemi açma).
  - Birim yöneticisi bunlara ek olarak birim yönetimini görür.
  - Sunucu işleri (cron, güncelleme, sistem sağlığı) çok birimli kurulumda yalnız sistem yöneticisinindir; birimlere gösterilmez. Tek birimli kurulumda birim yöneticisi görür.
  - Kapalı modüllerin maddeleri hiç görünmez.
  - Konular da aynı kurala uyar: “Birim ayarları” ve “Kullanıcılar” yalnız yöneticide, “Excel / nöbet listesi yükleme” yalnız listeyi yönetende, “Abonelik” yalnız abonelik açıksa görünür.
  - “Başka rolün gözünden gör” ile o rolün gördüğü maddeleri görebilirsiniz.

**Talebe kendiliğinden eklenenler** (kişi formda görebilir): hastane › birim, ad ve e-posta, rol (Yönetici / Yayıncı / Üye), birime özel rolün adı ve yönettiği modüller, talebin açıldığı sayfa, uygulama sürümü, cihaz / tarayıcı, varsa son hata.

**Birim sorumlusu** (yönetici ve yayıncılar): Destek › **Birim talepleri** sekmesi. Yanıtla, yanıtla ve kapat, talebi kapat, destek ekibine ilet. Yayıncıların kendi sorumlu talepleri birim yöneticisine düşmez, doğrudan sistem yöneticisine gider.

**Sistem yöneticisi:** Sistem yönetimi › **Destek** sekmesi (bekleyen sayısı sekmede yazar).
- Süzgeçler: yanıt bekleyen / yanıtlanan / birimde / kapanan; hastane, birim, sorumlu / kullanıcı / giriş yapamayan; arama.
- Her talepte kişi ve bağlam kartı; yanıt kişiye **“dupcii destek”** adıyla gider (uygulama içi bildirim ve e-posta).
- **İç not** yalnız sistem yöneticilerine görünür.
- **Hazır yanıtlar** (`{ad}` kişinin adıyla değişir). Birim konusu olan bir üye talebini **Birim sorumlusuna aktar**. Kapat / yeniden aç / sil (spam).
- Yeni talep ve yanıtlar sistem yöneticisinin e-postasına gelir. Bunun için en az bir birimde e-posta ayarlı olmalı (bkz. §4).

**Tek birimli (MySQL) kurulum:** sistem yöneticisi yoktur. Bütün talepler (üyelerinki, yayıncılarınki, giriş yapamayanlarınki) birim yöneticisine gelir; birim yöneticisi kendine talep açmaz.

**KVKK**
- T.C. kimlik numarası içeren mesaj gönderilemez. Formda hasta ve kişisel bilgi uyarısı vardır.
- Ekran görüntüleri şifreli saklanır; yalnız talebin sahibi, ilgili sorumlu ve sistem yöneticisi açabilir.
- Kapanan talepler 1 yıl, giriş yapamayanların talepleri 6 ay sonra kendiliğinden silinir. Talepler **Verilerim › indir** dosyasında da yer alır.
- Aydınlatma metni taslağına destek talepleri eklendi. Metni kendi metninizle değiştirmediyseniz kişilerden yeniden onay istenir.

## 37. Güncelleme sırasında işler yarıda kalmasın (4.24)

**Uygulama içinden güncelleme** (önerilen). Çok birimli kurulumda Sistem yönetimi › Site ve yedek › **Güncelleme**; tek birimli kurulumda Ayarlar › Genel › **Güncelleme**.
1. **Güncelleme paketini seç**: yeni `dupcii-hostinger.zip`. Paket önce denetlenir:
   - dupcii paketi mi, sürümü ne;
   - kaç dosya değişecek, kaç dosya yeni;
   - PHP dosyalarında bozukluk var mı.
   Bozuk ya da eksik paket siteye hiç dokunmaz.
2. **Güncellemeyi uygula**: dosyalar ara klasörden birkaç saniyede yerine konur.
   - Bu kısa sürede gelen istekler işlenmez. Kişinin ekranında “Site güncelleniyor… işleminiz birkaç saniye içinde kendiliğinden tamamlanacak” şeridi çıkar ve aynı istek kendiliğinden yeniden gönderilir.
   - Kayıt kaybolmaz, iki kez de yazılmaz. Dosya yüklemeleri de kaldığı yerden devam eder.
   - `data/`, `uploads/` ve `config.php` hiç değişmez.
3. **Geri al**: sorun çıkarsa son güncellemede değişen dosyalar eski hâline döner. Son iki güncellemenin geri alması saklanır.

**Açık sayfalar ve yarım kalan işler**
- Yeni sürüm kişi bir şey yazarken yüklenmez. Ekranda “Yeni sürüm hazır” notu çıkar.
- Sayfa yeni sürüme, kişi başka sayfaya geçerken ya da uygulama arka plandayken geçer. Bu da yalnız kaydedilmemiş yazı ya da açık pencere yoksa olur.
- Kişi **Şimdi yükle**'ye basarsa açık sayfa, açık pencere (ör. duyuru yazma) ve formlara yazılanlar saklanır; yenilenince geri konur.
- Duyuru taslakları ve sohbet taslakları zaten ayrıca saklanır.

**Dosya yöneticisiyle (elle) güncelleme.** PHP'de “zip” eklentisi yoksa ya da dosyalar PHP tarafından yazılamıyorsa bu yol kullanılır.
1. Önce Güncelleme bölümünden **Bakım modu**nu açın (5–60 dakika).
2. Bakım modunda kişilerin işlemleri bekletilir; ekranlarında “Site kısa bir bakımda… sayfayı kapatmayın” yazar.
3. Zip'i üzerine yazarak çıkartın (bkz. §1).
4. Bitince **Bakım modunu kapat**. Bekleyen işlemler kendiliğinden tamamlanır. Süre dolunca bakım modu kendiliğinden kapanır.
- Bakım modu açıkken yönetim paneli çalışır.
- Bakım modunu açmadan elle güncellerseniz de, dosyalar karışık olduğu için işlem başlamadan oluşan hatalarda istekler kendiliğinden yeniden denenir. Yine de bakım modu daha güvenlidir.
- Zamanlanmış görevler (cron) bakım ve güncelleme sırasında bekler, bir sonraki çalıştırmada yapılır.

## 38. Nöbetler telefon takviminde, liste güncellendikçe kendiliğinden (4.26)

Nöbet › Takvimim › **Telefon takvimine ekle**. Her kişinin kendine özel, gizli bir takvim bağlantısı vardır. Takvim uygulaması bu bağlantıyı düzenli olarak yeniden okur.
- **iPhone / iPad / Mac Takvim’e ekle**: takvim uygulaması “Abone ol” diye sorar, onaylayın.
- **Google Takvim’e ekle (Android)**: Google Takvim açılır, “Ekle” deyin. Telefonda görünmesi için Google Takvim uygulamasında bu takvimin eşitlemesi açık olmalı (Ayarlar › takvimin adı › Eşitle).
- **Outlook’a ekle**, ya da bağlantıyı kopyalayıp başka bir takvim uygulamasına “internetten takvim ekle / abone ol” ile ekleyin.

**Kendiliğinden güncellenir**
- Yeni ayın listesi yüklenince, liste değişince, değişim ve devirler Excel’e işlenince telefondaki nöbetler de değişir; listeden çıkan nöbet takvimden düşer.
- iPhone genellikle 15 dakika–1 saatte, Google Takvim birkaç saatte bir yeniler. Bu sıklığı takvim uygulaması belirler.
- Takvimde geçen ayın başından 4 ay ilerisine kadar nöbetler bulunur (Takvimim ile aynı).

**Gizlilik**
- Bağlantı kişiye özeldir ve giriş istemez; kimseyle paylaşılmamalıdır. Paylaşıldıysa **Bağlantıyı yenile**: eskisi hemen çalışmaz, takvime yeni bağlantı eklenir.
- **Aboneliği kapat** ile bağlantı iptal edilir.
- Hesap devre dışı bırakılırsa ya da nöbet modülü kapatılırsa takvim de güncellenmez.
- Google Takvim ve Outlook yalnız **HTTPS** adresleri ekler; sitenizde SSL açık olmalı (Hostinger › SSL).

Eski yöntem (tek seferlik **Dosya olarak indir**) aynı pencerede durur, ama o dosya sonradan güncellenmez.

## 39. Kullanıcılar: sıralama, süzgeçler, çevrimiçi durum (4.27)

Yönetim › **Kullanıcılar** sayfasında:
- **Sıralama**: ada göre (A–Z / Z–A), çevrimiçi olanlar önce, son görülme (yeniden eskiye / eskiden yeniye), kayıt tarihi, yetkiye göre.
- **Süzgeçler**:
  - etkinlik: şu an çevrimiçi, bugün girenler, son 7 günde girenler, 30 günden uzun girmeyenler, hiç girmeyenler;
  - yetki: yönetici, yayıncı, üye, birime özel roller;
  - durum: onay bekleyen, aktif, pasif.
- Seçimleriniz bu cihazda hatırlanır.

**Şu an çevrimiçi** (sayfanın başında, 10 saniyede bir kendiliğinden yenilenir)
- **Çevrimiçi**: portal son 1,5 dakikada açıktı. **Arka planda**: sekme ya da uygulama arkada. Diğerleri için “son görülme”. Telefon / bilgisayar bilgisi de yazar.
- Kişinin şu an hangi **bölümde** olduğu yazar, ör. “Mesajlar”, “Nöbet › Takvimim”, “Hesabım › Güvenlik”.

**KVKK**
- Açık bölüm yalnız bölüm adıdır: hangi sohbetin, hangi gönderinin açık olduğu ya da içerik gönderilmez.
- Yalnız birim yöneticisi görür, geçmişi tutulmaz (kişi başına yalnız son durum). Çıkış yapınca silinir, 1 günden eskiler kendiliğinden temizlenir.
- Bölüm gösterimini **Ayarlar › Güvenlik › Çevrimiçi durum**dan kapatabilirsiniz; o zaman yalnız çevrimiçi / son görülme görünür.
- Aydınlatma metni taslağına bu bilgi eklendi. Kendi metninizi kullanıyorsanız benzer bir cümle eklemeniz önerilir. Taslağı kullanıyorsanız kişilerden bir kez yeniden onay istenir.

## 40. Mesajlar: her mesajda tik, açılışta son mesaj, yazma kutusu hep ekranda (4.27)

- **Tikler** (kendi mesajlarınızda, hepsinde):
  - tek gri ✓ gönderildi;
  - çift gri ✓✓ karşı tarafın uygulamasına ulaştı (uygulamayı açtığında, sohbete girmese de);
  - mavi ✓✓ okundu.
- **Gruplarda:** çift gri herkese ulaşınca, mavi herkes okuyunca çıkar. Son mesajınızın yanında okuyan sayısı yazar; mesaja dokunup “Okuyanlar”dan kimin okuduğunu görürsünüz.
- **Gizlilik:** okundu bilgisini kapatan kişi başkalarının okuduğunu da göremez. Birebirde karşı taraf kapattıysa mavi çıkmaz, en fazla çift gri görünür.
- **Sohbet açılınca** en yeni mesaj görünür; okunmamış mesaj ayıracı yerinde durur. Fotoğraf ve ekler sonradan yüklense de sohbet en altta kalır; siz yukarı kaydırdıysanız yeriniz korunur.
- **Yazma kutusu her zaman ekranda kalır:** üstte duyuru bandı varken de, duyuru paylaştıktan sonra da, telefonda klavye açıkken de. Bant açılıp kapanınca sohbet ekranı kendiliğinden yeniden sığar.

## 41. Sohbet görünümü, temalar ve iletme (4.28)

**İlet ve sohbette paylaş**
- Açılan pencerede arama kutusu vardır; yalnız var olan sohbetler değil, biriminizdeki ve size izin verilen diğer birimlerdeki **tüm kişiler** adıyla aranır.
- Birden çok sohbet ya da kişi seçilebilir (seçilenler üstte çip olarak görünür).
- Kişiyle henüz sohbetiniz yoksa kendiliğinden açılır.

**Sohbet listesi**
- Aralıklı, renkli kartlar. Okunmamış sohbetler renkli bir çizgi ve sayıyla öne çıkar.
- Üstteki “Birim grubu, gruplar ve birebir sohbetler” yazısı kaldırıldı.
- Arama kutusuna kişi adı yazınca sohbetiniz olmayan kişiler de çıkar; dokununca yeni sohbet açılır.

**Görünüm** (Mesajlar’da 🎨 düğmesi ya da Mesaj ayarları › Tema). Bu cihazda saklanır, başkalarının ekranını değiştirmez:
- **Renk teması**: Deniz, Gece, Gül, Zümrüt, Gün batımı, Lavanta, Sade.
- **Balon biçimi**: Yumuşak (renk geçişli), Balon (yuvarlak), Kart (gölgeli), Çizgi (sade).
- **Duvar kağıdı**: sohbet ve sohbet listesi için ayrı ayrı. Düz, Renk geçişi, Noktalar, Dalgalar, Sağlık, Geometri, Kâğıt, Gece.
- Pencerede canlı önizleme vardır.

**Efektler ve kaydırma**
- Yeni gelen mesaj yumuşakça belirir, liste kartları sırayla gelir, okunmamış sayısı belirirken hafifçe büyür.
- Telefonda “hareketi azalt” açıksa efektler kapanır.
- Mesajı sağa kaydırarak yanıtlarken ekran artık yana kaymaz.

## 42. Geri tuşu, hız ve güvenlik düzeltmeleri (4.29)

**Hız**
- Sohbetteki animasyonlar ve efektler kaldırıldı (kartların sırayla belirmesi, mesaj balonu açılma efekti, rozet büyümesi, gölgeler, geçişler). Liste ve mesajlar beklemeden görünür.
- Üst çubuk, alt menü, pencere arka planı, bildirim kartı ve sohbet kartlarındaki “buzlu cam” bulanıklığı kaldırıldı: telefonda kaydırma akıcı.
- Sunucu: yalnız okuyan isteklerde oturum kilidi hemen bırakılır. Önceden aynı kişinin aynı anda giden istekleri (ana sayfada ~10, sohbet açılışında 3) sunucuda tek tek sırayla bekliyordu; artık paralel işlenir.
- Açılış verisi, uygulama dosyaları yüklenirken paralel istenir (bir gidiş-dönüş kazanılır); Google yazı tipi sayfanın çizilmesini bekletmez.
- Ana sayfada aynı nöbet bilgisi iki kez istenmez.
- Ölçüm (yavaş telefon benzetimi): ana sayfa ~%25, Nöbetim ~%20, Mesajlar ~%20, sohbet açılışı ~%55 daha hızlı; gerçek sunucuda ağ gecikmesi olduğundan kazanç daha büyüktür.


**Telefonun geri tuşu her zaman bir önceki adıma gider, atlamaz**
- Açık bir pencere, açılır menü, yan menü (☰), bildirim kutusu, sohbette emoji paneli ya da mesaj seçimi varsa geri tuşu **yalnız onu kapatır**; sayfa yerinde kalır. İç içe pencerelerde her basış bir pencere kapatır.
- Pencere ✕ ya da “Vazgeç” ile kapatıldıktan sonra geri tuşu doğrudan bir önceki sayfaya gider (boşa basış yok).
- Sekmeler ve adımlar artık geçmişe yazılır; geri tuşu bir önceki sekmeye / adıma döner:
  - Ayarlar bölümleri (Genel, Bildirimler, Nöbet, Güvenlik, Yedek), İstekler sekmeleri (İsteklerim, Pano, Yönetim), İlanlar sekmeleri (Pano, İlanlarım, Başvurularım), nöbet listeleri arasında geçiş, Destek (Taleplerim / Birim talepleri).
  - Çizelgede ay / liste, Taraf'ta gün, yemek listesinde gün.
  - Destek'te yeni talep sihirbazı: konu seçimi → öneriler → yazma (adres: #/destek/yeni/<konu>/yaz).
  - Sistem yönetimi paneli sekmeleri (adres: #/sistem/<sekme>).
- Taraf'ta kaydedilmemiş yerleşim varken geri tuşuyla başka güne dönülürse önce sorulur; çizelgede kaydedilmemiş taslak geri tuşunda kendiliğinden kaydedilir.

**Güvenlik taraması sonucu yapılan düzeltmeler**
- Excel önizlemesi: dosyanın içindeki biçim bilgisiyle sayfaya HTML sokulabiliyordu (tıklamayla başka bir bilgisayarın QR girişini onaylatma riski). Hizalama artık yalnız izinli değerler, tüm biçim değerleri kaçışlı; dosya önizlemesinin içindeki hiçbir düğme uygulama işlemi tetikleyemez.
- Kayıt ve Google ile kayıt: başka bir hesabın adı (ör. “Elif Yılmaz”, “Elif Nur Yılmaz”) alınamaz — nöbetler ada göre eşleştiği için o kişinin nöbetleri yeni hesaba geçebiliyordu. Google'da aynı adlı hesap varsa yeni hesap yönetici onayına düşer.
- Şifre sıfırlama: sitenin adresi henüz bilinmiyorsa bağlantı sahte alan adına gönderilemez; kurulumda adres kaydedilir. Sıfırlama bağlantısı aynı anda iki istekle iki kez kullanılamaz.
- Gönderilen geçici şifre / sıfırlama / davet e-postalarının içeriği gönderildikten sonra veritabanından (ve yedeklerden) silinir.
- Abonelik süresi bittiğinde ya da “rol gözünden görme”de salt okunur kipte sohbet üyeliği, bildirim politikası, güncelleme yükleme ve nöbet tablosu yazma artık engellenir.
- Çok birimli kurulumda e-posta (SMTP) ayarı sunucunun iç ağına bağlanmak için kullanılamaz (yalnız 25 / 465 / 587 / 2525 ve genel adresler; hata metni gizlenir). Site sahibi sunucu içi bir SMTP rölesi (127.0.0.1 vb.) kullanacaksa `data` klasörüne `.smtp-yerel` adlı boş bir dosya koyar.
- Bir kişi bir günde, bir yere eklenmemiş en çok 2 GB dosya yükleyebilir (tek kişi diski dolduramasın).
- Sistem yöneticisi girişi başkası tarafından e-posta yazılarak kilitlenemez (kilit kişi + cihaz bazında).
- İlan / çağrı seçiminde aynı anda iki kişi işlem yapınca “database is locked” yerine anlaşılır uyarı; nöbet değişimi kabul / ret / iptal aynı anda iki kez sonuçlanamaz.
- Sunucu dışı yedeği indirme bağlantısı oturum anahtarı ister; güncelleme paketinde “./config.php” gibi yollar korunan dosyaların üzerine yazamaz; sistem yöneticisi birime girip çıkınca telefondaki ek dosyası önbelleği temizlenir.
- Not: Excel/ODS okumak için kullanılan SheetJS kütüphanesi 0.18.5 sürümündedir (bilinen iki açığı bulunur; dosyalar zaten tarayıcıda ve sanal alanda açılır). Yeni sürüm yalnız cdn.sheetjs.com'dan indirilebiliyor.

## 43. Blok planı kuralları ve basamakları birlikte planlama (4.30)

**Taraflar ve bloklar (Taraf › Taraflar)**
- Birim kendi çalışma yerlerini tanımlar: **tek alan** (tek servis; blok yerleşimi gerekmez, liste yeterli) ya da **birden çok blok/alan**, istediği adlarla (A blok, B blok, Yoğun bakım…). Taraf eklenip kaldırılabilir.
- Blokların **sırası önceliktir**: kişi eksikse önce üstteki blok dolar, fazlada eşitleme alttakine gelir. Örnek 2. basamak (A blok, C blok; A 3 + C 3 gerekli): 5 kişi → A3 C2, 6 kişi → A3 C3, 7 kişi → A4 C3.
- **Karşı taraftan gelen yalnız şu bloklara:** örneğin 2. basamak tarafında yalnız A seçilir → 3. basamaktan karşıya geçen kişi yalnız A bloğa yerleşir.
- **Aynı blokta üst üste en fazla N nöbet:** örneğin 2 → kişi A'da üst üste 2 nöbetten sonra C'ye, C'de 2 nöbetten sonra A'ya geçer. Önceki ayın son nöbetleri de sayılır.
- Kurallar çakışırsa öncelik: blok sayıları → karşıdan gelenin bloğu → üst üste kuralı. Uyulamayan kural yerleşimin açıklamasında yazar.
- **Ekstra kişi (nöbete getirilen):** Taraf'ta her zaman görünen **Ekstra kişi** düğmesiyle eklenir: kişi (listeden, nöbet dışı grubundan ya da adı yazılarak), **ne zaman geldiği** (Gece 16-08, Gündüz 08-16, 24 saat ya da **gündüz ve gece ayrı bloklarda**) ve **blok**. Pencerede her bloğun o anki gündüz / gece doluluğu görünür; eksik olan blok önce önerilir. "Nöbete gelecek kişi" geldiğinde **Geldi** ile aynı pencere açılır.
- **Nöbet dışı kişiler** kuraya, otomatik dağıtıma ve sayımlara hiç girmez; Taraf'ta yalnız elle eklenebilir (Ekstra kişi › Nöbet dışı).
- **Anlık güncelleme:** liste yeni sürüm alınca, değişim / devir olunca, taraflar ya da sayılar değişince, başka bir sorumlu kaydedince ya da oflayınca Taraf sayfası birkaç saniye içinde kendiliğinden yenilenir (adlar, sayılar, geçişler). Kaydedilmemiş düzenleme varsa üzerine yazılmaz; "Yenile" uyarısı çıkar.

**Basamakları birlikte planla (Çizelge › Basamakları birlikte planla)**
- En az iki taraf ve her birine nöbet listesi tanımlıysa görünür. İki basamak **aynı ekranda ama ayrı tablolarda** hazırlanır; birbirine karışmaz, her biri kendi listesinin taslağına kaydedilir ve **ayrı Excel** olarak indirilir / yayınlanır.
- Ay değişince basamak kişileri değişebilir: kişi ekle, çıkar ya da "diğer basamağa taşı". Yeni ayın taslağı önceki ayın kişileriyle başlar.
- **Gereken kişi sayıları blok planından gelir:** "Blok sayıları" (hafta içi / hafta sonu-tatil, gündüz / gece, blok blok) ve gün başlığına dokunarak o güne özel sayı. Taraf sayfasındaki gün gün sayılarla aynıdır. Sorumlular alan sayısına girmez.
- **Otomatik dağıt:**
  1. Onaylı izin / boşluk istekleri ve elle yazılan hücreler korunur; nöbet dışı kişilere yazılmaz.
  2. Sorumlulara (Taraf › Sorumlular ekibi) isteğe bağlı hafta içi gündüz yazılır.
  3. Her gün önce herkes kendi basamağından dolar; adalet sırası: ay içinde az saat → hafta sonu sayısı → son 7 gün → kura.
  4. Bir taraf o gün dolmuyorsa eksik diğer basamağın listesinden tamamlanır: o kişi o gün karşıya geçecek kişidir, bloğu Taraf kurasında belli olur.
  5. **Saatleri eşitle** (varsayılan açık): aynı basamakta saati fazla olan kişinin otomatik yazılmış nöbeti saati az olana geçer; 24 saatlik nöbet gerekirse **8-16 ve 16-8** olarak bölünüp bir parçası verilir. Günün sayıları değişmez, her değişiklik kurallarla denetlenir, elle yazılan hücrelere dokunulmaz; izinli günü çok olanın hedefi orantılı olarak küçülür. Örnek: 8-16 / 16-8 düzeninde kişiler arası fark en fazla 8 saat, 24 saatlik düzende çoğunlukla 0.
  6. Herkes yerleştikten sonra Cuma (seçilen kod, ör. 16-08) ve isteğe bağlı Cumartesi (ör. 24) sorumlular sırayla atanır.
- **Önceki ay hatırlanır:** dinlenme, üst üste çalışma ve 24 saat çıkışı kuralları önceki ayın son günleriyle birlikte denetlenir (ör. 31'inde 24 tutan 1'inde yazılmaz). Tablonun başında önceki ayın son 3 günü soluk görünür. Bu kural tek liste çizelgesinde de geçerlidir.
- **Anlık sayılar:** her hücre değişikliğinde basamağın gece / gündüz alan sayısı (alan / gereken), gün gün toplam ve karşıya geçecek kişi sayısı (↔) hemen yeniden hesaplanır.

**Her türlü vardiya (Ayarlar › Nöbet › Nöbet kodları)**
- Birim kendi vardiyalarını tanımlar: 8-16, 16-8, 8-8 (24 saat), 8-24, 16-24, 24-8, 8-20, 20-8… Saat “8”, “08:30” ya da “24” biçiminde yazılabilir; **24:00** gece yarısıdır (8-24 gece yarısına kadar, 24-8 gece yarısından sabaha). Varsayılan kodlara 8 24, 16 24 ve 24 8 eklendi.
- Saatler, dinlenme / üst üste çalışma kuralları, takvim aboneliği ve “gece içerir” sayımı her vardiyanın gerçek başlangıç ve bitişiyle hesaplanır.
- **Sayımlarda kısmi vardiya kesirli sayılır:** vardiya gündüzün (08-16) ve gecenin (16-08) kapsadığı kadar sayılır. 16-24 ve 24-8 gecenin ½'si, 8-24 gündüzün tamamı + gecenin ½'si, 8-8 ikisinin tamamı. Çizelgede alan / gereken sayıları ½, ¼ ile gösterilir (ör. 2½/3).
- **Vardiya takımı:** Basamakları birlikte planla ekranında gündüz ve gece için birden çok kod seçilebilir; takım bir kişilik yeri doldurur. Ör. gece vardiyası = **16 24 + 24 8** (iki kişi, geceyi birlikte kapatır), gündüz = 8 16; ya da gece = 8 8 (24 saat). Takımın toplam kapsaması 1 değilse ekranda uyarı çıkar.
- Taraf'ta (günlük blok yerleşimi) kişi, vardiyasının en az yarısını kapsadığı dönemde sayılır (16-24 → gece, 8-24 → gündüz + gece).

## 44. Excel görüntüleyici düzeltmeleri (4.30.1)
- **Tam ekranda sabit isim sütunu:** tam ekran artık sayfada açık olan sekmeyle (ay) açılır; isim sütunu ve başlık satırları sayfadaki gibi sabit kalır. Excel'de "bölmeleri dondur" yapılmamış dosyalarda "Ad Soyad" (ya da adların bulunduğu) sütun ve başlık satırı kendiliğinden sabitlenir.
- **Sadece ben:** yalnız hücresi sizin adınız olan satır gösterilir ("Elif Yılmaz", "ELİF NUR YILMAZ", "YILMAZ Elif"). Benzer ad ("Elif Yılmaz Kara") ya da başka birinin satırındaki not ("Elif Yılmaz yerine…") artık eşleşmez. Adınız hiçbir hücrede tek başına yazılı değilse adınızın geçtiği satırlar gösterilir.
- **4.30.2:** Excel'de bölme ilk kişinin satırına kadar dondurulmuşsa o kişi "başlık" sanılıp sizinle birlikte gösteriliyordu. Artık sizin satırınızla aynı yapıdaki satırlar (sıra no sütununda sayı, ünvan sütununda aynı yazı ya da gün sütunlarında nöbet kodu) kişi satırı sayılır ve gizlenir; başlık satırları (Personel listesi, Ünvanı, günler) görünmeye devam eder.
- **4.30.3:** İstekler › Yönetim'de **Kişiler** bölümü (kişi kişi toplu onay / ret) en üste, özet sayıların ve basamak seçiminin hemen altına alındı; takvim ve yığılma onun altında.
- **4.30.3:** Telefon rehberinde dar ekranda iki numarası olan kişinin numaraları alt satıra iner (ad ve ünvan sıkışmaz).

## 45. Taraf: sebepsiz nöbetten çıkarma ve sebepsiz ekstra kişi (4.30.4)
- **Nöbetten çıkar:** Taraf › Elle düzenle'de listede nöbetçi olan kişiye dokunun → **Nöbetten çıkar**. Sebep sorulmaz. Kişi o gün hiçbir blokta, ana sayfa kartında, paylaşım görselinde / metninde ve ay tablosunda görünmez; kapsamaya, karşıya geçişe ve kuraya sayılmaz; otomatik dağıtıma girmez; "yerleştirilmedi" uyarısı çıkmaz. Sorumlular günün altında **Nöbetten çıkarılanlar** kartında görür, **Geri al** ile kişiyi kendi tarafına döndürür. ("Ofl." eve gönderme olarak ayrıca durur.)
- **Sebepsiz ekstra:** **Ekstra kişi** penceresinde **Sebep: Çağrıldı / Sebepsiz ekstra** seçimi var. Sebepsiz eklenen kişi bloğa yazılır ama "Çağrıldı" etiketi hiçbir yerde görünmez; kişiye giden bildirimde "Blok yerleşimi" yazar. Sayım kuralları aynıdır (karşı tarafta gece içeriyorsa geçiş sayılır). Eklenmiş kişide etiket, kişiye dokunup **"Çağrıldı" etiketi** anahtarıyla sonradan da açılıp kapatılır.
- İşlem günlüğünde kayıt satırına "nöbetten çıkarılan: …" ve "(ekstra)" eklenir.

## 46. dupcii logosu (4.31.0)
- Uygulamanın varsayılan logosu "dupcii | by fırtına" oldu: açık temada lacivert-kırmızı, koyu temada beyaz-kırmızı (assets/logo-light.png, logo-dark.png). Menüde, telefonda üst çubukta, giriş ekranında ve uygulama açılırken (yükleme ekranında) görünür.
- Simge: d+ ve nabız çizgisi. Tarayıcı sekmesi (favicon.png), Android ana ekran simgesi (icon-192/512: çerçeveli; icon-maskable-192/512: beyaz zeminli, Android'in yuvarlak/kare kesimine uygun), iPhone ana ekran simgesi (apple-touch-icon.png), bildirim rozeti (badge-96.png) ve bağlantı önizleme görseli (og-image.jpg) yenilendi.
- Yönetici Ayarlar › Genel › "Logo ve simge"den kendi logosunu yüklerse o kullanılır (öncekiyle aynı).
- Telefona daha önce eklenmiş uygulamada simge: Android birkaç gün içinde kendisi yeniler (bazen sorar); iPhone yenilemez, ana ekrandan kaldırıp Safari'den yeniden eklemek gerekir.
- Düzeltme: "Hatırlatma saatim" seçen kişiye, genel "yarın nöbetiniz var" hatırlatması o gün kendisine gitmediyse (ör. liste sonradan yüklendiyse) kişisel hatırlatma artık gönderiliyor; önceden o gün hiç gitmiyordu.
- Bağlantı paylaşınca çıkan önizleme görseli: ortada "dupcii | by fırtına" logosu ve "Nöbet ve ekip portalı" yazısı (WhatsApp'ın kare kırpmasında da tam görünür). WhatsApp daha önce paylaşılmış bir bağlantının önizlemesini bir süre eski hâliyle saklar; yeni paylaşımlarda yenisi çıkar.
- Düzeltme: sistem yönetimine geçerken ana sayfa ipuçları kartı ara sıra hata veriyordu.
- Düzeltme: çizelgede saat eşitleme, fazla saatli kişiden eksik olana doğrudan aktarım kurala takılınca araya üçüncü bir kişi alarak (aynı saatte iki aktarım) eşitliyor; 24 saatlik düzende 16 saate varan farklar kalabiliyordu.
- İstekler: tek havuzlu birimde (liste sorulmayan) "İstekler tüm birim için toplanır…" notu kaldırıldı. Takvimin üstünde açık anlatım: **Boşluk için güne bir kez, Yıllık izin için iki kez dokunun, vazgeçmek için bir kez daha dokunun; bitince Kaydet.**

## 47. Yanlışlıkla silme ve onaya karşı koruma (4.31.1)
- Sitenin her yerinde silen, kaldıran, iptal eden ya da onaylayan her işlem önce sorar: "Mesaj sizden silinsin mi?", "İlan silinsin mi?", "3 istek onaylansın mı?", "Değişimi kabul ediyor musunuz?", "Kişi gruptan çıkarılsın mı?" gibi. **Vazgeç** denince hiçbir şey yapılmaz.
- Kapsam: mesajlar (benden sil, herkesten sil, toplu silme, gruptan çık, kişiyi çıkar / at / kısıtla, engelle), bildirimler, duyuru / içerik (sil, onayla, reddet), istekler (onay, ret, dönem silme), değişim ve devir (kabul, ret, iptal), ilan ve eksik personel çağrısı (seç, iptal, sil), nöbet listeleri (sil, eski sürüme dön), Taraf (günü sil, elle sayı, nöbetten çıkar, kaldır), rehber, belgeler, roller, şablonlar, kullanıcı silme / şifre sıfırlama, oturum kapatma, cihaz ve parmak izi girişi kaldırma, yedek silme, abonelik iptali, başvurular, destek talebi kapatma, güncelleme kurma / geri alma.
- Sayfa aynı işlem için zaten soruyorsa ikinci kez sorulmaz; toplu işlemde tek kez sorulur.

## 48. Herkesin ana sayfası ve "Bildirimleriniz kapalı" uyarısı (4.31.1)
- **Yönetici:** Ayarlar › Genel › **Herkesin ana sayfası (varsayılan düzen)**. Kartları göz simgesiyle gizleyin / gösterin, oklarla sıralayın, "Telefonda kartları duyurulardan önce göster"i seçin, **Kaydet**. Kendi düzenini değiştirmemiş herkes bu düzeni görür. "Kendi düzenini yapmış kişileri de bu düzene döndür" işaretlenirse (onay sorulur) herkesin düzeni bu düzene döner.
- **Kişi:** Hesabım › Görünüm › Ana sayfam'da kendi düzenini yapabilir; **Birimin varsayılan düzenine dön** ile yöneticinin düzenine döner.
- **Bildirimleriniz kapalı:** Bu cihazda telefon bildirimleri kapalı olan kişide ana sayfanın üstünde uyarı çıkar: **Bildirimleri aç** ya da **Daha sonra**. "Daha sonra" denirse ertesi gün yeniden hatırlatılır. İzin tarayıcıda reddedildiyse "Nasıl açılır?" bağlantısı çıkar.
- Günlük hatırlatmayı kişi **Hesabım › Bildirimler › "Bildirimler kapalıyken her gün hatırlat"** anahtarından kapatabilir.
- Düzeltme: Ekstra nöbet listesi, kişi ay içinde birden çok listede (ör. iki basamakta) görünüyorsa öbür listedeki nöbet gününü boş sanıyordu; artık tüm listelerindeki nöbetlerine bakar. Ekstra listesinden açılan eksik çağrısında karşı taraftaki gönüllüler de görünür.

## 49. Sekmeler kimsede gizli kalmasın (4.31.2)
- Telefonda Nöbet sekmeleri (Takvimim, Kim nöbette, Taraf, İstekler, İlanlar, Ekstra nöbet, Çizelge, Excel liste) tek satırda yana kayıyordu; dar telefonda ya da büyük yazı tercihinde bazı sekmeler (ör. İstekler) ekranın dışında kalıyor ve görünmüyordu. Artık sığmayan sekmeler alt satıra geçer; hepsi her zaman görünür. Aynı düzen Hesabım, Ayarlar ve diğer sekme şeritlerinde de geçerli.
- Yan menüde (telefonda ☰) Nöbet bölümüne İstekler, İlanlar, Ekstra nöbet ve (yöneticilerde) Çizelge eklendi.
- Bir sekme yine görünmüyorsa: Ayarlar › Roller'de kişinin rolünde o modül "Göremez" olabilir ya da modül birimde kapatılmış olabilir.
- Düzeltme: "Büyük yazı" seçen kişide ekran yüksekliğine göre boyutlanan alanlar taşıyordu: yan menünün altındaki hesap kartına ulaşılamıyor, sohbette yazma kutusu ekranın altında kalabiliyordu, yan menü uzayınca öğeler üst üste biniyordu. Artık hepsi ekrana sığar.

## 50. "Bu kişi neden görmüyor?" (4.31.3)
- Yönetim › Kullanıcılar'da, birimde açık olduğu hâlde bir bölümü göremeyen kişinin yanında uyarı çıkar: ör. **"Nöbet istekleri görünmüyor"**. Üzerine gelince ya da kişiyi düzenleyince nedeni yazar: ör. "“Destek personeli” rolünde “Göremez”".
- Düzeltmek için kişinin **Birime özel rol**ünü "Yok" yapın ya da Ayarlar › Güvenlik › Roller'de o rolde bölümü **Kullanır** yapın.
- Uyarı yoksa ve kişi yine göremiyorsa: kişi uygulamayı kapatıp yeniden açsın (telefonda eski sürüm açık kalmış olabilir) ya da başka bir birimin hesabıyla giriyor olabilir (o birimde modül kapalı olabilir).
- **4.31.4:** Kişinin kendi ekranında **Hesabım** sayfasındaki **Hesap bilgisi** kartı: hangi birimde olduğu (ve hastanesi), yetkisi, sürüm ve **size görünmeyen bölümler** nedeniyle (ör. "Nöbet istekleri: biriminizde kapalı (sistem yöneticisi ayarı)", "abonelik paketinizde yok", "“X” rolünüzde kapalı"). Görünmeyen bölüm varsa kart en üstte çıkar; kişi ekran görüntüsünü yöneticisine gönderir. Kişi sizin Kullanıcılar listenizde yoksa hesabı başka bir birimdedir.
- **4.31.4 — eski iPhone düzeltmesi:** iOS 16.4'ten eski iPhone'larda **İstekler** sekmesi hiç görünmüyordu. İstekler dosyasındaki bir yazı ayrıştırma ifadesini (geriye bakan düzenli ifade) eski Safari tanımıyor ve dosyanın tamamını çalıştırmıyordu. İfade eski Safari'nin anladığı biçimde yeniden yazıldı; sonuç aynı ("2,3 boşluk; 15-19 yıllık izin" gibi yazımlar). Tüm uygulama dosyaları eski iPhone (iOS 15 – 16.3) uyumu için tarandı; bundan sonra her sürümde otomatik denetleniyor.

## 51. Aydan aya nöbet isteği (4.31.4)
- Bir istek dönemi, ayın **7 gün öncesine ve 7 gün sonrasına** kadar gün alır: ör. Ocak dönemindeyken **28 Aralık – 2 Ocak** yıllık izin tek seferde yazılır.
- **Takvimde:** ayın ilk ve son haftasındaki gri günler önceki / sonraki aya aittir (altında ay adı yazar); dokunarak işaretlenir.
- **Yazarak:** "28 aralık - 2 ocak izin", "28.12-2.1 izin", "30 kasım boş". Ay adı yazılmayan günler eskisi gibi dönemin ayıdır.
- **Her gün kendi ayının dönemine düşer:** komşu ayın dönemi açıksa gün oraya yazılır (o ayın panelinde görünür). O ayın dönemi henüz açılmadıysa gün şimdilik bu dönemde bekler; o ay için dönem açılınca kendiliğinden oraya geçer. Kapanmış bir dönemin günlerini üye ekleyemez / değiştiremez (sorumluya yazar).
- Çizelge hazırlarken onaylı istekler tarihe göre okunur: hangi dönemde yazılmış olursa olsun o ayın çizelgesinde dikkate alınır.
- **4.32.1:** Ay pazartesi başlıyor ya da pazar bitiyorsa da takvimde önceki / sonraki ayın bir haftası gri olarak görünür; böylece her ayda aydan aya istek takvimden işaretlenebilir. “Yazarak ekle” ipucunda örnek: “28 aralık - 2 ocak izin”.
- **Gri günleri göremiyorsanız** sitede eski sürüm çalışıyordur: Hesabım sayfasındaki Hesap bilgisi kartında sürüm 4.31.4 ya da üstü olmalı. Değilse paketi yükleyin; telefonda uygulamayı kapatıp açın.

## 52. Kişi bazlı abonelik (4.32.0)
Abonelik artık **her kişinin kendisine** aittir; birim başına ödeme yoktur. Her kullanıcı kendi paketini ve süresini seçip kendisi öder.

### Kullanıcı (herkes)
- Menüde **Abonelik** (Genel bölümünde) ve Ayarlar › Genel'de kısa bilgi kartı. Abonelik sayfası açıksa üye, sorumlu, yönetici herkes görür.
- Sayfada üstte **süre seçici** (ör. Aylık · 3 aylık · Yıllık): seçilen süreye göre her paketin fiyatı, KDV dahil tutarı, aylık karşılığı ve aylığa göre **tasarruf** gösterilir.
- **Fatura bilgileri:** ad soyad (ya da şirket unvanı), T.C. kimlik no (ya da vergi no), adres, il, telefon, e-posta. Ad ve e-posta hesaptan dolu gelir. Her kişinin fatura bilgisi ve ödemeleri ayrıdır; kimse başkasınınkini görmez.
- Ödeme yöntemleri (PayTR, iyzico, havale) §29'daki gibidir. Süre, kalan deneme / abonelik süresinin üstüne eklenir.
- Süre bitince (ek süreden sonra) kişi **ücretsiz pakete** düşer; ücretsiz paket tanımlı değilse yalnız görüntüler. Aynı birimdeki diğer kişiler etkilenmez.
- Hatırlatmalar (7, 3, 1 gün kala ve bitince) yalnız kişinin kendisine gider.

### Sistem yöneticisi (Sistem paneli › Abonelik ve ödeme)
- **Paketler › Düzenle › Süreler ve fiyatlar:** istediğiniz kadar süre ekleyin (1–36 ay; hızlı düğmeler 1 ay, 3 ay, 6 ay, 1 yıl), her birine kişi başı fiyat yazın (KDV hariç). Kullanıcı yalnız tanımladığınız süreleri görür. Bir süreyi kaldırmak için satırdaki ✕.
- **Yeni kişilere otomatik deneme:** açıksa kaydı olmayan kişi ilk girişinde **Deneme süresi (gün)** kutusundaki gün kadar deneme başlatır. Gün sayısını siz belirlersiniz.
- **Kişilerin abonelikleri:** herkes listelenir (ilk girişte eklenir): ad, e-posta, hastane › birim, paket, süre, bitiş. Ad / e-posta / birim araması ve durum süzgeci (Deneme, Etkin, Ücretsiz, Süresi dolan, Kaydı yok). “İşlemler” ile kişiye özel: Etkinleştir (paket + 1/3/6/12 ay, paketteki diğer süreler ya da belirli tarihe kadar), Deneme, Uzat, Ücretsiz tanımla, Askıya al, Kaydı sıfırla, Geçmiş.
- **Birimler (birimin tamamı):** bir birimi “Ücretsiz tanımla” ya da “Etkinleştir” ile kapsama alırsanız o birimdeki **herkes** ödemesiz kullanır (kurum sözleşmesi, pilot birim). Kişilerin sayfasında “Biriminizin tamamı kapsama alındı” yazar, uyarı şeridi çıkmaz. Tanım bitince ya da “Kaydı sıfırla” ile herkes kendi aboneliğine döner.
- **Zorunluluğu açarken** kaydı olmayan kişiler için yine seçim sorulur (deneme / ücretsiz / dokunma). “Süresi dolan kişilere yeniden deneme” düğmesi toplu deneme verir.
- **Özet:** ücretli etkin kişi, denemede, ücretsiz tanımlı, süresi dolan, kapsama alınan birim, aylığa çevrilmiş tekrarlayan gelir (KDV hariç), bu ay tahsilat, onay bekleyen havale.
- Ödemeler listesinde ödeyen kişi, birim ve süre (ör. “3 aylık”) yazar.

### Notlar
- Kişi sınırı artık yoktur (paketler kişi başı ücretlendirildiği için).
- Eski birim kayıtları silinmez; panelde “Birimler” bölümünde görünür ve birimin tamamı tanımı olarak çalışmaya devam eder (etkin / ücretsiz olduğu sürece).
- Tanıtım sayfasındaki fiyatlar kişi başı ve tanımlı tüm sürelerle gösterilir.

## 53. Abonelikte yönetici, ücretsiz paket ve hesap değişiklikleri (4.33.0)
- **Yönetici ve sorumlular her zaman ücretsiz:** birim yöneticisi, yayıncı ve herhangi bir modülü yöneten (özel rolde "yönetir" yetkisi olan) kişiler ödeme zorunluluğundan etkilenmez; tüm özellikler açık kalır, uyarı şeridi ve hatırlatma gitmez. Abonelik sayfalarında “Yönetici / sorumlu olarak ücretsiz” yazar. Böylece birim (liste yükleme, istek dönemi, onaylar) hiç aksamaz.
- **Temel (ücretsiz) pakette Nöbet istekleri var:** süresi dolan kişi de boşluk / yıllık izin isteği yapabilir. (Değiştirmediğiniz örnek Temel paketine güncellemede kendiliğinden eklenir; kendi düzenlediğiniz pakete siz eklersiniz.)
- **Ücretsiz kişi yanıt verebilir:** paketinde mesajlaşma, nöbet ilanı / değişim ya da eksik personel çağrısı olmasa da bunları görür ve kendisine gelene yanıt verir (mesaja cevap, ilana başvuru, değişim isteğini kabul / ret, çağrıya gönüllü olma). Yeni sohbet ya da grup açmak, ilan vermek, değişim istemek, arama başlatmak ücretli pakettedir; denerse “Bu işlemi başlatmak ücretli pakette…” uyarısı çıkar.
- **Aboneliği taşı (birim değiştiren kişi):** Sistem paneli › Abonelik › Kişiler › İşlemler › Diğer › “Aboneliği başka hesaba taşı”. Kalan süre, ödemeler ve fatura bilgisi yeni hesaba geçer; eski kayıt sıfırlanır; kişiye bildirim gider. Yeni hesap en az bir kez giriş yapmış olmalı; kendi etkin aboneliği olan hesaba taşınmaz.
- **Silinen / devre dışı hesap:** birim yöneticisi bir kişiyi silerse ya da devre dışı bırakırsa abonelik kaydında “hesap silindi” / “devre dışı” rozeti çıkar (süzgeç: Silinmiş / devre dışı). Ödenmiş süresi varsa size bildirim gelir: kişi başka birime geçtiyse taşıyın, değilse iade kararını verin. Silinen hesabın kaydı ayrı tutulur; aynı numarayla açılan yeni bir hesap eskisinin aboneliğini devralmaz.

## 54. Çizelgede resmi liste, saatler ve değişiklik raporu (4.34.0)
Yönetici ve yayıncı (çizelgeyi yönetenler) için **Nöbet › Çizelge** sayfasında üç sekme var: **Çizelge**, **Değişiklikler**, **Resmi liste**. Üyeler yalnız yayınlanan güncel listeyi (ve eklendiyse imzalı belgeyi) görür.

### Çizelge
- **İstekler önce yerleşir:** onaylı boşluk / yıllık izin istekleri hücrelerde B / İ olarak görünür. Otomatik doldurmada yıllık izin isteği olan boş günlere seçtiğiniz **İzin kodu** (ör. Yİ) yazılır, boşluk isteği olan güne nöbet yazılmaz.
- **Elle istek:** bir güne dokunun → pencerenin altında “B · Boşluk isteği” / “İ · Yıllık izin isteği”. İstek sisteminden gelmemiş istekleri de böyle girersiniz; otomatik dağıtım bunlara da uyar.
- **Adil dağıtım:** boş vardiyalar kurallara uyarak, ay içinde az saat çalışan → hafta sonu / tatilde az nöbeti olan → son 7 günde az nöbeti olan → kura sırasıyla doldurulur. Dolu hücrelere dokunulmaz; sonra elle düzenlersiniz.
- **Elle düzenleme:** güne dokununca tüm türler gruplu çıkar: çalışma saatleri (08-16, 16-08, 08-08…), izin ve rapor (yıllık, doğum, mazeret, idari, rapor, refakat…), görev ve diğer. Fırça ile art arda boyama da var. Kod listesi Ayarlar › Nöbet › Nöbet kodları’ndan genişletilir.
- **Kişi menüsü** (ada dokunun): unvan (resmi listede yazar), sırada yukarı / aşağı taşı, çalışılması gereken saati elle düzelt (ör. arife), satırı temizle, çizelgeden çıkar.
- **Saat sütunları:** Ger. (çalışılması gereken), Çal. (çalışılan), Fazla (fazla mesai). Her düzenlemede anında yeniden hesaplanır.

### Saat hesabı
- Çalışılması gereken = ayın iş günleri × günlük saat (varsayılan 8) − hafta içine denk gelen izin / rapor günleri × 8. Resmi tatiller (Ayarlar › Nöbet › Tatiller) düşülür; yarım gün tatilde (arife) şablondaki saat (varsayılan 4) sayılır. Örnek: Kasım 2026 = 21 iş günü × 8 = 168; 5 gün yıllık izinli = 128.
- Çalışılan = vardiya saatlerinin toplamı (08-08 = 24, 08-16 = 8, 16-08 = 16).
- Fazla mesai = çalışılan − gereken (eksik saatte eksi yazılır).
- Her kodun saat etkisi şablonda değiştirilebilir: “gerekenden düşer” (izin, rapor), “çalışılmış sayılır” (ör. eğitim, görevlendirme), “etkisiz”.

### Her zaman güncel
- Liste yayınlandıktan sonra kabul edilen **nöbet değişimi, devir (parçalı dahil) ve eksik personel çağrısı** çizelge açılınca kendiliğinden işlenir (o hücreyi siz değiştirmediyseniz). Saatler ve resmi liste güncel hâlden hesaplanır. Sarı uyarı çıkar: listeye de işlemek için **Yayınla**.
- Yayından sonra yaptığınız düzeltmeler (rapor, izin, silinen / değişen nöbet) yeniden yayınlarken kaydedilir.
- Excel ile yüklenmiş (çizelgede hazırlanmamış) listeler de çizelgede açılır; güncel hâli, saatleri ve resmi çıktısı aynı şekilde alınır.

### Değişiklikler sekmesi
- O ay yayından sonra olan değişim, devir, eksik çağrısı ve düzeltmeler: tarih, kişi(ler), eski → yeni, kim yaptı / onayladı.
- Çizelgede bu hücrelerin köşesinde küçük işaret olur (üstüne gelince ya da dokununca ayrıntı). **Resmi çıktıda iz yoktur.**
- Arama, türe göre süzme, Excel olarak indirme.
- **Silme:** bir ya da birden çok kaydı seçip silin. Yalnız rapordaki kayıt ve hücre işareti kalkar; liste güncel hâliyle kalır, silinen kayıt geri gelmez.

### Resmi liste sekmesi
- Ekranda kâğıdın birebir önizlemesi. **Yazdır / PDF** (A4 yatay, tek sayfaya sığar; 30 kişiye kadar denendi), **Word** (.docx, tam düzenlenebilir), **Excel** (.xlsx).
- **Şablon** (birim başına, bir kez): kurum logosu (PNG / JPG, otomatik küçültülür), başlık satırları ({HASTANE}, {BİRİM}, {LİSTE}, {YIL}, {AY} değişkenleriyle), sağ üst doküman kutusu (Doküman No, Yayın Tarihi, Revizyon No… istediğiniz kadar satır), sütunlar (Sıra, Unvan, 3 saat sütunu), hafta sonu / tatil gölgesi, günlük ve yarım gün saati, kodların çıktıdaki yazımı (08-16, Y.İZİN, D.İZNİ, RAPOR…) ve saat etkisi, imza alanları (Birim Sorumlusu, Sağlık Bakım Hizmetleri Müdürü…).
- Çok birimli kurulumda şablonu hastanedeki diğer birimlerle paylaşabilir, başka birimin şablonunu kopyalayabilirsiniz.
- **Islak imzalı belge:** imzalandıktan sonra taranmış PDF / fotoğrafı ekleyin; ekip Nöbet listesi sayfasında “İmzalı resmi liste” olarak görür. Kaldırılabilir.
- Kısayol: Ayarlar › Nöbet › Resmi liste şablonu.

## 55. Liste türleri, gece / %10 hesapları, telefonda çizelge, birim kuralları (4.35.0)
### Liste türleri (Resmi liste sekmesi)
- Aynı çizelgeden birden çok resmi liste: ör. **Çalışma listesi** ve **Fazla mesai listesi**. Üstteki **Liste türü** seçiminden geçilir; **Yeni liste türü** ile eklenir, gerekirse silinir (en az bir tür kalır).
- Her türün kendi adı, başlık satırları, doküman kutusu (doküman no, yayın / revizyon tarihi), imzaları ve sütunları vardır. Logo, günlük saat, gece aralığı ve kod yazımları tüm türler için ortaktır.
- **Gün sütunları (1–31)** isteğe bağlıdır: kapatılırsa yalnız hesap sütunlu özet liste çıkar.
- **Hesap sütunları** (Şablon › Hesap sütunları; işaretle, sırala, başlığını değiştir, yeşil vurgula):
  - Toplam izin = hafta içine düşen izin / rapor günleri × günlük saat (6 gün → 48)
  - Çalışılması gereken saat = iş günü × günlük saat − toplam izin
  - Çalışılan saat, Nöbet sayısı, Hafta sonu / tatil saati
  - Gündüz çalışma saati / Gece mesaisi saati: vardiyanın gece aralığına (varsayılan **20:00–08:00**, şablondan değişir) düşen saatleri gece sayılır; 08-08 = 12 gündüz + 12 gece, 16-08 = 4 + 12, 08-16 = 8 + 0
  - Fazla mesai = gündüz + gece − gereken
  - **%10 zamlı ödenmesi gereken saat** = fazla mesainin gece saatlerine düşen kısmı = gece saati ile fazla mesaiden küçük olanı (ör. gece 108, fazla 64 → 64; gece 48, fazla 8 → 8)
- PDF (tek sayfa), Word ve Excel her tür için çıkar.

### Telefonda çizelge
- Üst kısım küçüldü: **Kaydet** ve **Yayınla** görünür; Otomatik doldur, Denetle, Yapıştır / CSV ve Kişi ekle **Diğer** menüsünde.
- Gereken kişi sayıları, kodlar ve birim kuralları katlanır **Çizelge ayarları** bölümünde (telefonda kapalı gelir).
- Fırça tek satırda yana kayar; ad sütunu dar.
- Bir hücreyi doldurunca tablo **kaldığınız yerde kalır** (başa dönmez).
- **Kişi ekle** (tablonun altında ve Diğer menüsünde): birimde olup çizelgede olmayan herkes işaretlenebilir listede, aramayla; birden çok kişi tek seferde eklenir. Hesabı olmayan kişi de adıyla eklenir.

### Birim kuralları (Çizelge ayarları içinde; yönetici ve yayıncı)
- İki nöbet arası **en fazla N gün boşluk** (ör. 3), nöbet çıkışı en az dinlenme saati, üst üste en fazla çalışma saati. Her birime özgüdür.
- Çizelge denetimi bu kurallara göre uyarır; otomatik dağıtım, boşluk sınırına gelen kişiye önce nöbet yazar. Nöbet değişimi, ilan ve eksik çağrısı da aynı kurallara uyar (Ayarlar › Nöbet › Nöbet kuralları ile aynı ayar).

## 56. Otomatik dağıtımda “Önce 24 saat” (4.36.0)
Çizelge › Çizelge ayarları › **Dağıtım**:
- **Gündüz / gece ayrı** (varsayılan, eskisi gibi): gündüz ihtiyacı gündüz koduyla (08-16), gece ihtiyacı gece koduyla (16-08) doldurulur.
- **Önce 24 saat, kalan gündüz / gece**: her gün önce **24 saat kodu** (ör. 08-08) yazılır; bir 24 saatlik nöbet hem gündüzden hem geceden birer kişilik ihtiyacı karşılar. 24’lerle kapanmayan kısım gündüz / gece koduyla tamamlanır.
  - Örnek: hafta içi gündüz 2, gece 1 → 1 kişiye 08-08 + 1 kişiye 08-16; hafta sonu gündüz 1, gece 1 → yalnız 1 kişiye 08-08; gündüz 1, gece 2 → 1 kişiye 08-08 + 1 kişiye 16-08.
  - Adalet sırası, istekler, birim kuralları (24 saatten sonra dinlenme, boşluk sınırı) ve elle yazılan hücreler aynen geçerli; 24 saat için kurala uyan kimse yoksa ihtiyaç gündüz / gece koduyla denenir.
- 24 saat kodu, gündüzü ve geceyi tam kapsayan bir vardiya olmalı (08-08 gibi); seçilmezse otomatik doldurma uyarır.
- **Resmi liste çıktıları (4.36.0):** logo, logo hücresinin tam ortasında (önizleme / PDF, Word, Excel). Word belgesine Türkçe dil (tr-TR) ve varsayılan yazı tipi (Arial) tanımı eklendi; Türkçe harfler (Ç, Ğ, İ, Ö, Ş, Ü, ı) her görüntüleyicide doğru çıkar. Excel’de uzun unvanlar hücrede alt satıra geçer.
- **A4’e uygunluk (4.36.0):** indirilen her çıktı A4 yatay tek sayfadır ve hiçbir yazı hücreden taşmaz:
  - PDF / yazdır: satır yüksekliği kişi sayısına göre ayarlanır; her hücrenin yazısı (ad, unvan, kod) kendi sütun genişliğine göre küçültülür, kesilmez.
  - Word: hücrelerde “yazıyı sığdır” (Word’ün kendi özelliği) ve hesaplanmış punto; sayfa A4 yatay, kenar boşluğu 7 mm.
  - Excel: “sayfaya sığdır” (1 × 1 sayfa), yazdırma alanı başlık + tablo + imzalar, hücrelerde “sığdırmak için küçült”, unvan alt satıra geçer, doküman kutusu etiketleri sığar.
  - 20 ve 30 kişilik, uzun ad ve unvanlı çizelgeyle denendi (PDF, Word ve Excel tek sayfa).

## 57. Kura (4.37.0)
Menüde **Kura** (herkes görür). İsim ya da sayılardan adil kura; kartlar üstü kapalı, tek ekranda.

### Kura yapmak
1. İsimleri ya da sayıları yazın (her satıra bir tane; en çok 200). Kısayollar: **Sayılar 1–N**, **Birimdeki kişiler**, **Hazır şablondan…**
2. İsterseniz kuraya ad verin (ör. “Bayram nöbeti kurası”).
3. **Kurayı başlat**: ekran tam ekrana geçer, kartlar karışır ve üstü kapalı olarak ekrana **olabildiğince birbirinden uzak** dağılır (kart sayısına ve ekran boyutuna göre en büyük kart, en geniş aralık).
4. Herkes sırayla bir karta dokunur; kart döner ve altındaki isim / sayı görünür.
5. **Sonuçlar**: açılış sırası, kim açtı, saati; **Kopyala** ya da **Sohbette paylaş**. **Hepsini aç** kalan kartları açar ve kurayı bitirir.

### Ayarlar (Kura ayarları)
- **Nasıl çekilsin?** Kartla tek tek (dokunarak) ya da hepsini birden karıştır (sıralı liste hemen çıkar).
- **Kart arkası:** numara, harf ya da düz. **Renk:** mor, yeşil, turuncu, pembe, gri.
- **Sırayla çekenler:** ad listesi yazılırsa ekranda “Sıradaki: …” görünür ve açılan karta kendiliğinden yazılır.
- **En çok N kart açılsın:** ör. 20 kişiden 3 kazanan; N kart açılınca kura biter, kalan kartlar kapalı kalır.
- **Açan kişinin adını sor**, **açılan kart birkaç saniye sonra kapansın** (sıradaki kişi öncekileri görmesin), karıştırma gösterisi, ses, titreşim.

### Hazır şablonlar ve geçmiş
- Yönetici ve yayıncı yazdıkları listeyi **Şablon olarak kaydet** ile saklar; birimdeki **herkes** görür ve “Kullan” ile kura yapar. Yönetici / yayıncı şablonu siler.
- **Geçmiş kuralar** birimde herkese görünür: kim başlattı, ne zaman, açılan kartlar ve kimin açtığı. Yarım kalan kendi kuranıza **Devam et** ile dönersiniz. Kaydı başlatan kişi, yönetici ya da yayıncı silebilir (onay sorulur).

### Güvenilirlik
- Karıştırma **sunucuda** yapılır (kriptografik rastgele sayı, Fisher–Yates). Kartların içeriği açılana kadar telefona / bilgisayara hiç gelmez; kimse önceden göremez.
- Her açılış kim / ne zaman olarak kaydedilir; aynı kart iki kez açılamaz. Kartları yalnız kurayı başlatan kişinin ekranından açılabilir.


## 58. Çizelgeyi kolay düzenleme ve saat eşitleme (4.38.0)
### Temizle ve Geri al
- Çizelgenin üstünde **Temizle** (telefonda **⋯ › Temizle**):
  - **Yalnız nöbetleri temizle**: izin, rapor ve diğer günler kalır; otomatik doldurmayı baştan yapmak için.
  - **Tüm çizelgeyi temizle**: bütün hücreler boşalır; kişiler ve istekler kalır.
- **Kişinin adına dokunun** › **Bu kişinin nöbetlerini temizle** (izin / rapor kalır) ya da **Satırı tamamen temizle**.
- **Gün başlığına (gün numarasına) dokunun** › o günün nöbetlerini ya da günü tamamen temizleyin.
- Toplu işlemlerden (otomatik doldur, temizle, yapıştır, kişi çıkar) sonra **Geri al** düğmesi çıkar; son 20 işlem sırayla geri alınır.

### Saatleri eşitle (24’ü 08-16 / 16-08 bölerek)
Çizelge ayarlarında **Saatleri eşitle** (varsayılan açık). Otomatik doldurmadan sonra:
- Her kişinin saati, ay içinde çalışabileceği gün sayısına göre (izin / rapor / istek günleri düşülür) olması gereken paya göre karşılaştırılır.
- Fazla çalışanın **otomatik yazılan** nöbeti az çalışana geçer. 24 saatlik nöbet bütün olarak ya da **08-16 / 16-08 parçalarına bölünerek** paylaştırılır (ör. 08-16 bir kişide kalır, 16-08 diğerine geçer); hangisi farkı daha çok kapatıyorsa o seçilir.
- Gün gün gündüz / gece ihtiyacı hiç azalmaz; birim kuralları (24 saatten sonra dinlenme, iki nöbet arası en çok boşluk, art arda gün) her iki kişi için de denetlenir.
- Elle yazılan hücrelere, isteklere ve izinlere dokunulmaz. Sonuç mesajında kaç değişiklik yapıldığı yazar; beğenmezseniz **Geri al**.

## 59. Resmi liste: göründüğü gibi Word / Excel, sütun genişlikleri, unvan seçimi (4.39.0)
### Word ve Excel, ekranda ve PDF’te göründüğü gibi
- Önizleme, Yazdır / PDF, Word ve Excel artık **aynı ölçülerden** üretilir: her sütun genişliği (mm), satır yüksekliği, yazı boyutu (0,5 punto adımlı) ve satır kırılımı bir kez hesaplanır, üç çıktı da birebir kullanır.
- Yazılar kendiliğinden kaydırılmaz; iki satıra inen unvan ve sütun başlıkları her çıktıda aynı yerden bölünür. Gün adları her çıktıda harf harf alt alta, hesap sütunu başlıkları aşağıdan yukarı yazılır.
- Word’de “yazıyı sığdır” (harfleri esneten) özelliği kaldırıldı; hücre ölçüleri PDF ile aynıdır (20 ve 30 kişilik listede tablo PDF ile ±0,2 mm aynı çıktı).
- Excel’de sütun genişlikleri ve satır yükseklikleri milimetreden hesaplanır; başlık kutusu (logo / başlık / doküman kutusu) ve imzalar tablo sütunlarına oturur. Not: LibreOffice Excel sütun birimini biraz geniş yorumlar; orada sayfa yine tek parça ama yaklaşık %5 küçük basılır. Microsoft Excel’de ölçüler aynıdır.

### Sütun genişlikleri
- Resmi liste sekmesinde **Sütun genişlikleri**: Sıra No, Adı soyadı, Unvan ve hesap sütunları için − / + ya da milimetre yazarak. Daraltılan sütunun yeri gün sütunlarına kalır; önizleme hemen değişir, liste türüne kaydedilir (her liste türünün kendi genişlikleri olur).
- **Yazıya göre sığdır**: en uzun ad ve unvana göre genişlik. **Varsayılan**: otomatik genişliğe döner.

### Unvanlar
- Çizelgede kişinin adına dokunun › **Unvan**: daha önce eklenen unvanlar (Yönetim › Ünvanlar’daki tanımlar ve daha önce yazılanlar) dokunarak seçilir; yeni unvan da yazılabilir.
  - “Unvanı boş olan N kişiye de ver” ve “Yeni eklenen kişilere bu unvan kendiliğinden verilsin” seçenekleri.
- **⋯ › Unvanlar (toplu seç)**: herkes tek ekranda; seçilen unvanı “boş olanlara” ya da “hepsine” verin; yeni eklenenler için varsayılan unvan.
- Kişiye verilen unvan **hatırlanır**: sonraki aylarda, başka listede ya da kişi yeniden eklendiğinde kendiliğinden gelir. Unvanı olmayan yeni kişiye (Kişi ekle, yapıştır, yeni ay çizelgesi) varsayılan unvan yazılır.

### Kişi adını düzenleme (4.39.1)
- Çizelgede kişinin adına dokunun › **Adını düzenle**. Nöbetleri, istekleri, saat düzeltmesi ve unvanı yeni ada taşınır; aynı adla ikinci kişi olamaz; **Geri al** ile dönülür.
- Kişinin portaldaki hesabıyla eşleşme ada göre yapılır: yazım hatasını düzeltirken hesaptaki adla aynı yazın.

## 60. Nöbet dışı kişiler (sorumlu) ve profil fotoğrafını büyütme (4.40.0)
### Çizelgede nöbet dışı (sorumlu) kişiler
- **Varsayılan olarak nöbet dışı**: Blok yerleşimindeki **Sorumlular** listesindekiler ve Kurallar’daki **hesaplara dahil edilmeyenler**. Çizelgede kişinin adına dokunup **Nöbet dışı (sorumlu): evet / hayır** ile kişi kişi değiştirilir (o ayın çizelgesine kaydedilir).
- Nöbet dışı kişi:
  - **Otomatik doldurmaya girmez** (saat eşitlemeye de girmez).
  - Kendi mesaisi (ör. hafta içi 08-16) **günün gereken kişi sayısına sayılmaz**; hasta bakan kişi sayısı yalnız diğerlerinden hesaplanır. Otomatik doldurma ve Denetle buna göre eksik günü bulur.
  - Kendi saatleri (gereken / çalışılan / fazla mesai, resmi liste) ayrı hesaplanır; “iki nöbet arası en çok boşluk” uyarısı aranmaz.
  - Satırı mor işaretli, adının altında “nöbet dışı” yazar.
- **Ek nöbet**: nöbet dışı kişiye elle yazılan **gece kapsayan** (16-08, 08-08) ya da **hafta sonu / tatil** nöbeti kendiliğinden ek nöbet sayılır ve gereken kişi sayısına eklenir (hücrede mor çerçeve). Hücreye dokununca çıkan **Ek nöbet — gereken kişi sayısına say** kutusuyla her hücre ayrıca açılıp kapatılabilir (ör. hafta içi gündüz ek nöbeti saymak için işaretleyin).

### Profil fotoğrafına uzun basınca büyütme
- Uygulamanın her yerinde (üst çubuk, rehber, sohbet, kişi listeleri) profil fotoğrafına **basılı tutunca** fotoğraf tam ekran açılır; dokununca ya da geri tuşuyla kapanır.
- Fotoğrafın **kırpılmamış hâli** gösterilir: 4.40.0’dan sonra yüklenen fotoğrafların orijinal oranlı hâli (en çok 1600 px) ayrıca saklanır. Daha önce yüklenen fotoğraflarda kare hâli büyütülür; kişi fotoğrafını yeniden yüklerse orijinali de görünür.
- Fotoğraflar yalnız giriş yapmış kişilere açıktır (orijinal hâl dahil).

## 61. Onaylı istekleri çizelgeye ekleme (4.41.0)
Çizelgenin üstünde **İstekler (N)** düğmesi (telefonda **⋯ › Onaylı istekleri ekle**); N, henüz çizelgeye işlenmemiş istek sayısıdır. Pencerede ayarlar ve önizleme bulunur:
- **Kendiliğinden ekle** (varsayılan açık): çizelge her açıldığında yeni onaylanan istekler yazılır, geri çekilen / reddedilenlerin yazdığı hücreler silinir; ekranda kaç değişiklik yapıldığı yazar ve **Geri al** ile dönülebilir.
- **Yıllık izin isteği için kod**: izin / rapor kodlarından biri ya da “Yazma”. (Çizelge ayarlarındaki “İzin kodu” ile aynıdır.)
- **Boşluk isteği için kod**: bir kodla işaretleyin ya da “Boş bırak” (o güne yalnız nöbet yazılmaz).
- **Yıllık izni hafta sonu ve tatile de yaz**: kapalıysa yalnız iş günlerine yazılır.
- **Geri çekilen / reddedilen isteği çizelgeden de sil**: yalnız isteğin yazdığı hücre silinir; elle değiştirdiğiniz hücreye dokunulmaz.
- **İstek dolu bir güne denk gelirse**: “Dokunma, listede göster” ya da “İsteği yaz (nöbet silinir)”.
- **Önizleme**: bu aydaki istek günü sayısı, yazılacak / silinecek hücreler ve dolu güne denk gelenlerin listesi (kişi · gün · mevcut → yeni kod).
- **Yalnız ayarları kaydet** ya da **Kaydet ve uygula**. Ayarlar birim geneldir; otomatik doldurma da aynı ayarlara uyar (hafta sonu izni, boşluk kodu).
- Çizelgede elle girilen istekler (hücreye dokun › istek) de aynı şekilde işlenir.
- Not: onaylanan istek çizelge açıldığında işlenir; liste daha önce yayınlandıysa değişikliğin ekibe gitmesi için yeniden **Yayınla**.

## 62. Bildirim durumu listesi (4.42.0)
Ayarlar › Bildirimler › **Bildirim durumu** (yönetici; uç yayıncıya da açık):
- Uygulamayı açan her cihaz kendi durumunu bildirir (uygulama açılınca, öne gelince ve bildirim açılıp kapatılınca).
- Kişi kişi durum: **Açık** (kaç cihaz), **Açmamış**, **İzni reddetmiş**, **iPhone: ana ekrana eklememiş**, **iPhone: iOS güncel değil**, **Tarayıcı desteklemiyor**, **Bilinmiyor** (bu sürümden beri uygulamayı açmadı), **Hiç giriş yapmamış**; cihaz türü (Android / iPhone / Bilgisayar), son giriş, son hatırlatma.
- Filtreler (Açık değil, Herkes, duruma göre), kişi arama.
- **Hatırlat** (tek kişi), **Seçilenlere hatırlat**, **Açmayan herkese hatırlat**: kişiye uygulama içi bildirim ve e-posta (e-posta ayarlıysa) gider; metin kişinin durumuna göre adım adım ne yapacağını yazar (iPhone’da ana ekrana ekleme, reddedilmiş izni yeniden açma, Android pil tasarrufu). Aynı kişiye 12 saatte bir gönderilir; işlem günlüğüne yazılır.

## 63. Menü sekmesi ve yeni Hesabım (4.43.0)
### Alt çubukta “Menü”
- Telefonda alt çubuğun son sekmesi herkes için **Menü** (önceden üyede “Hesabım”, yayıncıda “Yönetim”). Yönetimde onay bekleyen varsa Menü’de sayı görünür.
- Menü ekranı: en üstte kişinin kartı (Hesabım; telefon bildirimi kapalıysa “Bildirim kapalı” uyarısı), altında uygulamanın **tüm bölümleri renkli kutucuklarla** gruplar hâlinde (Genel, Nöbet, Tablolar, Bölümler, Yönetim). İçerik yan menüyle aynıdır; kişinin yetkisi olmayan bölüm görünmez, okunmamış sayıları kutucukta yazar.
- Ana sayfa, üst çubuk ve yan menü (☰) değişmedi.

### Hesabım
- **Özet ekranı** (`#/profil`): büyük fotoğraf (dokununca değiştirilir), ad, unvan · birim, yetki.
- **Yapılacaklar** kartları: bildirimler kapalı (Şimdi aç / Nasıl açılır?), fotoğraf yok, şifre yok, telefon yok. Yapılacak yoksa görünmez.
- **Kısa liste**: Kişisel bilgiler, E-posta adresi, Bildirimler (Açık / Kapalı), Görünüm, Güvenlik ve şifre, (açıksa) Ücretim, Verilerim, Gönderilerim; altta Hesap bilgisi kartı ve **Çıkış yap**.
- Her satır **tek işi olan sade bir sayfa** açar; üstte “‹ Hesabım” geri düğmesi. Eski sekme bağlantıları (`#/profil/bildirim`, `#/profil/guvenlik`…) aynen çalışır.

## 64. Liste adı ↔ hesap kalıcı bağı, kısayollar, güvenlik (4.44.0)
### Ad bağı
- Nöbet listesindeki ad bir hesapla **bir kez eşleşince kalıcı olarak bağlanır** (hesap kimliğiyle saklanır). Listedeki ad (Excel) ya da hesaptaki ad sonradan değişse de kişinin nöbetleri, istekleri, değişimleri hesabında kalır.
- Bağ kendiliğinden kurulur: liste yüklenince / Google E-Tablolar eşitlenince ve kişi uygulamayı açınca, bağsız liste adı **tek bir** hesapla eşleşiyorsa. (Kendiliğinden bağda hesap adına dokunulmaz.)
- **Bağlı ad başkasına verilemez**: başka biri kayıt olurken, profilinden ya da yönetici kullanıcı düzenlerken o adı alamaz. Benzer adlı iki bağlı kişi de artık birbirine karışmaz.
- **Bağlı kişi adını kendisi değiştiremez** (Hesabım › Kişisel bilgiler’de ad kilitli, yanında hangi liste adına bağlı olduğu yazar).
- **Ayarlar › Nöbet › Liste adları ve hesaplar** (yönetici): bağsız / bağlı liste adları; bağsız ada hesap seçip **Bağla** (hesap adı liste adına güncellenir; Excel’de ad değiştiyse yeni adı böyle bağlayın), **Bağı kaldır**, **Otomatik eşleştir**.
- Çizelgede kişinin adı düzeltilirse (**Adını düzenle**) bağlı hesap yeni ada geçer, hesap adı da güncellenir; başka hesaba bağlı ad verilemez.

### Ana sayfa kısayolları
- Selam kartındaki kısayolların sonunda **kalem** düğmesi: kısayolları sıralayın, çıkarın, menüdeki herhangi bir sayfayı ekleyin (en çok 12). Hesaba kaydedilir; **Varsayılan** ile eski beşliye dönülür.

### Diğer
- Koyu temada Menü kutucukları ve Hesabım listesi düzeltildi.
- Fotoğrafı kırpılmamış hâli olmayan kişiye Hesabım’da “Fotoğrafınızı yeniden yükleyin” kartı.
- Güvenlik: fotoğraf yüklerken kırpılmamış hâl önizlemede gösterilir ve kişi isterse kaydedilmez; kartı açılmış kurayı başlatan üye silemez (yalnız yönetici / yayıncı), saatte en çok 30 kura; otomatik doldurmada süre sınırı her adımda denetlenir.

## 65. E-posta tasarımı (4.45.0)
Ayarlar › Bildirimler › **E-posta tasarımı** (yönetici). Bildirim, hatırlatma, davet ve diğer bütün e-postalar bu tasarımla gider.
- **Stil**: Kurumsal (üstte renkli çizgi), Sade (kartsız), Modern (ortalanmış logo, geniş düğme), Resmi yazı (tırnaklı yazı, çift çizgi), Renkli başlık (başlık bandı kurum renginde).
- **Kurum rengi**: hazır renkler ya da istediğiniz renk (düğme ve vurgular; açık renkte yazı kendiliğinden koyu olur).
- **Logo**: PNG, JPG ya da SVG yükleyin; e-posta programları SVG göstermediği için PNG’ye çevrilir. **Genişlik** 24–240 px, **hizası** sola / ortaya, isteğe bağlı logonun altında kurum adı. Ayrı e-posta logosu yoksa site logosu (SVG değilse) kullanılır.
- **Alt bilgi**: adres, birim, dahili gibi bir satır.
- **Önizleme** (telefon / bilgisayar genişliği) seçerken anında değişir; **Deneme e-postası** kayıtlı tasarımla gönderir.
- Logo e-postada sitenin herkese açık adresinden yüklenir (giriş gerekmez); bazı e-posta programları ilk açılışta “resimleri göster” diye sorabilir.

### Gmail’de gönderen resmi
Gelen kutusundaki yuvarlak resmi e-postanın içi değil gönderen adres belirler:
1. **Gmail / Google Workspace adresiyle** gönderiliyorsa o Google hesabına profil fotoğrafı koyun.
2. **Kendi alan adınızla** (ör. Hostinger e-postası) gönderiliyorsa **BIMI** gerekir: SPF + DKIM + DMARC (`p=quarantine` ya da `reject`), kare **SVG Tiny P/S** logo ve `default._bimi` DNS kaydı. **Gmail ayrıca ücretli marka sertifikası (VMC ya da CMC) ister**; Yahoo / AOL sertifikasız gösterir. Kart içindeki “Gmail’de gönderen resmi neden yok?” bölümü alan adınıza göre kayıtları yazar.

## 66. Güncellemeden sonra telefon bildirimlerinin kendiliğinden geri gelmesi (4.46.0 / 4.47.0)
Uygulama güncellenince arka plandaki bildirim servisi (service worker) yenilenir. Bazı telefonlarda (özellikle iPhone'da) bu sırada tarayıcı bildirim aboneliğini düşürür; izin verili kaldığı hâlde kişiye “Bildirimleriniz kapalı · Bildirimleri aç” uyarısı çıkardı.
- Artık uygulama açılınca **izin verili + bu cihazda daha önce açıktı + abonelik yok** durumunu görür ve izin penceresi açmadan **sessizce yeniden abone olur** (pwa.js `pushHeal`); uyarı çıkmaz, sunucudaki cihaz kaydı yenilenir.
- Kişi bildirimi o cihazda **kendisi kapattıysa** ya da **çıkış yaptıysa** onarılmaz (cihazda `nm-push-off` işareti).
- Bu sürüme geçişte cihazda henüz iz yoksa sunucuya en son aynı tür cihazdan “açık” bildirilmişse (push_state) yine onarılır.
- Onarım olmazsa (tarayıcı izin vermezse) uyarı “bağlantı kopmuş, tek dokunuşla yeniden bağlayın; izin sorulmaz” der.

## 67. Ay bitmeden gelecek ayın listesini yüklemek (4.47.0)
Gelecek ayın Excel listesini (ya da çizelgede yayınladığınız ayı) **aynı listeye** yükleyebilirsiniz; bu ayın kalan nöbetleri silinmez.
- Yalnızca yüklenen listenin kapsadığı günler değişir. Bu ayın nöbetleri **Takvimim**, **Kim nöbette**, hatırlatmalar ve nöbet değişimlerinde ay sonuna kadar görünür; gelecek ay da hemen görünür.
- Aylar birbirine karışmaz, ad çiftlenmez: bir günün nöbetleri tek ayın listesinden gelir. Bu ayın düzeltilmiş listesini yeniden yüklerseniz yalnızca bu ay değişir, gelecek ay korunur.
- Liste sayfası en son yüklenen ayı (Excel’i) gösterir; önceki ayın dosyası **Sürümler**’dedir.
- “Listenin ayı” düzeltmesi yalnızca listenin gösterdiği ayın kayıtlarını taşır.
- Bir yıldan eski aylar kendiliğinden temizlenir.
- Önceki sürümlerde aynı listeye yeni ay yüklenince bu ayın kalan nöbetleri siliniyordu; o listeyi bu sürümde bu ay için yeniden yüklerseniz geri gelir (önce bu ayın dosyasını Sürümler’den geri yükleyin, sonra gelecek ayınkini).
- Ayrı ayrı listeler (ör. “Kasım”, “Aralık”) açmaya gerek yok; açarsanız da çalışır ama İstekler ve ilanlar kişiyi iki listede görür.

## 68. Listede aylar: güncel ay, sıradaki ay, geçmiş aylar (4.48.0)
Bir nöbet listesi (ör. “Hemşire Nöbet Listesi”) artık birden çok ayı tutar; her ayın kendi Excel dosyası (son 5 sürümü) ve kendi nöbet kayıtları vardır. Ayrı ayrı liste açmanıza gerek yok.
- Liste sayfasında başlığın altında **ay çubuğu**: ★ **güncel ay** önde, yanında **sıradaki** aylar, eskiler **Geçmiş aylar** menüsünde. Herkes geçmiş aylara bakabilir.
- **Ay ekle** (yönetici / sorumlu): hangi ayın listesi olduğunu seçip Excel’i yükleyin. **Güncel ay yap** işaretliyse liste açılınca bu ay görünür; işaretsizse sıradaki / geçmiş ay olarak eklenir.
- **Güncel ay yap**: sıradaki ayı açıp düğmeye basın; önceki güncel ay geçmiş aylara geçer. Yeni ay başlayıp liste hâlâ eski ayı güncel gösteriyorsa yöneticiye “Aralık başladı, Aralık’ı güncel yap” önerisi çıkar.
- **Hesaplar**: her ayın nöbetleri kendi günlerinde geçerlidir; Takvimim, Kim nöbette, hatırlatmalar, kurallar, ilanlar ve değişimler hangi ayın güncel olduğundan bağımsız olarak doğru günün listesini kullanır. Bir ayı yüklemek / düzeltmek yalnızca o ayın günlerini değiştirir.
- **Yeni sürüm yükle** açık olan aya yükler. Dosyanın içindeki ay açık olan aydan farklıysa “Bu dosya hangi ayın?” diye sorulur. İlk yüklemede ay dosyanın içinden bulunur.
- **⋯ › “<ay> ayını listeden kaldır”**: o ayın dosyaları ve nöbet kayıtları silinir, diğer aylar kalır.
- Çizelgeden yayınlarken: bu ay ya da geçmiş güncel aydan yeni (bugünü aşmayan) ay güncel olur; gelecek ay **sıradaki ay** olarak eklenir.
- Google E-Tablolar’a bağlı listeler sekmeleriyle çalışmaya devam eder.

## 69. Yanlış giden bildirimi herkesten geri alma (4.48.0)
**Bildirimler › Gönderilenler** (yönetici ve sorumlu) ya da **Ayarlar › Bildirimler › Gönderilen bildirimler** (yönetici): son 30 günde giden bildirimler gönderim gönderim listelenir (kaç kişiye gitti, kaçı okudu, kim gönderdi).
- **Herkesten sil**: bildirim herkesin bildirim listesinden silinir. Telefon / bilgisayar ekranında duruyorsa uygulama açılınca ya da sıradaki bildirim geldiğinde kendiliğinden kapanır.
- Yönetici tüm gönderimleri, sorumlu yalnızca kendi gönderdiklerini görür ve siler.
- Gönderilmiş **e-postalar geri alınamaz**; kişisel mesaj ve arama bildirimleri listede görünmez.

## 70. İstek günleri açıkça yazılır (4.49.0)
İsteklerde günler artık “3-5” gibi kısaltılmaz (3 ile 5 diye okunuyordu):
- 5 güne kadar ardışık günler tek tek yazılır: **“3, 4, 5 B”**.
- Daha uzun aralık başlangıç → bitiş ve gün sayısıyla yazılır: **“7 → 18 (12 gün) Yİ”**; ay aşan: “28 Ara → 2 Oca (6 gün)”.
- Pano, İsteklerim, Yönetim, önizleme ve bildirim metinlerinde aynı yazım kullanılır.

## 71. Herkes için ana ekran (4.50.0)
Ayarlar › Genel › **Herkes için ana ekran** (yönetici). Ana ekranı bir kez herkes için kurun; kişiler ayar yapmadan hazır ve sade bir ekran görür.
- **Hazır düzen**: **Sade** (bugünkü nöbet, okunacaklar, 4 büyük kısayol, akış ve diğer kartlar gizli, kişiler değiştiremez — hiç anlamayanlar için), **Standart** (bugünkü düzen), **Tam** (her şey açık, geri sayım dahil). Sonra tek tek değiştirilebilir (Özel).
- **Ana sayfa bölümleri**: gizle / göster / sırala. **“Kişiler kendi ana sayfasını değiştirebilsin”** kapalıyken herkes tam olarak bu düzeni görür.
- **Kısayollar**: herkes için siz seçip sıralarsınız; **Büyük düğmeler** (simgeli kutucuklar); **“Kişi yanına kendi kısayolunu ekleyebilsin”** kapalıyken düzenleme kalemi görünmez.
- **Üst çubuk simgeleri**: telefon rehberi, arama, mesajlar, yeni içerik, tema ayrı ayrı gizlenir (zil ve profil her zaman görünür).
- **Alt menü (telefon)**: Nöbet, “+”, Okunacak gizlenebilir (Ana sayfa ve Menü her zaman).
- **Sorumlular** sekmesi: sorumlular ve yöneticiler için ayrı düzen (kapalıyken herkesinkini görürler).
- Yanda **canlı önizleme** (“Üye böyle görecek”); **Herkese uygula**; isteğe bağlı kişilerin kendi değişikliklerini sıfırla; **Herkes için düzeni kaldır** ile eski hâline döner.
- Düzen değişince kişiye ana sayfada bir kez “Ana ekranınız sadeleştirildi; aradığınız her şey Menü’de” notu çıkar.
- **Menü** sayfasının üstünde **“Ne arıyorsunuz?”** arama kutusu: “izin” → İstekler, “numara” → Telefon rehberi gibi gündelik sözcüklerle de bulur.
- Eski “Herkesin ana sayfası” kartı bu kartın içine taşındı (aynı düzen).

## 72. Sayfa ve menü adları (4.50.0)
Ayarlar › Genel › **Sayfa ve menü adları** (yönetici): her adın karşısına yenisini yazın (ör. “Takvimim” → “Nöbetlerim”); boş bırakılan varsayılan kalır.
- Yeni ad yan menüde, Menü kutucuklarında ve menü aramasında, ana sayfa kısayollarında, nöbet sekmelerinde, menü başlıklarında (Nöbet, Bölümler, Yönetim, Tablolar), telefondaki alt menüde ve sayfa başlıklarında görünür.
- Adlar **veritabanında** saklanır (setting ui_labels); güncelleme paketi veritabanına dokunmadığı için **güncellemelerde değişmez**.
- Bölüm (kategori) ve nöbet listesi adları kendi sayfalarından değiştirilir.

## 73. Boş sohbetler ve yöneticinin sohbet silmesi (4.50.1 / 4.51.0)
- Kişi kartından **Mesaj** ile açılıp hiç yazılmayan birebir sohbet artık iki tarafın listesinde de görünmez; ilk mesajla listeye gelir. Aynı kişiye tekrar dokununca aynı sohbet açılır.
- **Yönetim › Kullanıcılar › Tüm sohbetler** (yönetici): biriminizden birinin bulunduğu bütün sohbetler tek listede — birebirde kim kiminle (“Ayşe Kaya ↔ Burak Demir”, başka birimdense birim adıyla), gruplarda üyeler, mesaj sayısı, son mesaj. Arama kutusuyla bulunur.
- Kişi bazında: **Kullanıcılar › kişi › ⋯ › Sohbetleri**.
- **Herkesten sil**: birebir sohbetler (karşı taraf başka birimde olsa da) ve biriminizde kurulan gruplar mesajlar, dosyalar, tepkiler ve aramalarla birlikte herkes için kalıcı silinir. Başka birimin kurduğu grupta yalnız biriminizdeki kişiler listeden çıkarılır.
- **Mesaj içerikleri gösterilmez** (KVKK). Her silme işlem günlüğüne yazılır; sohbetteki kişilere “Bir sohbetiniz yönetici tarafından silindi” bildirimi gider. Birim grubu silinemez.

## 74. Devir ilanı tüm listelere açık (4.52.0)
- **Devret** ilanı, kurallara uyan herkese açıktır: ilan sahibiyle aynı listede olmayan (başka nöbet listesindeki) kişiler de görür, başvurur; yeni ilanda uygun olanlara bildirim gider.
- Uygunluk kişinin **tüm listelerindeki** nöbetleriyle denetlenir (başka listedeki nöbet günü boş sanılmaz); ilan sahibinin boşluk denetimi de tüm listeleriyle yapılır.
- İlan kartında nöbetin hangi listeden olduğu yazar. İlan sahibi başvuranlarda “Başka listeden · Excel’de bu listeye eklenir” görür; seçince sorumluya “Excel’e işlenecek” bildirimi gider.
- **Değiş** (takas) ilanı yalnız aynı listedeki kişilere açıktır (iki listenin Excel’i birlikte değişmesin).

## 75. Sohbet çöp kutusu, kimde duruyor, tepkiler (4.53.0)
- **Tüm sohbetler / kişinin sohbetleri** listesinde yalnız **en az bir kişide duran** sohbetler görünür. Birebirde iki kişinin yanında **var / sildi** yazar; gruplarda “4/5 kişide duruyor · silenler: …”.
- **Sil**: sohbet herkesin listesinden ve geçmişinden kalkar ama **kalıcı silinmez**; **Çöp kutusu**na gider. Çöp kutusunda **Geri yükle** (herkeste geçmişiyle eski hâline döner; kendisi silmiş kişide silinmiş kalır) ya da **Kalıcı sil**.
- Silerken **“Kişilere bildir”** isteğe bağlıdır (varsayılan: bildirim gitmez).
- İşlem günlüğü: “Sohbeti çöp kutusuna taşıdı / geri yükledi / kalıcı sildi”.
- **Tepkiler**: mesajdaki tepki rozetine dokununca kim hangi tepkiyi verdi listesi açılır; kendi tepkinizi oradan **Kaldır** ile kaldırırsınız (dokunmak artık tepkiyi kaldırmaz ya da değiştirmez).

## 76. Kurallar önceki ay ve tüm listelerle bağlantılı (4.54.0)
Kişi birden çok listede olabilir (ör. Hemşire ve Basamak listesi) ve önceki ay başka listede olabilir (Kasım bir listede, Aralık başka listede). Dinlenme, üst üste çalışma, boşluk ve izin bitişiği hafta sonu kuralları artık **her zaman kişinin tüm listelerindeki ve önceki / sonraki aydaki** nöbetleriyle denetlenir:
- **Nöbet al** (alanın ve verenin günleri; ör. 30 Kasım 24 saat çalışana 1 Aralık 24 saat alınabilir görünmez),
- **Değişim / devir seçenekleri**, **eksik personel çağrısı adayları**, **ekstra nöbet** günleri, **ilanlar**,
- **Çizelge** (otomatik doldurma ve kural denetiminde önceki ayın son günleri başka listedeyse onlar da).
- Aynı gün iki listede nöbet varsa (ör. birinde 08-16, ötekinde 24 saat) uzun olanı sayılır.
- Başka listedeki nöbet yalnız kuralda sayılır: bu listenin “alınabilir nöbeti” olmaz, gereken kişi sayısına eklenmez; bu listedeki izin / nöbet kaydı başka listedekiyle ezilmez.
- “Nöbet al” isteği ve kabulü seçilen nöbetin listesine göre denetlenir (kişi iki listedeyse yanlış listeye bakılmaz).
- Not: 4.47’den önce yeni ayı aynı listeye yüklediyseniz önceki ayın kalan günleri silinmiş olabilir; o ayın dosyasını “Ay ekle” ile yeniden yükleyin.

## 77. Denetim düzeltmeleri (4.55.0)
Uygulamanın baştan sona incelenmesinde bulunan hatalar düzeltildi:
- **Sohbet:** başka birimin yöneticisi, sizin biriminizin kurduğu grubu “kalıcı sil”se bile grup sizde mesajlarıyla durur — yalnız onun birimindeki kişiler gruptan çıkar. Fotoğraf / video / sesli mesaj, yüklenirken başka sohbete geçilse bile başladığı sohbete gider; sohbetten çıkınca süren ses kaydı durur (mikrofon kapanır). Enter’a iki kez basınca mesaj iki kez gitmez.
- **İlanlar:** değişim ilanına yalnız o listedeki kendi nöbetinizle başvurulur (başka listedeki nöbet teklif olarak çıkmaz). İlanda gösterilen teklif günleri başvuruda kabul edilir.
- **Nöbet devri / değişimi:** başlamış ya da geçmiş nöbet için gelen istek artık kabul edilemez. Eksik personel “kaydırma” adaylarında kişinin başka listedeki nöbeti de görülür.
- **Listeye işleme:** dosyadan yanlış okunan uzak bir tarih (dönemin 7 gün öncesi / sonrası dışı) yok sayılır; aradaki aylar silinmez. Dönemi bilinmeyen ve birden çok ayı olan listenin ayı “düzelt” ile karıştırılamaz.
- **Bildirimler:** “Gönderilenler”de kişiye özel bildirimler (değişim, ilan seçimi, istek yanıtı…) görünmez ve geri alınamaz; yalnız aynı gönderimdeki bildirimler birlikte geri alınır.
- **Formlar:** Kaydet’e çift tıklama / çift Enter kaydı iki kez eklemez. Bir pencerede “Tamam”a basmak, sonraki silmeyi sorgusuz geçirmez.
- **Kura:** “Taraf / blok yerleşimi” modülünün parçasıdır; modül kapalıysa kura da kapalı.
- Günlük 2 GB yükleme sınırı sohbete gönderilen dosyaları da sayar. Takvim aboneliğinde “son güncelleme” saati doğru gösterilir. Dosya boyutları her yerde “1,5 MB” biçiminde.

## 78. Ekran ve metin düzenlemeleri, kısayol kutu boyutu (4.56.0)
- **Kısayol kutularının boyutu:** Ayarlar › Genel › Herkes için ana sayfa › Kısayollar › “Büyük düğmeler” açıkken **Kutu boyutu** (Küçük / Orta / Büyük / Çok büyük) ve **Telefonda yan yana** (Otomatik / 1–4) seçilir; önizlemede hemen görünür, “Herkese uygula” ile kaydedilir. “Sade” hazır düzen büyük kutu, yan yana 2 ile gelir.
- **Metinler:** uygulama her yerde “siz” diye hitap eder; kişi, birim, tarih ve saatlerden sonra yanlış ek çıkmaz (“Kime: Elif Yılmaz”, “bitiş 16:00”). Tek terimler: Nöbet listesi (sekmede “Liste”), Okunacaklar, Hesabım, Sorumlu (eski “Yayıncı”), Değiş / Devret / Devral, değişim / devir **teklifi**, Gönüllü ol, Yayımla, Okundu onayı, QR kod, Ana sayfa. Teknik hata yazıları kullanıcıya gösterilmez; hata iletileri ne yapılacağını söyler. Destek SSS’si güncel menü adlarıyla.
- **Ana sayfa:** aynı liste ve ay yeniden yüklenince yeni duyuru açılmaz, var olan güncellenip başa gelir (akış “… güncellendi” kartlarıyla dolmaz). Telefonda akışta ilk 8 kart, sonra “Tümünü göster”. Alt menüde Ana sayfa sayacı nokta olarak görünür.
- **Ayarlar (telefon):** “Ayarları kaydet” çubuğu bir şey değişince çıkar; önizleme yapışkan değildir; sekme şeridi opaktır. Bildirim politikası değişince kendiliğinden kaydedilir.
- **Nöbet sekmeleri:** başlıkta açık sekmenin adı (üstte küçük “Nöbet”); Ekstra nöbet sayfasında da sekmeler var; ayda alınabilecek nöbet yoksa gün şeridi gösterilmez.
- **Sohbet:** masaüstünde iki panel (solda sohbet listesi); telefonda açık sohbet kenardan kenara, alt menü gizli.
- **Diğer:** Excel liste telefonda %90 açılır, “Beni bul” satırın tamamını vurgular, koyu temada isteğe bağlı koyu tablo; telefon rehberinde aynı adlı gruplar birleşir; açık temada soluk yazılar daha okunur; okunmamış sayaçları her yerde aynı renk; Kullanıcılar sayfasında birincil “Kullanıcı ekle” önde.

## 79. Ay sonu / başındaki 24 saatlik nöbet: gece yarısında bölme (4.57.0)
Ay gece yarısında kapanan birimlerde ayın son günü tutulan 24 saatlik nöbetin (08-08) 16 saati (08-24) o aya, 8 saati (00-08) sonraki aya yazılır. Her birim kendisi seçer: **Ayarlar › Nöbet › Ay sonu ve başındaki 24 saatlik nöbet › “Ay sınırında 24 saati gece yarısında böl”** (varsayılan kapalı; kapalıyken nöbetin tamamı başladığı günün ayına sayılır, önceki davranış).
- Bölme **çalışılan saat ve fazla mesaiyi** etkiler; **çalışılması gereken saat değişmez**. Takvimim’deki aylık özet, Hesabım › Ücretim tahmini, çizelgenin saat sütunları ve resmî liste (gece saati ve %10 zamlı dahil) aynı kurala uyar. Eksik personel çağrısında adalet sırası (bu ay az çalışan önce) da aynı saati kullanır.
- Excel’de ay sonunu kendisi bölen birimler (“8 24” ve ertesi ayın 1’ine “0 8” / “24 8”) için kodlar doğru saatle tanınır: “8 24” = 16 saat, “0 8” = 8 saat (00-08, yeni kod), “24 8” = 8 saat.
- Bir ayın listesinde komşu ayın günleri de varsa (ör. Aralık dosyasında dinlenme için 30 Kasım sütunu), o ayın kendi dosyası bu listede okunmuşsa o günler **ezilmez**; yalnız kişinin o gün kaydı yoksa doldurulur. (Önceden Aralık yüklenince 30 Kasım’daki “8 24” kaybolup Kasım fazla mesaisinden 16 saat düşebiliyordu.)
- Resmî liste liste bazındadır: önceki aydan taşan saat aynı listeden alınır; liste o güne hiç kayıt içermiyorsa (her ay ayrı liste açan birim) kişinin diğer listelerindeki son gün kaydı kullanılır.
- (4.57.1) **Saati bilinmeyen kodlar:** sözlükte olmayan saat aralıkları (“7 19”, “8 18”, “19-07”…) artık başlangıç / bitişten hesaplanır; önceden 0 saat sayılıp fazla mesaiden düşüyordu. Kayıtta saat yoksa hesap sırasında koddan bulunur (yeniden yükleme gerekmez).
- (4.57.1) **Takvimim › Saat dökümü:** ayın özetinin altındaki düğme; gün gün hangi kodun kaç saat sayıldığını, ay sınırındaki bölmeyi ve çalışılması gereken saatin hesabını (hafta içi gün × 8 − izin − resmî tatil) gösterir. Excel’deki toplamla fark varsa bu tabloyla karşılaştırın. Saati bilinmeyen kod varsa uyarı çıkar; sorumlu Ayarlar › Nöbet › Nöbet kodları’nda tanımlar.

## 80. Excel liste renkleri ve kişi seçerek karşılaştırma (4.58.0)
- **Hafta sonu ve resmî tatil sütunları renkli:** liste görünümünde (Nöbet › Liste) gün başlığı bulunan listelerde Cumartesi / Pazar sütunları mor, resmî tatil / bayram sütunları kırmızı tonla gösterilir (Excel’deki kendi renkleri silinmez, üstüne hafif katman biner). Hangi ay olduğu listenin ayından (ya da gün adı satırından) anlaşılır.
- **Kendi nöbetleriniz belirgin:** kendi satırınız sarı, nöbet yazan hücreleriniz turuncu çerçeveli ve kalın; tablonun altında renk açıklaması var.
- **Kişi seç:** “Kişi seç” düğmesiyle listeden kişileri işaretleyin; tabloda yalnız siz ve seçtikleriniz kalır (başlık ve gün satırları durur), seçilenlerin satırı mavi. Düğmeler “Ben + 2 kişi” / “Kişi seç (2)” olur; “Seçimi temizle” ile herkes geri gelir. Seçim bu cihazda hatırlanır.
- **Renkli düğmeler:** Beni bul (sarı), Sadece ben (yeşil), Kişi seç (mor); seçili olan dolu renkte.
- **Çizelge:** hafta sonu ve tatil sütunları gövdede de renkli; kendi satırınız vurgulu.


## 81. Taraf sayılarının her ay sıfırlanması ve ay içinde bölünmüş 24 (4.59.0)
- **Birim ayarı:** Yönetim › Ayarlar › Nöbet › “Taraf sayıları” (ya da Taraf sayfası › Taraflar ve bloklar penceresi). Varsayılan kapalıdır; her birim kendisi açar.
- **Her ayın 1’inde sabah 08:00’de sıfırlanır:** açıkken karşı tarafa geçiş sayıları, kura ve “en az geçen önce” sırası yalnız o ayın geçişlerine bakar. Nöbet günü 08:00’de başladığından ayın 1’i 08:00’den itibaren yeni ay sayılır. Geçmiş ayların kayıtları silinmez; Taraf sayfasında ay seçilince görülür. Elle girilen geçmiş sayılar (düzeltmeler) bu modda sıraya katılmaz.
- **Ay içinde bölünmüş 24 tek nöbet:** bir gün “8 24” (ya da “16 24”), ertesi gün “24 8” / “0 8” yazılmışsa ertesi günün parçası tarafta ayrı nöbet sayılmaz, nöbet ertesi güne sarkmaz; yerleşimde kişi yalnız ilk günde görünür.
- **Ay sonu / ay başı değişmez:** ayın son günü “8 24” + ayın 1’i “24 8” bölmesi eskisi gibi iki ayrı ayda sayılır.
- Ayar kapalıyken her şey eskisi gibidir (sayılar birikir, parçalar ayrı görünür).

## 82. Otomatik çizelgede dengeli nöbet aralıkları (4.60.0)
- **Ne değişti:** “Otomatik doldur” (tek liste çizelgesi ve taraflı çizelge) artık kişinin nöbetlerini ay boyunca olabildiğince **eşit aralıkla** dağıtır. “Gün aşırı üst üste, ardından 4–5 gün boş” gibi sıkıştıran dağılımlar oluşmaz.
- **Nasıl:** her kişi için ideal aralık hesaplanır (çalışabileceği gün ÷ beklenen nöbet sayısı; izin ve istek günleri düşülür). Seçimde nöbetine en çok gün kalmış ve saati geride olan öne geçer; ideal aralığın %60’ından erken gelecek olan geriye düşer.
- **Sonradan düzeltme:** dağıtımdan sonra aynı kod ve aynı gün türündeki (hafta içi / hafta sonu) iki otomatik nöbet kişiler arasında takas edilerek aralıklar düzeltilir. Saatler, hafta sonu sayıları ve günün kapsaması değişmez; her takas birim kurallarıyla denetlenir. Saat eşitleme önce alan kişiye ardışık ya da gün aşırı nöbet vermeden dener; fark kapanmazsa gün aşırıya izin verir (ardışık gün hiçbir zaman). Gerekirse fazla çalışanın uzun nöbeti ile az çalışanın kısa nöbeti yer değiştirir (ör. 16-08 ↔ 08-16); bu takas kimseye uzun boşluk açmaz.
- **Dokunulmayanlar:** istekler (izin / boşluk günleri), elle yazılan hücreler, karşı tarafa geçiş nöbetleri ve sorumlu nöbetleri.
- Mesajda “nöbet aralıkları dengelendi (n takas)” görünür.
- **Dağıtım seçenekleri** (Çizelge ayarları › Dağıtım seçenekleri; taraflı çizelgede üst bölümde). Taslakla birlikte kaydedilir:
  - **Aralık dengesi:** Normal · Sıkı (eşit aralık her şeyden önce) · Kapalı (eski davranış: yalnız saat sırası).
  - **Gün aşırı nöbet:** sınırsız / hiç olmasın / ayda en fazla 1–3 (iki nöbet arasında 1 gün ya da daha az boşluk).
  - **İki nöbet arası en az N boş gün**, **7 günde en fazla N nöbet**, **ayda en fazla N hafta sonu / tatil nöbeti**.
  - **Ardışık gün nöbet olmasın**, **art arda iki hafta sonu nöbet olmasın**, **aynı hafta sonunda Cumartesi + Pazar olmasın**.
  - **Uyan kimse yoksa vardiyayı boş bırak:** işaretli değilse vardiya boş kalmasın diye seçenek o gün esnetilir ve mesajda “n vardiyada dağıtım seçeneği esnetildi” yazar; işaretliyse vardiya boş kalır, elle doldurursunuz.
  - Seçenekler birim kurallarına ek olarak uygulanır; saat eşitleme ve aralık takasları da seçenekleri bozmaz.

## 83. Fotoğraftan nöbet listesi (4.61.0)
- **Nerede:** Nöbet › Liste. Yayıncıda “Fotoğraftan” düğmesi (ve boş listede “Fotoğrafını çekin, tabloya çevirelim”); listeye fotoğraf yüklenirse “Tabloya çevir / Fotoğraf olarak yükle” sorulur. Herkes elindeki kâğıt listenin fotoğrafını “Fotoğraftan Excel” ile kendi için Excel’e çevirebilir (yüklemez).
- **Adımlar:** 1) **Fotoğraf** — kamerayla çek ya da galeriden seç (bilgisayarda sürükle-bırak / Ctrl+V). Çekim ipuçları gösterilir. 2) **Kırp** — tablonun dört köşesi otomatik bulunur; büyüteçle elle düzeltilir, sola / sağa döndürülür. Fotoğraf bulanık, karanlık, düşük çözünürlüklü ya da parlamalıysa uyarılır. 3) **Oku** — tablo düzleştirilir, çizgiler, gün başlıkları (1–31), ad sütunu ve hücreler okunur; ay / yıl başlıktaki “AY: … YIL: …” yazısından bulunur. 4) **Kontrol** — düzenlenebilir tablo.
- **Okunan kodlar:** kod sözlüğündeki her şey — 8 (gündüz), 16 (gece), 24 (tam gün), “8 16”, “16 8”, “8 8”, “8 24”, “24 8”, “0 8”, Yİ, Rp, Nİ, İ, G, N … ve sözlükte olmayan saat aralıkları.
- **Kontrol ekranı:** belirsiz hücreler sarı, okunamayanlar kırmızı, düzeltilenler mavi. Hücreye dokununca fotoğraftaki hali büyütülmüş görünür; kod düğmeleriyle tek dokunuşta düzeltilir, “Kaydet, sıradaki” ile bir sonraki şüpheliye geçilir. Adlar kayıtlı kişilerle eşleştirilir (✓); satır eklenir / silinir; ay ve yıl değiştirilebilir.
- **Çapraz denetim:** listedeki “Çalıştığı saat” sütunu (başlığı okunamasa da sayılardan bulunur) ve “TOPLAM” satırı okunur; okunan saatle tutmayan kişi satırı ve gün sütunu kırmızı işaretlenir — gözden kaçan yanlış okumayı yakalar.
- **Uyarılar:** hücrelerin çoğu belirsizse “daha net çekin”, gün numaraları ya da ay okunamadıysa bildirilir; tablo çizgileri bulunamazsa ne yapılacağı yazılır.
- **Sonuç:** “Excel indir” ya da “Listeye yükle” (seçili ay için yeni sürüm; nöbetler takvimlere, saat hesaplarına, Kim nöbette ve Taraf’a işlenir). Kontrol edilmeyen yer varsa sorulur.
- **Gizlilik:** fotoğraf yalnız cihazda okunur (Tesseract, Apache-2.0, assets/vendor/tesseract); sunucuya ya da dış servise gönderilmez, yalnız oluşan Excel yüklenir. Okuma bileşeni (~13 MB) ilk kullanımda indirilir, sonra önbellekten açılır.
- **Sınır:** çizgisiz (kenarlıksız) ya da el yazısı listeler güvenilir okunmaz; en iyi sonuç için tablo kadrajı doldurmalı, dik açıyla ve aydınlıkta çekilmeli.
- **Güncelleme paketi parça parça yüklenir (4.61.0):** paket okuma bileşeniyle büyüdüğü için uygulama içi güncelleme artık 1,5 MB’lık parçalarla gönderilir; sunucunun yükleme sınırı düşük olsa da güncelleme yapılır. (4.60.0 ve öncesinden bu sürüme geçerken eski yükleyici kullanılır: “Paket çok büyük / okunamadı” derse paketi bir kez hPanel Dosya Yöneticisi’yle yükleyin.)

## 84. Sistem yöneticisi: üç seviyeli birim ayarları, birimler arası geçiş, yeni ana sayfa (4.62.0)
- **Birime yönetici olarak geçiş:** sistem yöneticisi her birime listeye eklenmeden, sanal yönetici olarak girer. Birimin içindeyken üstteki şeritte **Birim değiştir** ile başka birime, hastane ayarlarına ya da tüm birimlerin ayarlarına doğrudan geçer; **Sistem paneli** ile çıkar. Giriş / çıkış birimin ve sistemin günlüğüne yazılır.
- **Ayarları üç seviyede yönetme:** Sistem paneli › **Tüm birimlerin ayarları** ya da hastanenin **Hastane ayarları** düğmesi bir **şablona** girer: birim yöneticisinin ayar ekranının aynısıdır. Değiştirip üst şeritteki **Ayarları uygula** ile grupları seçin:
  - Genel · Bildirimler · E-posta sunucusu · Nöbet kuralları · Vardiya kodları · Ana sayfa düzeni · Sayfa ve menü adları · Duyuru bandı · Resmî liste şablonu
  - Uygulanan grup o kapsamdaki birimlerin kendi ayarına yazılır. **Özel olan geneli geçer:** hastane ayarı tüm birimler ayarını, birim ayarı hastane ayarını geçersiz kılar; daha özel ayarı olan birim üstten yapılan uygulamadan etkilenmez.
  - **Kilitle:** kilitli grubu birim yöneticisi değiştiremez (sunucu korur); ayar ekranında “Sistem yöneticisi belirledi” yazar, alanlar kapalıdır.
  - **Tek birim:** birimin içindeyken “Ayarları uygula” o birimin ayarlarını sabitler (üstteki uygulamalar artık değiştirmez) ve isterse kilitler.
  - **Kaldır:** katman kaldırılınca birimler bir üst seviyedeki (hastane / tüm birimler) ayara döner; üstte ayar yoksa mevcut değerlerini korur. Kilit kalkar.
  - Şablonlarda (Tüm birimler / Hastane ayarları) yalnız ayarlar değişir: kişi, liste, içerik, belge eklenemez.
  - **Yeni birim** açıldığında geçerli katmanları ilk açılışta kendiliğinden alır.
  - Birim adı, logo, nöbet listeleri ve taraf bağlantıları, Google Tablo bağlantıları birime özeldir, dağıtılmaz. Modüller ayrı yerde (birim / hastane menüsü › Modüller).
- **İçerik ekleme yetkisi:** üyeler başlangıçta duyuru / içerik ekleyemez. Roller ekranında bir role “İçerik ekleme” verilir: **Kullanır** öneri gönderir (onaya düşer), **Yönetir** doğrudan yayımlar. Yönetici ve sorumlular her zaman ekler.
- **Yeni ana sayfa:** sıradaki / şu anki nöbet marka renginde dolu kartta (saat aralığı, kalan süre, ilerleme); büyük kısayollar “Kısayollar” kartında renkli simge kutularıyla (sayılar rozet); Bugün bloklar’da dönem renkli noktayla (gündüz / gece / 24 saat).

## 85. Genel denetim düzeltmeleri (4.62.0)
- **Güvenlik:** sistem yöneticisi oturumu 30 dakika işlem yapılmayınca düştüğünde birimin içindeki ayrıcalıkları (kilitli ayarı yazma, dondurulmuş birim, abonelik kapısı) da biter; aynı tarayıcıdan birim yöneticisi girişi bunları devralmaz. Sistem yöneticisi sohbet dosyalarını açamaz (KVKK). Yedeklerde sohbet ve arama bildirimlerinin metni boşaltılır.
- **Kayıt:** nöbet listesinde ya da isteklerde adı olan ama hesabı olmayan biri adına açılan hesap kendiliğinden açılmaz, yönetici onaylar (başkası adına hesap açılmasın). Aynı davet bağlantısıyla aynı anda iki kayıt sınırı aşamaz.
- **İçerik yetkisi tek kural:** rolde “İçerik ekleme: Yönetir” olan (sorumlular başlangıçta) yayımlar, onaylar, düzenler; “Kapalı” olan sorumlu da ekleyemez. Onay bekleyen içerik bildirimi bu kişilere gider; geri çevrilen içeriğin sahibine sebebiyle bildirim gider.
- **Yarış durumları:** nöbet değişimi / devir teklifine aynı anda iki yanıt gelirse yalnız biri geçer; 24 saatin yalnız gece parçası gündüz sürerken devredilebilir; devirde öbür parçayı isteyenlerin teklifi kapanmaz. İlan iptali ve değişim iptali iki tarafa (anlaşılmışsa sorumlulara da) bildirilir.
- **Çizelge ve taraf:** ay hızlı değiştirildiğinde eski ayın taslağı yeni ayın üstüne kaydedilmez; arife günü ihtiyaç sayısı hafta içi sayılır; taraf otomatik dağıtımı kalabalıkta süre sınırında kalır; yalnız rakamdan oluşan adlar dağıtımı bozmaz. Aylık sıfırlamada elle düzeltme (+/−) girildiği ayın sayımına eklenir; çizelgede planlanan ayın geçiş sayıları görünür.
- **Fotoğraftan liste:** adında “onay”, “sorumlu” gibi kelime geçen kişiler (ör. Sonay) listeyi yarıda kesmez; ay okunamazsa 31 güne kadar okunur.
- **Tarihler:** “24 8” gibi gece yarısı başlayan nöbetler her yerde aynı günün 00:00’ı sayılır; takvim dosyasında 24:00 saatleri geçerli biçimde yazılır; ay sonunda (31’i) abonelik süresi ve geçmiş ay aralıkları kaymaz.
- **Ekran:** silme onayı bir kez kullanılır (art arda iki silme ayrı ayrı sorulur); süzgeçler hızlı değiştirildiğinde eski liste yenisini ezmez; Google tablosu güncellenince ana sayfa başa sıçramaz; sohbet kapalıyken “Sohbette paylaş” düğmeleri gizlenir.
- **Otomatik çizelge (aralık dengesi):** ayın başı üst üste tatil / hafta sonuna denk geldiğinde ya da nöbetler kişilere eşit bölünemediğinde (31 günlük ay) kalan gün aşırı nöbetler giderildi: saat eşitleme eşit seçenekte aralığı en az bozan günü seçer ve iki kişi arasındaki fark bir gece parçasından (16 saat) küçükse kimseyi gün aşırıya sıkıştırmaz; aralık düzeltme hafta sonu sayıları adil kaldıkça farklı gün türlerini de takas eder, tek listede üç kişi arasında döngüsel takas da dener.
- **Takvimim:** nöbet verisi 70 gün sonrasının ay sonuna kadar gelir (son ayın saat özeti eksik kalmaz).
- **Testler:** Kasım 2026 için hazırlanmış test listeleri çalışma anında içinde bulunulan aya taşınır (`nobetmed-dev/fixay.py`, `fxay.mjs`); testler her ay çalışır.

## 86. Google E-Tablolar’a bağlı listede güncel ay (4.62.1)
- Bağlı listede güncel ay her açılışta bugüne göre seçilir: Excel’e yeni ayın sekmesi önceden eklendiyse ay dönünce liste kendiliğinden o sekmeyle açılır (tablonun yeniden eşitlenmesi beklenmez). Takvimim ve Kim nöbette aynı ayı görür.
- Sekme sırası: güncel ay ilk sırada, sonra gelecek aylar, sonra geçmiş aylar (yeniden eskiye).
- Liste sayfasında “Güncel ay: … · sekme …” satırı görünür. Sorumlu / yönetici gelecek ayı **Güncel ay yap** ile öne alabilir (ör. ayın son günlerinde yeni ayın listesi herkese açılsın); **Bu aya dön** ile geri alır. Bugünün ayı o aya gelince sabitleme kendiliğinden biter. Geçmiş ay güncel yapılamaz.
- **Ay sonunda bölünen 24 saat (“8 24” + ertesi ayın 1’inde “24 8”):** 1’indeki “24 8” artık her yerde o günün 00:00–08:00’i sayılır (önceden “24:00” başlangıç yüzünden 1’inin gecesinden sonrasına, yani 2’sinin sabahına kayıyordu; Google’a bağlı listelerin eşitlemesinde de düzeltildi, eski kayıtlar güncellemede kendiliğinden düzelir). Takvimde 1’i önceki güne bağlı çizgiyle gösterilir; gün panelinde “… 08:00’de başlayan nöbetin devamı · tek nöbet: 30 Kas 08:00 → 1 Ara 08:00” yazar; ana sayfa kartı iki parçayı tek nöbet olarak (başlangıç, bitiş, kalan süre) gösterir. Saat hesabı değişmedi: 16 saat ilk güne, 8 saat 1’ine.

## 87. Taraf: bölünmüş 24’ün ertesi günkü parçası geçiş sayılmaz (4.62.2)
- Önceki günün gece yarısına kadar süren nöbetinin devamı olan 00-08 parçası (“24 8”, “0 8”) taraf yerleşiminde ayrı nöbet ve ayrı karşıya geçiş sayılmaz; nöbet ve geçiş başladığı günde bir kez sayılır. Ay içinde de, ay sonu (30/31) + ayın 1’i bölmesinde de, “her ayın 1’inde sıfırla” açık ya da kapalı fark etmez.
- Daha önce kaydedilmiş günlerde (ör. 1 Aralık) bu parça için sayılmış geçişler toplamdan kendiliğinden düşer; yeniden kaydetmek gerekmez.
- **Otomatik çizelge düzeltmesi:** 4.62.0’da eklenen üç kişilik döngüsel takas, nadiren bir kişinin aynı gündeki başka nöbetinin üstüne yazıp o günün ihtiyacını uyarısız eksik bırakabiliyordu; giderildi (aynı denemenin 10 tekrarında kapsama hep tam).

## 88. Değiş / devret: diğer listeler ve tablo sekmeleri (4.62.3)
- Takvimim › gün › **Değiş / Devret** artık yalnız kendi listenizdeki kişileri değil, birimdeki tüm nöbet listelerindeki ve Google tablosunun diğer sekmelerindeki (ör. 2. Basamak ↔ 3. Basamak) kişileri de gösterir. Başka listedeki kişinin yanında liste adı yazar.
- Kurallar (dinlenme, üst üste saat, boş gün) her iki kişinin de tüm listelerindeki nöbetlerine göre denetlenir. Değişimde karşı tarafın kendi listesindeki nöbeti seçenek olur.
- Bir kişi iki listede de yazılıysa o ay nöbeti olan listedeki kaydı kullanılır.
- Listeler arası değişim kabul edilince sorumluya giden bildirimde iki liste de yazar (“listeler arası: A ↔ B”); iki liste güncellenince değişim kendiliğinden “listeye işlendi” olur. Bekleme süresince iki listede de aynı nöbet ikinci kez verilemez.

## 89. Taraf: aylık blok sayıları ve bölünmüş 24’ün tamamen tek nöbet sayılması (4.62.4)
- **Aylık sıfırlama blok sayılarını da kapsar:** “Her ayın 1’inde sıfırla” açıkken geçiş sayısıyla birlikte A / B / C … blok sütunları da yalnız o ayın yerleşimlerini gösterir ve otomatik dağıtım bunlara göre sıralar; geçmiş aylar kayıtta kalır. Elle düzeltmeler (geçiş ve blok) girildiği nöbet gününün ayına sayılır. “Bu ay” sütunu elle düzeltmeyi de içerir; ay tablosundaki “Son yer” o ayın sonuna kadarki son bloktur.
- **Bölünmüş 24’ün ertesi günkü 00-08 parçası hiçbir yerde ayrı blok değil:** eskiden kaydedilmiş günlerdeki (ör. 30 Kasım B → 1 Aralık B) parça kayıtları güncellemeden sonraki ilk açılışta bir kez temizlenir; o gün ayrıca çağrılan / nöbete gelecek kişinin kaydı silinmez. Blok sayısı, son blok, ay tablosu, gün yerleşimi, Takvimim’deki blok işareti ve kura adayları buna göre. Liste daha sonra eski aylarını silse de geçmiş sayılar değişmez.
- Takvimim’deki blok işareti artık blok yerleşiminden gelir (eski taraf kaydı yalnız yerleşimi olmayan günlerde). Ana sayfadaki “Bugün bloklar” gece 08:00’e kadar önceki günün yerleşimini gösterir; geri sayım bölünmüş 24’ün ikinci yarısında önceki günün bloğunu gösterir.
- Taraf çizelgesinin otomatik dağıtımı karşıya geçiş sırasını kayıtlı geçişlerden başlatır (aylık modda planlanan ayın) ve yalnız gece içeren geçişi sayar (08-16 karşı tarafta geçiş değil); saat eşitlemede bölünen 24’ün gecesini alan kişi geçiş listesinde doğru görünür.

## 90. Bölünmüş 24: devamı başka basamağın listesinde olsa da tek nöbet (4.62.5)
- Ay sonunda 30’unda “8 24” (ör. 2. basamağın Kasım sekmesi) ve 1’inde “24 8” / “0 8” (kişi yeni ayda başka basamakta: 3. basamağın Aralık sekmesi) yazılıysa 1’indeki parça önceki günün nöbetinin devamıdır: taraf yerleşiminde ayrı nöbet, ayrı blok ya da karşıya geçiş sayılmaz. Nöbet ve blok 30’una (başladığı yere) yazılır; yeni ayda bloklar ve taraf 1’i sabah 08:00’den başlayan nöbetlerle hesaplanır. Saatler birim ayarına göre iki aya bölünür (16 + 8).
- Eskiden kaydedilmiş böyle parçalar güncellemeden sonraki ilk açılışta temizlenir.

## 91. Birim / hastane değiştirme (4.63.0)
Çok birimli kurulumda bir kişi hesabını kaybetmeden başka birime ya da başka hastaneye geçer. Bir e-posta her zaman tek birimde kayıtlıdır; geçiş boyunca kişi hiçbir an hesapsız kalmaz.
- **Kişi isterse:** Hesabım › **Birim değiştir**. Yeni birimin yöneticisinden aldığı davet bağlantısını (QR’ın bağlantısı da olur) ya da 8 harfli **birim kodunu** yapıştırır, “Birimi bul” ile hedefi ve neyin taşınıp neyin taşınmayacağını görür, isteği gönderir. Onaylanana kadar şimdiki birimini her zamanki gibi kullanır. Aynı anda tek istek bekler (yenisi eskisinin yerine geçer); 30 gün yanıtlanmayan istek düşer.
- **Yeni birimin yöneticisi:** Yönetim › Kullanıcılar’da “Başka birimden geçmek isteyenler” kartı (onay bekleyen sayısına eklenir). Onaylarken unvan, birim ve yetki seçilir; reddederken yazılan gerekçe kişiye gösterilir. Birim kodu aynı sayfada “Kopyala” ile paylaşılır. Birim kayda kapalıysa yalnız kod yetmez, davet bağlantısı gerekir; kişiye özel davet yalnız o e-postayla kullanılır.
- **Taşınanlar:** ad, e-posta, şifre (Google girişi), telefon/dahili, fotoğraf, bildirim/e-posta tercihleri, görünüm ayarları, ücret ayarları ve kişisel abonelik (ödemeler dahil). **Taşınmayanlar:** eski birimin nöbetleri, mesajları, bildirimleri, cihaz/parmak izi kayıtları; açık değişim/devir teklifleri, ilanları ve gönüllülükleri kapanır.
- **Eski birimde:** kişi “Ayrılanlar” sekmesinde “Ayrıldı → yeni birim · tarih” olarak arşivde kalır; geçmiş nöbetlerde adı görünür, kişisel bilgileri (e-posta, telefon, şifre, fotoğraf) silinir. Eski oturumları kapanır; giriş ekranı kişiye hesabının taşındığını söyler. Eski birimin yöneticisine bilgi gider.
- **Yeni birim belli değilse:** yönetici kişiyi silmek yerine kullanıcı menüsünden **“Birimden çıkar (hesabı korunur)”** seçer. Kişi “birim bekliyor” durumuna geçer: giriş yapınca yalnız sade bir ekran görür (birim içeriği kapalı), oradan yeni birimine istek gönderir, şifresini değiştirir, verilerini indirir ya da hesabını siler. 180 gün içinde bir birime geçmezse hesap silinir (14 gün önce e-postayla uyarılır). Yönetici bu arada “Birime geri al” diyebilir.
- **Korumalar:** birimin tek yöneticisi ayrılamaz (önce başka yönetici atanır); hedef birimde aynı adla bir hesap varsa onay olmaz (nöbetler ada göre eşleştiği için); dondurulmuş birime geçilmez. Bir aşama yarıda kalırsa iki taraf da eski haline döner.
- **Sistem yöneticisi:** Sistem paneli › **Birim geçişleri**: e-posta + hedef birim kodu ile kişiyi doğrudan taşır; son geçişler listelenir.
- Tek birimli (MySQL) kurulumda bu özellik görünmez.

## 92. Yetkiler (sistem yöneticisi), hasta listesinde yatak numarası, hesap güvenliği (4.64.0)
**Hasta listesi (KVKK):** Google E-Tablolardan gelen “Yalnızca görüntülenen tablo”larda hasta adının yerine artık **yatak numarası** yazılır (Ayşe Yılmaz → **Yatak 12**). Tabloda “Yatak” (ya da “Yatak No”) sütunu varsa o satırdaki numara, yoksa satır sırası (Yatak 1, Yatak 2…) kullanılır. Ad, dosya sunucuya kaydedilmeden önce değiştirilir; uygulamada ve indirilen dosyada hiç bulunmaz. Yeni eklenen tablolarda varsayılan budur. Önceden eklenmiş tablolar eski ayarında (Ayşe Y.) kalır: tablonun yanındaki **Değiştir** › Biçim › “Yatak numarası” seçilirse liste yeniden işlenir ve eski sürümler silinir.

**Yetkiler (Sistem paneli › Yetkiler):** Sistem yöneticisi birim yöneticilerinin, yayıncıların (sorumlular) ve üyelerin her bölümdeki yetkisini ayarlar: Kapalı / Kullanır / Yönetir.
- **Kapsam:** önce **Tüm birimler** (genel varsayılan), gerekirse **hastane geneli**, sonra **tek birim**, en son **kişiye özel**. Özel olan genelin üstündedir. “Üst ayara uy” bir üstteki değeri kullanır; hiçbir kayıt yoksa eski davranış sürer (yönetici ve yayıncı Yönetir, üye Kullanır).
- **Tavan:** Birim yöneticisinin tanımladığı roller ve yayıncılar, sistem yöneticisinin yayıncılara izin verdiği düzeyi aşamaz (yayıncılar için ayar yoksa yöneticilere izin verilen düzey). Böylece kendisine kapatılan bir yetkiyi bir rol ya da başka hesapla dağıtamaz.
- **Yönetim yetkileri (yalnız birim yöneticisi):** Kişi yönetimi (ekleme, düzenleme, onay, şifre sıfırlama, davet, birimden çıkarma), Yetki ve rol verme (yönetici / yayıncı yapma, roller), Birim ayarları. Kapatılan işi yönetici yapamaz, sayfada neyin kapalı olduğu yazar.
- **Sorumlular:** birim seçilince yöneticiler, yayıncılar ve birim rolü verilmiş kişiler etkin yetkileriyle listelenir; **Yetkileri** ile kişiye özel ayar yapılır. Sistem yöneticisi yalnız ad, e-posta ve yetkiyi görür; birimin içeriğini görmez.
- Birim menüsünde “Yetkiler ve sorumlular”, hastane menüsünde “Yetkiler (hastane geneli)” kısayolu vardır. Her değişiklik sistem günlüğüne yazılır.

**Zamanlanmış görevler (cron):** Çok birimli kurulumda tek cron komutu tüm birimleri çalıştırır ve sunucuda sistem yöneticisince bir kez kurulur. Birim yöneticisinin kurulum listesinde ve ayarlarında artık “Zamanlanmış görevi kur” istenmez. Durumu Sistem paneli › Sistem sağlığı’nda görünür.

**Hesap güvenliği (kimse başkasının yerine geçemesin):**
- Yönetici başka bir yöneticinin şifresini sıfırlayamaz, e-postasını değiştiremez (kişi “Şifremi unuttum” ya da Hesabım’ı kullanır). Birime giren sistem yöneticisi kimsenin şifresini sıfırlamaz, e-postasını değiştirmez.
- E-posta gönderimi ayarlıysa yöneticinin oluşturduğu geçici şifre yalnız kişinin e-postasına gider, yöneticiye gösterilmez (yönetici kişinin hesabına ve sohbetlerine giremez).
- Yönetici bir kişinin e-postasını değiştirince eski adrese bilgi gider ve eski adrese gönderilmiş şifre sıfırlama bağlantıları geçersiz olur.
- Parmak izi / Face ID eklemek için son 15 dakikada giriş yapmış olmak ya da şifreyi girmek gerekir (açık kalmış bir oturuma başkası kendi parmak izini ekleyemez). Şifre “Şifremi unuttum” ile ya da yönetici tarafından sıfırlanınca o hesabın parmak izi girişleri kapanır.
- E-postayla gönderilen kişiye özel davet yalnız o adresle kullanılır.
- Google hesabıyla bağlanmış bir hesaba, aynı e-postayı taşıyan başka bir Google hesabıyla girilemez.
- Sistem yöneticisinin sunucu dışı yedeğinde mesaj metinleri ve mesaj önizlemeleri yoktur (kişiler, gruplar ve diğer veriler vardır).
- İçerik ekleme yetkisi “Kullanır” ya da “Kapalı” olan yayıncı, başkalarının onay bekleyen içeriklerini ve eklerini göremez.

## 93. Varsayılan açık tema, gece / gündüz düğmesi ve kalan güvenlik düzeltmeleri (4.65.0)
**Tema:**
- Varsayılan tema artık **açık (gündüz)**. Telefonun sistemi koyu olsa da, tema seçimi yapmamış herkes açık temayla açar.
- Daha önce tema seçmiş olanlara dokunulmaz: koyu ya da açık seçen seçimini korur; Hesabım › Görünüm’de **Otomatik** seçen cihazının temasını izlemeye devam eder.
- Koyu temadaki kişiye her cihazda bir kez küçük bir bilgi çıkar: “Koyu temadasınız. Gündüz (açık) temaya yukarıdaki ☀ düğmesiyle geçebilirsiniz.” Bilgideki **Açık tema** ile tek dokunuşta geçilir; seçimi kendiliğinden değiştirilmez.
- **Gece / gündüz düğmesi** artık telefonda da üst çubukta, profil resminin yanındadır. Diğer üst çubuk düğmeleri gibi **Ana sayfa düzeni**nden kaldırılıp eklenebilir. Birim yöneticisi kendi biriminde Ayarlar › Genel › Herkes için ana sayfa’dan, sistem yöneticisi tüm birimler (Tüm birimlerin ayarları) ya da hastane için “Ana sayfa düzeni” grubundan ayarlar. “Sade” hazır düzeninde gizlidir.

**Güvenlik:**
- **Kayıtta e-posta doğrulaması:** E-posta gönderimi ayarlıysa, kişiye özel davet dışındaki kayıtlar e-postaya gelen bağlantı açılınca geçerli olur. Başkasının e-postasıyla hesap açılamaz. Bağlantı 48 saat geçerlidir; süresi geçince giriş denemesinde yenisi gönderilir. Doğrulanmayan kayıtlar 7 gün sonra silinir. Yönetim › Kullanıcılar’da “E-posta doğrulanmadı” etiketiyle görünür.
- **E-posta değişikliği:** Kişi Hesabım’dan e-postasını değiştirince yeni adrese doğrulama bağlantısı gider; değişiklik bağlantı açılınca geçerli olur, eski adrese bilgi gider.
- **Yöneticinin verdiği şifre (KVKK):** E-posta gönderimi yokken yönetici geçici şifreyi görmek zorundadır. Bu şifreyle açılan hesapta kişinin **eski mesajları gizlenir** (yönetici kişinin hesabına girse bile sohbetlerini okuyamaz); yeni mesajlar görünür. Kişi “Şifremi unuttum” ile kendi e-postasından şifre alınca eski mesajları geri gelir. Yönetici bir kişinin e-postasını değiştirdiğinde de aynı koruma uygulanır.
- **QR ile bilgisayarda giriş:** Bilgisayar telefonla aynı ağda görünmüyorsa (ör. biri uzaktan bağlantı gönderip “şu sayıyı seç” dediyse) kişi “bilgisayar şu an önümde” kutusunu ayrıca işaretlemeden giriş onaylanmaz.
- **Hastane yemek listesi:** Sahipsiz ortak listeyi ilk kez yalnız bir birim yöneticisi yükleyip üstlenir; bir yayıncı listeyi kapıp diğer birimleri dışarıda bırakamaz.
- **Mesaj dosyaları:** Silinen mesajın ya da kişinin temizlediği / çöp kutusuna taşınan sohbet geçmişinin dosyası artık bağlantıyla da açılmaz.

## 94. PRO rozeti ve sistem yöneticisinin genel ayarları (4.66.0)
**PRO rozeti:** Pro olan kişi (kendi ödediği, kişiye ya da birime verilen; ek süre dahil), kendi ekranında profil resminin köşesinde küçük bir **PRO** rozeti görür: grafit ve gümüş metalik bir kapsül, içinde EKG ritmi. Hesabım sayfasında “Pro üyesiniz · paket · bitiş tarihi” satırı çıkar.
- Rozet **yalnız kişinin kendisine** görünür; kişi kartı, mesajlar, listeler ve yönetici ekranlarında hiç yoktur.
- 4.66.1’den beri: kişiye ya da birime Pro verildiğinde (ödenmiş ya da sistem yöneticisinin ücretsiz tanımladığı) o kişiler de, birim yöneticisi ve sorumlular dahil, kendi ekranlarında PRO görür. Herkes yalnız kendi rozetini görür. Yalnız deneme sürümündekiler ve yalnız yönetici olduğu için ücretsiz kullananlar (kendisine ya da birimine Pro verilmemişse) PRO sayılmaz.
- **Sistem paneli › Abonelik ve ödeme › PRO rozeti:** rozeti aç / kapat, boyut (%30–120; varsayılan %50), nerede görüneceği (profil köşesi, ana sayfa selamlaması, bilgisayarda menüdeki ad, Hesabım), kendi görselinizi yükleme (PNG, WebP, JPG ya da SVG; en fazla 300 KB; SVG’de betik kabul edilmez). Canlı önizleme açık ve koyu zeminde görünür. **Tümünü varsayılana döndür** her zaman ilk tasarıma döner.

**Genel ayarlar artık sistem yöneticisinde:** “Tüm birimlerin ayarları” (ya da hastane ayarları) şablonunda şu gruplar eklendi; uygulanınca tüm birimlere yazılır, istenirse kilitlenir:
- **Logo ve marka:** açık / koyu logo, uygulama simgesi, e-posta logosu, logo boyutu. Görsel dosyaları da birimlere kopyalanır.
- **Sesli / görüntülü arama:** aramalar açık mı, TURN sunucusu.
- **Çevrimiçi görünürlük:** yönetimde açık sayfanın görünmesi.
- **Resmî liste şablonu:** liste logosu da artık dahildir.
- Şablonda e-posta tasarımı ve istek seçenekleri de düzenlenebilir hale geldi (önceden yalnız birimde değişiyordu).
- **Sitenin adresi:** Sistem paneli › Site ve yedek › Sitenin adresi. E-posta, QR kod ve davet bağlantıları bu adresle başlar. Elle girilen adresi ilk birimin yöneticisi kendiliğinden değiştirmez.

**Birim yöneticisi ne yapabilir:** Her birim yöneticisi kendi biriminin logosunu, adını ve birim ayarlarını değiştirebilir; bunlar yalnız o birimi etkiler. Sistem yöneticisi bir grubu kilitlerse birim yöneticisi o ayarı değiştiremez. İlk birimin yöneticisinin diğerlerinden farkı yalnız kurulumla ilgilidir (sistem yöneticisi hesabını ilk kez açmak ve sitenin adresini kendiliğinden kaydetmek); güncelleme, sistem sağlığı, yasal metinler, modüller, yetkiler, abonelik, sunucu dışı yedek ve zamanlanmış görevler çok birimli kurulumda yalnız sistem yöneticisindedir.

## 95. Haftalık yemek listesi PDF’i (4.66.2)
Yemek listesi yüklemede, KAHVALTI / ÖĞLE / AKŞAM sütunları olan aylık tabloların yanında **haftalık, tek öğünlük menüler** de okunur: her gün bir satır, solda gün (“30 · Pazartesi · Kasım” — numara, gün adı ve ay ayrı satırlarda olabilir), sağda yemekler yan yana kutularda. Yıl başlıktan alınır (“30 Kasım – 6 Aralık 2026”); ay ya da yıl dönümü (31 Aralık → 1 Ocak) doğru sayılır. İki satıra bölünmüş yemek adı (“Soslu Hamburger Köfte + Patates Püresi”) tek yemek olur. Başlıkta öğün yazmıyorsa yemekler **Öğle yemeği** olarak okunur; önizlemede kaydetmeden önce düzeltilebilir.

## 96. Fotoğraflar asıl kalitesiyle (4.66.3)
- **Mesajla gönderilen fotoğraf** artık telefonda küçültülmez ya da yeniden sıkıştırılmaz; çekildiği kalitede gider (liste, belge, reçete fotoğrafı okunabilir kalır). Yalnız 25 MB’ı aşan bir fotoğraf sığacak kadar küçültülür. Grup fotoğrafı (sohbet resmi) eskisi gibi küçültülür.
- **Fotoğraftan liste okuma:** telefon fotoğrafı asıl çözünürlüğüyle okunur (12 MP fotoğraf küçültülmez; yalnız 48 MP üstü fotoğraf bellek için 5000 px’e iner). Düzleştirilen büyük tablo fotoğraftaki ayrıntısıyla (3600 px’e kadar) okunur; küçük tablo eskisi gibi büyütülür.
- Excel, PDF ve diğer dosyalar hiçbir yerde sıkıştırılmaz; olduğu gibi yüklenir.

## 97. Ekran fotoğrafı uyarısı (4.66.4)
Fotoğraftan liste aracı kâğıt listeler içindir. Bilgisayar ya da telefon ekranındaki bir tablo (ör. Excel) telefonla fotoğraflanınca ekranın piksel deseni fotoğrafta dalgalı, renkli çizgiler (moiré) oluşturur; rakamlar bozulur ve liste doğru okunamaz. Uygulama artık bu tür fotoğrafı tanıyıp kırpma adımında **“Bu bir ekran fotoğrafına benziyor”** uyarısını gösterir. Uyarıdaki **Excel dosyasını yükle** düğmesi pencereyi kapatıp nöbet listesinin dosya seçicisini açar. Dosya yoksa bilgisayarda ekran görüntüsü (Windows: Win + Shift + S) alınıp o yüklenebilir. Kâğıt listede uyarı yanlışlıkla çıkarsa geçip “Tabloyu oku” denebilir. Okuma başarısız olduğunda çıkan ipuçlarına da bu öneri eklendi.

## 98. Ekrandaki Excel listesinin fotoğrafı ve buçuklu saatler (4.66.5)
Bilgisayar ekranındaki Excel listesinin telefonla çekilmiş fotoğrafı da artık okunur (uyarı yine çıkar; en doğrusu Excel dosyasının kendisini yüklemektir). Düzeltilenler:
- **Gün sütunları:** sarı (renkli) hafta sonu sütunlarının kenarı ve çift kenarlıklar sahte dar sütun sanılıyordu; birleştiriliyor. Ad sütununu ayırmak için artık en dar değil ortanca sütun genişliği ölçü alınıyor.
- **İki satırlı hücreler:** “08:00-” altında “16:30” yazan hücrede iki satır yan yana birleştirilip okunuyor. Rakam okuyucunun “:” ve “-” yazmadığı (“0800 1630”), “:” işaretinin 7, - ya da / okunduğu (“16730”, “16-30”) hâller düzeltiliyor.
- **Adlar:** yüksek satırlarda küçük yazılmış adlar boş sayılıyordu; harf boyu artık hücreye değil yazının kendisine göre ölçülüyor, zemin soldan sağa koyulaşıyorsa düzleniyor, küçük bulanık yazı tablo çizgisi sanılıp silinmiyor. Zayıf okunan ad siyah-beyaz hâliyle bir kez daha okunuyor. Soyadı birebir tutan tek kayıtlı kişi öneriliyor.
- **Hücre kenarında kalan çizgi** (renkli sütun sınırı, kesik çizgi) yazıya yapışıp okumayı bozuyordu; ayıklanıyor.
- **Yıl** başlıkta yalnız tarih olarak yazılmışsa (“… ARALIK AYI ÇALIŞMA LİSTESİ 01.12.2026”) ayı tutan tarihten alınıyor.
- Saat aralığı yazan satır, adı okunamasa bile “Toplam” satırı sanılmıyor. Tabloda en az 3 kez kesin okunmuş, temiz yazılmış saat aralıkları kesin sayılıyor.
- Ekran fotoğrafı ölçüsü biraz duyarlılaştırıldı (tekrar ≥ 0,25).

**Buçuklu saatler** (hem fotoğrafta hem Excel / Google Sheets yüklemesinde): “08:00-16:30”, “7.30-19.30” gibi dakikalı aralıklar artık tanınır; başlangıç / bitiş saati dakikasıyla kaydedilir, süre tam saate aşağı yuvarlanır (08:00-16:30 = 8 saat; yarım saat genelde ihtiyaç ve dinlenme molasıdır). Önceden bu kodlar süresiz (0 saat) sayılıyordu. Kontrol ekranında uzun kodlar hücrede iki satır gösterilir.

## 99. Fotoğraftan liste: kendiliğinden okuma ve hız (4.66.6)
- **Okuma kendiliğinden başlar:** fotoğraf seçilince tablo kenarları otomatik bulunursa “Tabloyu oku”ya basmak gerekmez. Okuma sırasında **Vazgeç** köşe adımına döner (köşeleri düzeltip yeniden okutmak için). Kenarlar bulunamazsa köşe adımı eskisi gibi açılır.
- **Ekran fotoğrafı uyarısı okumayı durdurmaz:** sonuç ekranında “sarı hücreleri kontrol edin” bilgisi ve “Excel dosyasını yükle” bağlantısı olarak görünür. Fotoğraf kalitesi uyarıları da (bulanık, karanlık) sonuç ekranına taşınır.
- **Daha hızlı:** hücreler artık birkaç OCR okuyucusuyla aynı anda okunur (telefonun çekirdek sayısına göre her tür için 1–3), ay / yıl başlığı ayrı bir okuyucuyla satırlarla aynı anda aranır. OCR dosyaları (~9 MB) ilk okuyucu hazırlanırken bir kez indirilir, diğerleri önbellekten alır. Ekran fotoğrafı en çok 2400 px genişliğe düzleştirilir: hem daha hızlı okunur hem ekranın piksel deseni yumuşar (12 MP ekran fotoğrafında belirsiz hücre oranı belirgin azaldı).

## 100. Resmî tatiller: 2028–2030 bayramları ve fotoğraftan listede tatil günleri (4.66.7)
- **2028–2030 Ramazan ve Kurban bayramları** eklendi (önceden dini bayramlar 2027’ye kadardı; sabit resmî tatiller 2030’a kadar vardı). Güncellemede yalnız o gün listede yoksa eklenir; yöneticinin girdiği ya da düzelttiği tarihlere dokunulmaz. Tarihler Diyanet takvimine göre yayımlanan listelerden alındı; kesin tarihler açıklandığında **Ayarlar › Kurallar › Resmî tatiller ve bayramlar**’dan düzeltilebilir. Bu listede artık önümüzdeki dört yıl da görünür.
  - 2028: Ramazan 26–28 Şubat (arife 25), Kurban 5–8 Mayıs (arife 4)
  - 2029: Ramazan 14–16 Şubat (arife 13), Kurban 24–27 Nisan (arife 23)
  - 2030: Ramazan 4–6 Şubat (arife 3), Kurban 13–16 Nisan (arife 12)
- **Fotoğraftan liste kontrol ekranı:** resmî tatil ve bayram günleri hafta sonundan ayrı (kırmızımsı) renkte; gün başlığında “Tatil” ya da “Arife” yazar, üstteki açıklamada adları (ör. “9–11 Ramazan Bayramı”) görünür. İndirilen Excel’de de tatil sütunları ayrı renktedir.

## 101. NöbetMatik PRO'dan aktarım ve KY.LS.20 izin kodları (4.66.8)
NöbetMatik PRO (uzmanhemsire.com.tr) listeyi **“⇪ dupcii'ye aktar”** düğmesiyle Sağlık Bakanlığı KY.LS.20 “Sağlık Personeli Çalışma Listesi” şablonunda Excel olarak indirir ve dupcii'yi açar. Sorumlu dupcii'de **Nöbet → liste → “… için yeni sürüm” (ya da “Ay ekle”)** ile bu dosyayı seçer. Bu sürümde dosyanın tamamı doğru okunur:
- Hücrelerdeki saat aralıkları: “08:00-16:30” (8 saat, bitiş 16:30), “16:00-08:00”, “08:00-08:00”, “24:00-08:00”, “16:00-24:00”, “08:00-20:00”, “20:00-08:00” ve süt izni vardiyaları “08:00-12:00 / 13:00 / 15:00”.
- İzin kodları: **Y.İ** (yıllık), **R** (rapor), **EV** (evlilik), **Ö** (ölüm), **SÜ** (süt izni). EV, Ö ve SÜ önceden tanınmıyor, bilinmeyen vardiya sayılıyordu.
- KY.LS.20 açıklamasındaki diğer kodlar da sözlüğe eklendi: DÖ (doğum öncesi), DS (doğum sonrası), Rİ (refakat), Sİ (sendika izni), ÜS (ücretsiz izin), HY (hastaneye yatış), İG (idari görev), E (eğitim), RT (resmî tatil), SÜ1 / SÜ2.
- Birim **kendi kod sözlüğünü** tanımladıysa da bu standart izin / görev kodları tanınır (vardiyalar birimin kendi tanımıyla kalır).
- Ay ve yıl, başlıktaki “… AYI ÇALIŞMA LİSTESİ 01.MM.YYYY” tarihinden bulunur.

## 102. NöbetMatik PRO'dan doğrudan gönderim (4.66.9)
NöbetMatik PRO'da hazırlanan liste, oradaki **“⇪ dupcii'ye aktar”** düğmesiyle dosya indirmeden doğrudan dupcii'deki listeye gelir.

**Kurulum (her liste için bir kez, listenin sorumlusu):**
1. dupcii'de **Nöbet → liste → ⋯ (liste işlemleri) → NöbetMatik bağlantısı → Bağlantı oluştur.**
2. Görünen **dupcii adresi** ve **dupcii anahtarı**nı kopyalayın. Anahtar yalnız bu anda görünür; kaybederseniz “Anahtarı yenile” ile yenisi alınır (eskisi hemen geçersiz olur).
3. NöbetMatik'te **Kurum/Kural → 🔗 dupcii bağlantısı** kartında ilgili servisin (A/B/C) “dupcii adresi” ve “dupcii anahtarı” alanlarına yapıştırın.

**Gönderim:** NöbetMatik'te “⇪ dupcii'ye aktar”a basılınca liste NöbetMatik sunucusundan dupcii'ye gider ve elle “yeni sürüm” yüklemeyle aynı şekilde işlenir: listenin o ayının yeni sürümü olur, nöbetler okunur, duyuru ve e-posta aynı kurallarla çıkar. NöbetMatik ekranında sonuç mesajı görünür (ör. “Aralık 2026 listesi dupcii’ye aktarıldı: 10 kişi, 176 nöbet kaydı”). dupcii'deki bağlantı penceresinde de son gönderimin zamanı, servisi ve sonucu yazar.
- Dosyadaki ay gönderilen dönemle tutmazsa liste alınmaz; aynı dosya tekrar gelirse “değişiklik yok” denir, yeni sürüm oluşmaz.
- NöbetMatik'te “Kişi eşleşmesi için e-posta gönder” açıksa, e-postası dupcii'deki bir hesapla birebir tutan kişi listedeki adına bağlanır (adı ya da hesabı zaten bağlıysa dokunulmaz). T.C. kimlik numarası gönderilmez.
- Gönderimler bağlantıyı kuran sorumlunun adına kaydedilir; o hesap silinir ya da pasifleşirse bağlantı yeniden oluşturulmalıdır. Google E-Tablolar'a bağlı listelere ve tablolara bağlantı kurulamaz. Dondurulmuş birim gönderim kabul etmez.
- Sunucu: `.htaccess`'e “Authorization” başlığını PHP'ye aktaran bir satır eklendi (bazı sunucular bu başlığı düşürür).

**Teknik (NöbetMatik geliştiricisi için):** `POST {adres}` · `Authorization: Bearer {anahtar}` · `multipart/form-data`: `file` (.xlsx, KY.LS.20), `period` (YYYY-AA), `service`, `people` (JSON `[{"name","title","email?"}]`), `source` ("nobetmatik"). Yanıt: 200 `{"ok":true,"message":…}`; 401 anahtar geçersiz; 400 / 404 / 409 / 413 / 422 / 423 / 500 `{"ok":false,"error":…}`.

## 103. dupcii → NöbetMatik geri bildirim; tanıtım ve bildirim uyarısı bir kez (4.66.10)
**Geri bildirim (çift yön):** Bağlı listede dupcii'de **kabul edilen nöbet değişimleri ve devirler** (ekstra nöbet devri, ilan / çağrı ile yapılan devirler dahil) NöbetMatik'e hemen bildirilir; sonradan iptal edilirse iptali de gider. Böylece NöbetMatik'teki çizelge güncellenir, sonraki “dupcii'ye aktar” ile liste dupcii'ye işlenmiş hâliyle geri gelir.
- Kurulum: dupcii'de listenin **⋯ → NöbetMatik bağlantısı → Geri bildirim** bölümüne NöbetMatik'in o servis için verdiği **anahtarı** girin (adres hazır gelir: `https://uzmanhemsire.com.tr/api.php?action=ext_swap`), **Kaydet**, sonra **Deneme gönder**. Anahtar sunucuda şifreli saklanır, ekranda yalnız son 4 hanesi görünür.
- Yalnız bağlantı kurulduktan sonra karar verilen değişimler gider; her değişim bir kez bildirilir (aynı `externalId` ile kabul, sonra varsa iptal). NöbetMatik'e ulaşılamazsa zamanlanmış görev artan aralıklarla yeniden dener. Son bildirimin zamanı ve sonucu pencerede görünür.
- Güvenlik: yalnız https ve dış internetteki adreslere gönderilir (iç ağ reddedilir, yönlendirme izlenmez, adres denetlenen IP'ye sabitlenir). NöbetMatik'ten gelen listelerde kişi eşleşmesi için e-posta geliyorsa bildirimlerde de e-posta gider; gelmiyorsa yalnız ad-soyad.
- Biçim (NöbetMatik geliştiricisi için): `POST` · `Authorization: Bearer {anahtar}` · JSON `{"action":"accepted|cancelled|ping","externalId","kind":"swap|give","period":"YYYY-AA","from":{"name","email?"},"to":{"name","email?"},"fromDay","toDay|null","fromDate","toDate|null","fromCode","toCode|null","part":"all|day|night","source":"dupcii"}`. 2xx = alındı; 401/403 = anahtar geçersiz.

**Tanıtım ve bildirim uyarısı yeniden çıkmıyor:** “Hoş geldiniz” tanıtımı, koyu tema bilgisi, yönetici kurulum kutusu ve “Bildirimleriniz kapalı → Daha sonra” artık yalnız cihazda değil **hesapta** da hatırlanır. Telefonun tarayıcı belleği silinse (iPhone'da Safari bir süre kullanılmayınca siler; uygulama yeniden ana ekrana eklenince, tarayıcı verisi temizlenince) ya da başka cihazdan girilse de yeniden çıkmaz. Hesabında kayıt olmayan eski kullanıcılara (hesabı 14 günden eski) tanıtım hiç gösterilmez.

## 104. NöbetMatik'e onaylanan nöbet istekleri (4.66.11)
Geri bildirim kurulu listede, dupcii'de **onaylanan nöbet istekleri** de NöbetMatik'e gider: “Boşluk” (o gün nöbet istemiyor) ve “Yıllık izin”. Onay geri alınırsa (reddedilir, beklemeye alınır) ya da istek silinirse geri çekme bildirimi gider. İsteğin gerekçesi ve notu gönderilmez (sağlık gibi kişisel bilgi içerebilir). Yalnız geri bildirim kurulduktan sonra onaylanan istekler gider; dönemi bir listeye bağlı olmayan istekler, birimde tek bağlantı varsa ona gider.
- Biçim: `{"action":"request|request_cancelled","externalId":"dupcii-…-r123","period":"YYYY-AA","person":{"name","email?"},"day":10,"date":"YYYY-AA-GG","type":"off|leave","source":"dupcii"}`.
- NöbetMatik bir bildirimi “veri hatalı” (422) diye reddederse aynı bildirim yeniden denenmez; geçici hatalarda (429, 5xx, bağlantı) artan aralıklarla yeniden denenir.
- Silinen listenin NöbetMatik bağlantısı kendiliğinden kaldırılır.

## 105. Telefon bildirimi güncellemeden sonra kopmuyor (4.66.12)
Her güncellemeden sonra telefon bildirimi kopuyor, “Bildirimleriniz kapalı · tek dokunuşla yeniden bağlayın” uyarısı çıkıyordu. İki düzeltme:
- **Kopma önlendi:** servis çalışanı (sw.js) artık her sürümde **aynı adresle** kaydedilir; önceden adres sürümle değişiyordu (`sw.js?v=…`) ve bu iPhone'da bildirim aboneliğini düşürebiliyordu. Sürüm dosyanın içinde yazar (`SW_BUILD`); tarayıcı yeni sürümü yine kendiliğinden kurar. Paketleyici, sw.js sürümüyle uygulama sürümü farklıysa paket üretmez. Bu sürüme geçişte adres bir kez son kez değişir; bir sonraki güncellemeden itibaren kopma beklenmez.
- **Koparsa düğmesiz onarım:** bildirim bu cihazda açıktı ve izin duruyorsa abonelik sessizce yenilenir. iPhone bunu ancak bir dokunuşla yapmaya izin verdiğinden, uyarı gösterilmeden kişinin uygulamada yaptığı **ilk dokunuşta** yenilenir. Yenilenemezse uyarı yine çıkar. Kişi bildirimi kendisi kapattıysa yeniden açılmaz.

## 106. Güncellemeden sonra aydınlatma metni ve bildirim izni yeniden sorulmuyor (4.66.14)
Her sürüm güncellemesinden sonra herkese aydınlatma metni yeniden gösteriliyor, telefonlarda bildirim bağlantısı kopuyordu. Kök nedenler ve çözüm:
- **Aydınlatma metni:** metnin “sürümü” her açılışta doldurulmuş metinden hesaplanıyordu; metindeki tarih (boşsa her gün “bugün”), site adresi ya da yeni sürümle gelen taslaktaki küçük bir değişiklik bile sürümü değiştiriyor, herkes yeniden “Okudum” demek zorunda kalıyordu. Artık sürüm **saklanır** ve yalnız aydınlatma metninin içeriği yönetici tarafından gerçekten değiştirilip kaydedildiğinde yenilenir. Başka bir alanı (ör. tanıtım başlığı) kaydetmek, metni aynen yeniden kaydetmek, tarih ya da uygulama güncellemesi yeniden sordurmaz. Bu sürüme geçişte daha önce metni okumuş herkesin onayı geçerli sayılır.
- **Bildirim izni:** servis çalışanı dosyası (sw.js) her sürümde değişiyordu; tarayıcı onu her güncellemede yeniden kuruyor, iPhone bu sırada bildirim aboneliğini düşürüyordu. sw.js artık uygulama sürümüyle **değişmez**; uygulama dosyaları sürüm sürüm arka planda yenilenir. Telefonda abonelik güncellemeden etkilenmez.
- **Bir kez:** bu sürüme geçişte sw.js son kez değişir (tek yeniden kurulum). Kopmuş bir bağlantı varsa ilk dokunuşta sessizce yenilenir. Sonraki güncellemelerde ne aydınlatma metni ne bildirim izni yeniden sorulur.

## 107. “Bildirimleriniz kapalı · bağlantı kopmuş” uyarısı (4.66.15)
Bildirim izni verili ama cihazda eski sürümden kalma kayıt eksikse, kopan bağlantı kendiliğinden onarılmıyor, uyarı çıkıyordu. Artık izin verili olan ve kişinin bu cihazda kendisi kapatmadığı her durumda bağlantı izin sormadan, sessizce yeniden kurulur; ilk deneme o an başarısız olursa bir kez daha denenir, iPhone'da kişinin ilk dokunuşunda yenilenir.

## 108. Hasta listesinde ad biçimi değiştirilince karışma (4.66.16)
“Yatak numarası” seçildikten sonra “baş harfler” ya da “ad + soyadın baş harfi” seçilince listede “Y. 1.” gibi bozuk değerler çıkıyordu. Sebep: hasta adları KVKK gereği sunucuya hiç tam olarak kaydedilmez; saklanan kopyada artık “Yatak 1” yazar ve yeni biçim bu yazıya uygulanıyordu.
- Artık yeni biçim saklanan kopyadan doğru üretilemiyorsa (ör. yatak numarasından baş harflere) liste bozulmaz: önceki biçim görünmeye devam eder, uygulama tablonun hemen yeniden gönderilmesini ister ve yeni biçim taze veriyle (1–2 dakika) uygulanır.
- Daha sıkı biçime geçiş (ör. baş harflerden yatak numarasına) hemen uygulanır.
- Bunun için Google'daki kodun yeni sürümü (SURUM 3) gerekir: Ayarlar › Google E-Tablolar'daki kodu kopyalayıp script.google.com'daki kodun tamamıyla değiştirin ve kaydedin (bir kez). Eski kod kullanılıyorsa uygulama bunu tablonun altında belirtir; o zaman tabloda herhangi bir hücreyi değiştirip geri almak da yeter.

## 109. Hasta listesinde ad biçimi değişikliği anında uygulanır (4.66.17)
Ad biçimi (yatak numarası, baş harfler, ad + soyadın baş harfi) değiştirildiğinde artık yeni veri beklenmez; liste hemen yeni biçimle yeniden hazırlanır. Bunun için sunucudaki korumalı kopya, gösterilen biçim ne olursa olsun “ad + soyadın baş harfi” (Ayşe Nur Y.) biçiminde tutulur: tam ad yine hiçbir yerde saklanmaz, uygulamada ve indirilen dosyada yalnız seçtiğiniz biçim görünür.
- Bu sürüme geçişte eski kopyalar bir kez tablodan yenilenir (Google'daki kod yeni sürümse 1–2 dakika içinde kendiliğinden; eski kodda tabloda bir değişiklik olunca). Ondan sonra her biçim değişikliği anında uygulanır.
- Yalnız “Kısaltılmasın” seçeneği tam ad gerektirdiği için tablodan bir sonraki veriyle uygulanır.

## 110. Liste değişince blok yerleşimi kendiliğinden güncellenir (4.66.18)
Nöbet listesinde değişiklik olunca (değişim / devir, oflama, izin, listeden çıkma, yeni kişi, nöbet saatinin değişmesi) bugünden sonraki kayıtlı blok yerleşimleri artık kendiliğinden güncellenir; “artık listede nöbetçi değil / yerleştirilmedi” uyarısıyla elle düzeltme gerekmez.
- Listeden çıkan kişi yerleşimden çıkarılır.
- Onun yerine aynı taraftan, aynı saatlerde gelen kişi (değişim / devir) onun bloğuna yerleşir.
- Karşılığı olmayan yeni nöbetçi otomatik dağıtımla (gereken sayılar, en az geçen, kura) yerleşir.
- Nöbet saati değişen kişi aynı blokta yeni saatiyle kalır.
- Listede yokken çağrılan ya da “nöbete gelecek” kişi listeye girerse nöbetçi sayılır.
- Diğer kişilerin elle yapılmış yerleşimine dokunulmaz. Geçmiş günler değişmez (sayımlar korunur).
- Bugün ya da yarın yeni yerleşen kişiye bildirim gider; her değişiklik işlem günlüğüne “yerleşim kendiliğinden güncellendi” olarak yazılır. Taraf sayıları (geçişler) yeni yerleşime göre hesaplanır.

## 111. Telefon bildirimi çıkış-girişte kopmaz; listede karşılanan istekler kendiliğinden onaylanır (4.66.19)
**Çıkış yapıp yeniden girince bildirim bağlantısı artık kopmaz.** Eskiden “Çıkış yap” diyen herkesin o cihazdaki bildirimi “kişi kapattı” sayılıyordu; tekrar girince “bildirim bağlantısı kopmuş” uyarısı çıkıyor ve kişi “Bildirimleri aç”a basana kadar o telefona bildirim gitmiyordu.
- Çıkışta bağlantı yine kaldırılır (telefonu başkası kullanırsa ona sizin bildirimleriniz gitmez).
- Aynı kişi aynı cihazda yeniden girince bağlantı izin sormadan ve uyarısız kendiliğinden geri gelir.
- Aynı cihaza başka biri girerse bağlantı onun adına kendiliğinden kurulmaz.
- Kişi bildirimi o cihazda kendisi kapattıysa çıkış-girişten sonra da kapalı kalır.

**iPhone / iPad: uygulama açıkken gelen bildirim artık her zaman gösterilir.** Apple, gösterilmeyen bildirimlerden sonra telefonun bildirim aboneliğini iptal eder. Ana ekrana eklenmiş uygulama Safari olarak tanınmadığı için uygulama açıkken gelen bildirimler gösterilmiyor ve abonelik bir süre sonra düşebiliyordu. Bu sürümle telefonlar servis çalışanını bir kez yeniler (sayfa bir kez kendiliğinden yenilenebilir).

**Nöbet istekleri: listede karşılanan istek kendiliğinden onaylanır.** Ayın nöbet listesi geldiğinde, bekleyen bir boşluk ya da yıllık izin isteğinin günü listede o kişi için nöbetsiz görünüyorsa istek kendiliğinden onaylanır ve kişiye “listede karşılandığı için kendiliğinden onaylandı” bildirimi gider.
- Yalnız bekleyen istekler: sorumlunun reddettiği isteğe dokunulmaz.
- Kişi o ayın listesinde yoksa ya da liste o günü kapsamıyorsa (ör. yalnız ayın ilk yarısı yüklendiyse) istek beklemede kalır.
- O gün nöbeti olan isteğe dokunulmaz (sorumlu karar verir).
- Denetim İstekler sayfaları açılınca ve zamanlanmış görevde (5 dakikada bir) yapılır; işlem günlüğüne “Listede karşılanan istekler onaylandı” olarak yazılır.


## 112. Klinik Araçlar: Doz Hesaplama (5.0.0)
Menüde yeni bir **KLİNİK** bölümü ve ana sayfada tek bir **“Klinik Araçlar”** kartı (arama + araçlar) gelir. İlk araç **Doz Hesaplama**: tek doz (çekilecek mL, ampul, uygulama noktası, uygulama hızı), kilo bazlı günlük doz, seyreltme, pompa hızı (dozdan mL/saat ve tersi) ve infüzyon süresi. Hesaplar telefonda / tarayıcıda yapılır; hasta bilgisi ve girilen değerler sunucuya gönderilmez, saklanmaz.

**Başlangıçta kapalıdır.** Sistem yöneticisi açar: Sistem yönetimi › **Klinik** › “Tüm birimlerde aç / kapat”, ya da Birimler sekmesinde hastane / birim “Modüller” penceresi. Hastane penceresinde artık “Genele uy” seçeneği vardır. Birimde kullanım yetkisi diğer modüller gibi Yetkiler sekmesinden ve birim rollerinden ayarlanır. Ücretli üyelik kararı verilene kadar Klinik Araçlar abonelik paketine bağlı değildir.

**İlaç listesi üç düzeydedir:** Genel (tüm hastaneler), Hastane, Birim. Her kayıtta kaynağı yazar.
- **Genel** içeriği yalnız sistem yöneticisi ekler (Klinik › “Genel içerik”, ya da birime girip Klinik Araçlar'da düzey seçerek).
- **Hastane** içeriğini sistem yöneticisi ve onun seçtiği birimler (ör. eczane, eğitim birimi) ekler: Klinik › “Kim içerik ekler ve onay” › hastane seçin › birimleri işaretleyin.
- **Birim** içeriğini kimin ekleyeceği genel → hastane → birim düzeyinde seçilir: yalnız sistem yöneticisi | birim yöneticisi (varsayılan) | birim yöneticisi ve yayıncı. Özel olan geçerlidir.
- Alt düzey bir üst kaydı **kurum değişikliği** olarak değiştirebilir (ör. hastane eczanesinin hazırlaması). Kişi en yakın düzeyi görür, üst değer yanında yazar. Değişiklik kaldırılınca üst değer geri gelir.
- **Onay:** varsayılan olarak hastane ve birim eklemeleri / değişiklikleri sistem yöneticisi onaylayınca yayınlanır (Klinik › Onay bekleyen değişiklikler; önce / sonra değerleri gösterilir). Ret nedeni öneriyi gönderen birime görünür. Onay düzey bazında kapatılabilir.
- Her yayın sürüm olarak saklanır: “Değişiklik geçmişi” kim, hangi birim, ne zaman, kim onayladı gösterir.
- Kayıtta isteğe bağlı doz aralığı varsa, hesaplanan doz aralığın dışındaysa kırmızı uyarı çıkar.

**Kullanım istatistikleri (yalnız sistem yöneticisi):** Klinik › Kullanım istatistikleri. Son 7 / 30 / 90 gün ya da 1 yıl, araç bazında; tüm hastaneler → hastane → birim → kişi düzeyine inilir: açılış, hesaplama, kullanan kişi ve birim sayısı, son kullanım, günlük grafik. Yalnız “aracı açtı” ve “Hesapla'ya bastı” sayılır; girilen değerler sayılmaz. Sistem yöneticisinin birimdeki kullanımı sayılmaz.

Sonraki aşamalar: Hesaplayıcılar (skorlar), Karar Rehberi, Akademi, Kan Gazı.

## 113. Klinik Araçlar: Hesaplayıcılar (5.1.0)
Klinik Araçlar'a ikinci araç: **Hesaplayıcılar**: 86 skor ve klinik formül. Kategoriler: hemodinami, solunum / ventilatör, böbrek, asit-baz ve elektrolit, sepsis / yoğun bakım, nöroloji, sedasyon, kardiyoloji, acil, karaciğer, hematoloji, endokrin, toksikoloji, sıvı, beslenme, kadın doğum, pediatri. Örnekler: SOFA, APACHE II, NEWS2, GKS, NIHSS, eGFR (CKD-EPI 2021), MELD-Na, Wells, CURB-65, QTc, sodyum açığı, parasetamol / NAC.
- Sonuç yazarken çıkar. Renk ve yorum, ekranda görünen yuvarlanmış değere göre verilir. Formülü ve kaynağı her hesaplayıcının altında yazar.
- Değerler denetlenir: olağan dışı aralık, yanlış birim (ör. kreatinini µmol/L girmek) ve FiO₂ (% ya da 0,21–1) uyarı verir. Üre alanında Üre / BUN / mmol/L seçilir.
- Arama, kategori, hazır paketler (Şok, Solunum / ventilatör, Asit-baz / elektrolit, Sedasyon, Böbrek, Travma), favoriler ve son kullanılanlar vardır. Favoriler ve son kullanılanlar cihazda saklanır.
- Adres hesaplayıcıyı gösterir (ör. `#/klinik/hesap/sofa`). Ana sayfa kartındaki arama, eşleşen hesaplayıcıyı açar; eşleşme yoksa ilaç listesinde arar.
- Girilen değerler kaydedilmez ve gönderilmez. Dosya (klinik-hesap.js) yalnız Hesaplayıcılar ilk açıldığında yüklenir.

**Başlangıçta kapalıdır;** Doz Hesaplama gibi sistem yöneticisi açar (Klinik › “Tüm birimlerde aç / kapat” ya da Modüller). Yetkisi ayrıdır (“Hesaplayıcılar”).

**Kurum notları:** her hesaplayıcının altına genel / hastane / birim düzeyinde not eklenir (ör. “eGFR < 30 ise kontrasttan önce nefroloji”). Kim ekler, onay, sürüm geçmişi ve ret nedeni Doz Hesaplama'daki gibidir.
- Aynı düzeyde bir hesaplayıcıya tek not açılır; var olanı düzenleyin.
- Not başka hesaplayıcıya taşınamaz.
- Genel notlar Klinik › Hesaplayıcılar › “Genel notlar” penceresinden eklenir.

**İstatistik:** Hesaplayıcılarda sonucun çıkması “hesaplama” sayılır (aynı hesaplayıcı için en çok 5 saniyede bir). Klinik › Kullanım istatistikleri'nde “En çok kullanılan hesaplayıcılar” tablosu hesaplayıcı başına hesaplama ve kişi sayısını gösterir; hastane / birim süzgeci burada da geçerlidir.

**Doz Hesaplama düzeltmeleri:**
- Çok küçük değerler 0 yerine 3 anlamlı basamakla gösterilir.
- Tek dozda en çok uygulama hacmi boş bırakılırsa kas içi 3 mL, deri altı 1 mL alınır. Noktalara bölme yalnız kas içi / deri altında yapılır.
- Tek dozda kayıtlı doz aralığı da denetlenir.
- 0,1 mL'nin altındaki çekim hacmi için uyarı verilir.
- Pompa hızı 0,5 mL/saat altında uyarı, 0,1 altında kırmızı uyarı verir.

Sonraki aşamalar: Karar Rehberi, Akademi, Kan Gazı.

## 114. Klinik Araçlar: Karar Rehberi (5.2.0)
Klinik Araçlar'a üçüncü araç: **Karar Rehberi**. Kayıt türleri: **İlaç**, **Akış** (adım adım algoritma) ve **Konu**. Her kayıtta başlık, kategori, isteğe bağlı alt başlık ve özet bulunur. Kayıt şu bölümlerden oluşur; her satır bir madde olur, boş bölüm gösterilmez:
- Ne zaman
- Kaçının / kontrendikasyon (kırmızı)
- Akış adımları (numaralı)
- Uygulama ve doz
- Hazırlama
- Seyreltme
- Etkileşim / geçimsizlik
- Dikkat (sarı)
- İzlem
- Antidot

Kayıtlarda etiket, kaynak, kaynak bağlantıları (yalnız http/https, en çok 12), kanıt düzeyi ve son gözden geçirme tarihi de bulunur. İlaç kayıtlarının altında açılır bir **“Tüm ilaçlar için genel güvenlik ilkeleri”** kutusu vardır; bu ortak uyarılar kayıtlarda tek tek tekrarlanmaz.

**Arama ve kullanım**
- Ad, alt başlık, kategori ve etikette arama yapılır.
- Tür ve kategori süzgeci vardır.
- **Listem** (yıldız) ve **kişisel not** yalnız o cihazda saklanır.
- İlaç kaydından **“Doz Hesaplama'da aç”** ile o ilacın Doz Hesaplama ekranına geçilir.
- Adres kaydı gösterir (ör. `#/klinik/karar/noradrenalin`).

**Başlangıçta kapalıdır;** öteki araçlar gibi sistem yöneticisi açar. Yetkisi ayrıdır (Karar Rehberi). Telefon rehberinden bağımsızdır.

**Düzeyler ve onay** Doz Hesaplama'daki gibidir.
- **Kayıtlar** Genel / Hastane / Birim düzeyindedir. Kurum değişikliğinde alt düzey bir üst kaydı kopyalayıp değiştirir (ör. birimin hazırlama standardı). Kişi değişmiş kaydı görür; “… kaydı göster” ile üst kayıt da açılır.
- **Kurum notu** kaydın altına eklenir. Notlar düzeylere göre üst üste görünür: genel not, hastane notu, birim notu.
- **Tek kayıt kuralı:** aynı düzeyde aynı adlı ikinci kayıt ya da ikinci not açılmaz.
- **Değişmeyenler:** not başka kayda taşınamaz; kurum değişikliğinin anahtarı değişmez.

**İçe aktarma (sistem yöneticisi):** Klinik › Karar Rehberi › Genel içerik › **İçe aktar**.
- **Dosya:** JSON, kayıt dizisi ya da `{"items": [...]}`.
- **Alanlar:** `name`, `type` (ilac / akis / konu), `cat`, `sub`, `summary`, `sec` (`when`, `avoid`, `steps`, `admin`, `prep`, `dil`, `mix`, `safety`, `mon`, `antidote`; satır dizisi ya da satırlı metin), `tags`, `ref`, `refs` (`[{label, url, note}]`), `evidence`, `reviewed` (YYYY-AA-GG), isteğe bağlı `key`.
- **Eski siteden aktarma:** eski Karar Rehberi'nin 89 kaydı (68 ilaç, 21 akış) bu biçime çevrilmiş bir dosya olarak sistem yöneticisine ayrıca verilir; depoda bulunmaz. Klinik içerik olduğu gibi aktarılır; yalnız her kayıtta birebir tekrarlanan beş genel uyarı satırı (yukarıdaki genel ilkeler kutusuna taşındı) ve içeriksiz kalıp özetler atılır.
- **Sonuç:** kayıtlar genel düzeyde yayımlanır. Aynı adlı genel kayıt atlanır; “güncelle” işaretlenirse yeni sürüm olarak güncellenir. Hatalı satırlar nedeniyle listelenir.

**İstatistik:** kaydın açılması kullanım sayılır. Klinik › Kullanım istatistikleri'nde “En çok açılan rehber kayıtları” tablosu vardır.

Sonraki aşamalar: Akademi (§115), Kan Gazı.

## 115. Klinik Araçlar: Akademi (5.3.0)
Klinik Araçlar'a dördüncü araç: **Akademi**. Eğitim videoları sitede barındırılmaz; yalnız **YouTube bağlantısı** saklanır. Yapı üç katmanlıdır: **Alan** (ör. Yoğun bakım) › **Oynatma listesi** › **Video**.
- **Ana sayfa:** arama (ad, açıklama, etiket), alan süzgeci, **Listem** (yıldız), "Son açtığınız" ve "Yeni eklenenler"; her alanın altında listeler, izlenme ilerlemesiyle.
- **Liste:** numaralı videolar, ilerleme çubuğu, "Kaldığım yerden devam".
- **Video:** oynatıcı yalnız **Oynat**'a basınca yüklenir (youtube-nocookie; önce yalnız küçük resim). Kısa videolar (Shorts) dikey açılır. İzlendi, Listem, YouTube'da aç, önceki / sonraki ve "Bu listede" vardır. İzlendi ve Listem yalnız o cihazda saklanır; İzlendi'ye basmak oynayan videoyu kesmez.
- **Adresler:** `#/klinik/akademi`, `#/klinik/akademi/liste/<anahtar>`, `#/klinik/akademi/video/<anahtar>`.
- **Güvenlik ilkesi (CSP):** index.php'de `img-src`'ye `https://i.ytimg.com`, `frame-src`'ye `https://www.youtube-nocookie.com` eklendi; başka adres açılmadı.

**Başlangıçta kapalıdır;** sistem yöneticisi açar. Yetkisi ayrıdır (Akademi).

**Düzeyler ve onay** öteki araçlar gibidir: Genel / Hastane / Birim; birim önerileri sistem yöneticisi onayından sonra yayımlanır. Akademi'de **kurum değişikliği yoktur**: birim kendi alanını, listesini ya da videosunu ekler.
- **Bağlantı:** youtu.be, watch?v=, /shorts/, /embed/, /live/ ya da 11 karakterlik kimlik kabul edilir; başka adres reddedilir. /shorts/ bağlantısı kısa video olarak işaretlenir.
- **Tek kayıt kuralı:** aynı düzeyde aynı video ya da aynı anahtarlı liste / alan ikinci kez eklenmez.
- **Bağlar:** liste var olan bir alana, video var olan bir listeye bağlanır. İçinde video olan liste, içinde liste olan alan kaldırılamaz. Kaydın türü, liste ve alan anahtarı değiştirilemez.
- **Sıra:** boş bırakılırsa yeni kayıt listenin / alanın sonuna eklenir.

**İçe aktarma (sistem yöneticisi):** Klinik › Akademi › Genel içerik › **İçe aktar**.
- **Dosya:** JSON, kayıt dizisi ya da `{"items": [...]}` (en çok 2000).
- **Alanlar:** `kind` (area / list / video); area: `name`, `icon`, `desc`, `order`, isteğe bağlı `key`; list: `name`, `area` (alan anahtarı), `desc`, `order`; video: `name`, `list` (liste anahtarı), `url`, `desc`, `tags`, `order`, `date` (YYYY-AA-GG), isteğe bağlı `short`.
- Dosyadaki sıra ne olursa olsun önce alanlar, sonra listeler, sonra videolar işlenir. Aynı genel kayıt atlanır; hatalı satırlar nedeniyle listelenir.
- **Eski siteden aktarma:** eski DS Akademi'nin herkese açık içeriği (4 alan, 2 oynatma listesi, 7 video bağlantısı) bu biçime çevrilmiş bir dosya olarak sistem yöneticisine ayrıca verilir; depoda bulunmaz. Yorumlar, izleme kayıtları ve ayarlar aktarılmaz. Eski veritabanındaki Vent kursları (ders / sınav) sitede hiçbir sayfaya bağlı olmadığı için aktarılmadı.

**İstatistik:** videonun oynatılması kullanım sayılır. Klinik › Kullanım istatistikleri'nde "En çok izlenen Akademi videoları" tablosu vardır.

Sonraki aşama: hazır ilaçlar (§116), Kan Gazı.

## 116. Doz Hesaplama: hazır ilaçlar (5.4.0)
Eski sitenin ilaç hesaplayıcıları (Noradrenalin, Dopamin, Nitrogliserin, Dormicum / Midazolam, Precedex, Propofol, Morfin, Fentanil, Remifentanil, Vazopressin, Amiodaron, Regüler İnsülin, Adrenalin, Dobutamin, Heparin) Doz Hesaplama'nın genel ilaç listesine **hazır ilaç** olarak eklenir. Ayrı bir araç değildir; Doz Hesaplama'nın içindedir.
- **Hazırlama seçici (Pompa hızı):** form (ampul / hazır karışım), ampul / flakon gücü, adet ve final hacim seçilir; karışım miktarı ve son hacim forma kendiliğinden yazılır. Altında konsantrasyon ve "x mL ilaç + y mL seyreltici" görünür.
- **Final hacim kuralı:** ilacın kendi hacminden küçük final hacim seçilemez. "Seyreltmeden" yalnız seyreltilmeden kullanılabilen ilaçta (propofol, midazolam, fentanil) ve en büyük enjektör / torba hacmini aşmıyorsa sunulur. Propofolde en çok 1:4 seyreltme (≥ 2 mg/mL). Hiçbir hacme sığmayan adet reddedilir.
- **Önerilen başlangıç dozu** hedef doz alanına gelir; kayıtlı doz aralığı dışı uyarısı sürer. Sonuçta "1 mL/saat karşılığı" ve "torba / enjektör süresi" de verilir.
- **Yeni doz biçimleri:** mcg/dk, mg/dk, ünite/dk (nitrogliserin, amiodaron, vazopressin).
- **İlaç bilgi kartı** (ilaç seçilince): kritik uyarılar, etki başlangıcı / pik / süre / yarılanma / eliminasyon, hat, IV puşe, stabilite; açılır bölümler: uyumluluk, yüksek risk kontrolleri, birim güvenliği, hızlı ipuçları, hazırlama rehberi, karışım kartları (1 mL/saat karşılığı yeniden hesaplanır; kilo gerekenlerde 70 kg örneği).
- **Hesaplayıcılar** ekranında "İlaç doz hesapları" listesi vardır (aramaya da uyar); tıklanınca o ilaçla Doz Hesaplama açılır. Karar Rehberi'ndeki "Doz Hesaplama'da aç" artık aynı adlı ilacı doğrudan seçer.
- **Kurum değişikliği / düzenleme:** birim standart hazırlamasını değiştirebilir (ör. midazolam 50 mg / 50 mL); hazır seçenekler ve bilgi kartı korunur, seçici birimin standardıyla açılır.

**İçe aktarma (sistem yöneticisi):** Klinik › Doz Hesaplama › Genel içerik › **İçe aktar**. JSON: ilaç dizisi ya da `{"items": [...]}`; alanlar `name`, `group`, `stock_amount`, `stock_unit`, `stock_vol`, `mix_amount`, `mix_unit`, `mix_vol`, `dose_format`, `dose_min`, `dose_max`, `route`, `note`, `pro` (`sub`, `weight`, `dose_def`, `dose_step`, `forms[{label, premix, count, finals, def_final, neat, dil_max, strengths[{label, amount, unit, vol}]}]`, `info`, `lists`, `protocols`, `mixes`). Aynı adlı genel ilaç atlanır ya da güncellenir; hatalı satırlar nedeniyle listelenir.
- **Eski siteden aktarma:** 15 ilaç bu biçime çevrilmiş dosya olarak sistem yöneticisine ayrıca verilir; depoda bulunmaz. Aktarırken düzeltilenler: insülin varsayılan hazırlaması 50 ünite / 50 mL (1 ünite/mL; eskisi kendi protokolüyle çelişen 2 ünite/mL idi), Precedex 200 mcg / 50 mL (4 mcg/mL, KÜB), propofol seyreltmeden 500 mg / 50 mL (eskiden 100 mL'lik flakon 20–50 mL "final hacme" konabiliyordu).
- **Not:** "İnfüzyon süresi" ekranındaki ilaç miktarı alanı artık başka ilaca geçince taşınmaz (eskiden önceki ilacın değeri yeni ilacın hesabına geçebiliyordu).

Sonraki aşama: Kan Gazı (§117).

## 117. Klinik Araçlar: Kan Gazı (5.5.0)
Klinik Araçlar'da **Kan Gazı** sekmesi (modül anahtarı `kangazi`; başlangıçta kapalı, sistem yöneticisi Birimler › Modüller'den genel / hastane / birim düzeyinde açar). İçerik kaydı yoktur; yorum tarayıcıda yapılır, girilen değerler sunucuya gitmez ve kaydedilmez.
- **Girdi:** örnek tipi (arteriyel / venöz / kapiller); pH, PaCO₂, HCO₃⁻ zorunlu; isteğe bağlı BE, PaO₂, FiO₂ (% ya da kesir), sO₂, yaş, atmosfer basıncı, Na⁺, Cl⁻, K⁺, iyonize Ca²⁺, albümin, laktat, glukoz (mg/dL ya da mmol/L), üre / BUN, kan ketonu, Hb, COHb, MetHb. Olası olmayan değer (ör. pH 74) hesaba katılmaz ve belirtilir.
- **Yorum:** asidemi / alkalemi → primer bozukluk (pH normalse 7,40'ın hangi yanında olduğuna göre) → beklenen kompanzasyon (Winter; metabolik alkaloz 40 + 0,7 × ΔHCO₃; respiratuvar akut / kronik) → ek bozukluk; Henderson-Hasselbalch iç tutarlılık; anyon gap ve albüminle düzeltilmiş AG, yüksekse delta oranı; etkin ve hesaplanan osmolalite, glukoza göre düzeltilmiş Na⁺; DKA (ADA / EASD 2024 ölçütleri, şiddet), öglisemik DKA, HHS; P/F, PAO₂ ve A-a gradyanı (yalnız arteriyel); laktat, K⁺, Na⁺, Ca²⁺, glukoz, Hb, COHb, MetHb uyarıları. "Özeti kopyala" hasta kimliği içermeyen kısa özet verir.
- **Eski sistemden düzeltilenler:** etkin osmolaliteye BUN katılıyordu (etkin = 2 × Na⁺ + glukoz / 18; BUN'lu değer ayrıca "hesaplanan" diye gösterilir); delta oranı anyon gap normalken de yorumlanıyordu; DKA'da HCO₃⁻ ≤ 18 alınıyordu (ölçüt < 18); HHS eşiği güncel uzlaşıya göre etkin osmolalite > 300; pH normal ve iki değer bozukken "kompanse" demek yerine kompanzasyon kuralıyla ek bozukluk aranır; uydurma "risk puanı" kaldırıldı, yerine somut uyarılar.

**Görüntüden okuma (isteğe bağlı):** Sistem yöneticisi paneli › Klinik › Araçlar › Kan Gazı › **Görüntüden okuma**: aç / kapat, OpenAI API anahtarı (sunucuda AES-256-GCM ile şifreli durur, geri gösterilmez), model (varsayılan gpt-4.1-mini), kişi başı günlük sınır (varsayılan 30). Sunucuda cURL ve OpenSSL gerekir.
- Kullanıcı fotoğraf seçmeden önce fotoğrafta hasta adı / kimlik / protokol numarası görünmediğini onaylar. Fotoğraf tarayıcıda küçültülür (en uzun kenar 1600 px), yalnız okuma isteğinde OpenAI'a gönderilir (`store: false`); sunucuda diske yazılmaz, günlüğe konmaz. Okunan değerler alanlara yazılır ve sarıyla işaretlenir; kullanıcı düzelttiği alanın işareti kalkar.
- kPa basınçlar ve mmol/L glukoz sunucuda çevrilir; olası olmayan değerler atılır. Günlük sınır her denemede sayılır (kullanım istatistiğinde `ocr`); sınır dolunca dış servise istek gitmez.
- KVKK: sağlık verisi yurt dışına aktarımı söz konusu olduğundan açmadan önce kurumun KVKK değerlendirmesi ve aydınlatma metni gerekir; açılmazsa araç elle girişle tam çalışır.

## 118. Doz Hesaplama: doz önerileri ve Karar Rehberi bağlantısı (5.6.0)
- **Karar Rehberi → Doz Hesaplama:** "Doz Hesaplama'da aç" ilacı ad parçalarıyla bulur ("Adrenalin (Epinefrin)" → Adrenalin, "Midazolam" → Dormicum / Midazolam). Bulamazsa adla arar; tek sonuç varsa onu açar.
- **Doz önerileri:** ilaç kaydında `pro.doses` varsa Tek doz / Günlük doz ekranında "Önerilen doz" seçicisi çıkar (ör. Arrest · erişkin, Anafilaksi · pediatri (IM)). Seçilen öneri doz, birim, yol, süre ve gerekirse kendi ampulünü forma yükler. Sonuçta:
  - kilo × doz en yüksek tek dozu aşarsa uyarı ve sınır dozun hacmi;
  - en düşük tek dozun altındaysa uyarı;
  - en hızlı uygulama hızına göre en kısa süre (ör. fenitoin 50 mg/dk);
  - önerilen aralık dışı uyarısı.
- **Yeni birimler:** mEq (potasyum, bikarbonat) ve mL (lipid emülsiyon, hipertonik salin, kan ürünleri); pompa biçimleri mEq/saat, mEq/kg/saat, mL/saat, mL/kg/saat, mL/kg/dk. Tablet ilaçlarda (`pro.solid`) sonuç tablet sayısıdır.
- **İçe aktarma:** `doz-ilaclar-ice-aktar.json` artık 70 ilaç (Karar Rehberi'ndeki 68 ilacın hepsi + Precedex, Remifentanil). Doz Hesaplama › Genel içerik › İçe aktar'da **"Aynı adlı genel ilaç varsa güncelle"** işaretlenerek aktarılır; önceki 15 ilaç önerileriyle güncellenir. Ampul / flakon kurumda farklıysa kayıt kurum değişikliğiyle düzenlenir.

## 119. Doz Hesaplama: yeni renkli düzen ve yazdıkça arama (5.7.0)

- **Hesap türü sekmeleri** renkli simgelerle: Tek doz, Günlük doz, Seyreltme, Pompa hızı, İnfüzyon süresi. Telefonda yana kayar.
- **İlaç başlık kartı:** seçili ilacın adı, grubu (renkli), ampul / tablet bilgisi ve uygulama yolu. Aynı kartta **ilaç araması**: yazdıkça en çok 8 ilaç önerilir. Önce ad başı, sonra kelime başı, ad içi ve grup eşleşir; Türkçe harfler gevşek eşleşir (ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u). Ok tuşları ve Enter ile seçilir, Esc kapatır.
- **Doz önerileri kart olarak:** Erişkin / Pediatri / Diğer gruplarında; her kartta aralık, yol ve en yüksek doz. "Elle gireceğim" öneriyi bırakır. Seçili önerinin ayrıntısı kartların altında.
- **Form renkli bölümlerde:** Hesap, Hasta (kilo vurgulu), Doz, Ampul / flakon (pompada "Hazırlanan karışım"), Uygulama.
- **Sonuç:** ilk ana sonuç büyük koyu turkuaz kartta (ör. "Çekilecek hacim 2 mL"), diğerleri renkli kartlarda. Altında **Güvenlik kontrolü**: kırmızı (aşım), turuncu (dikkat), yeşil (önerinin aralığında, en yüksek tek / günlük doz aşılmadı, kayıtlı aralıkta). Telefonda hesaplayınca sonuca kayar.
- **Terim:** sitede ve hazır ilaç verisinde "şırınga" yerine **enjektör** kullanılır ("Stoktan enjektöre çekilecek hacim", "Torba / enjektör süresi", "enjektör pompası"). Güncel içe aktarma dosyalarını (`doz-ilaclar-ice-aktar.json`, `karar-rehberi-ice-aktar.json`) **"Aynı adlı … güncelle"** işaretli içe aktarın.

## 120. İlaç baş harfi kutusu ve Kan Gazı düzeltmeleri (5.7.1)

- Doz Hesaplama'daki renkli baş harf kutusu ilacın ilk iki harfini gösterir. Bu iki harf Türkçede uygunsuz bir sözcük ya da kısaltma oluşturuyorsa (ör. Amiodaron → "Am") yalnız ilk harf gösterilir ("A"). Liste klinik.js `KX_INIT_BAD` içindedir.
- **Kan Gazı fotoğrafı:** "Cihaz çıktısından oku" kutusunda iki düğme var: **Kamerayla çek** ve **Galeriden seç**. Önceden tek düğme telefonda yalnız kamerayı açıyordu.
- **Baz açığı (BE) normal aralığı** −3 … +3 mmol/L olarak gösterilir (alan ipucu ve normal değerler tablosu).
- Kullanıcıya görünen yazılarda "yapay zekâ" ifadesi geçmez; fotoğraf notu: "Fotoğraf yalnız değerleri okumak için gönderilir; sunucuda saklanmaz."

## 121. Klinik Araçlar telefonda sade düzen (5.8.0)

Telefonda (ekran 900 px ve altı) Klinik Araçlar daha az kaydırma ve daha az yazıyla kullanılır:

- **Liste ve ayrıntı ayrı ekran:** Hesaplayıcılar ve Karar Rehberi önce yalnız listeyi gösterir. Bir kayda dokununca liste gizlenir, kayıt ekranın en üstünde açılır; başta **‹ Tüm hesaplayıcılar** / **‹ Tüm kayıtlar** düğmesi listeye döndürür. Masaüstünde düzen değişmedi (liste yanda).
- **Doz Hesaplama:** ilaç seçiliyken ilaç listesi gizlenir (başka ilaç için ilaç kartındaki arama kullanılır, **Temizle** listeyi geri getirir). İlaç kartındaki **Bilgi** düğmesi ilaç bilgi kartına kaydırır. Hesap türü sekmelerinde seçili sekme ortada durur.
- **Sekmeler** (Doz Hesaplama, Hesaplayıcılar, Karar Rehberi, Akademi, Kan Gazı) sitenin genel kuralına uyar: sığmayınca alt satıra geçer, hiçbiri gizlenmez; telefonda dokunma alanı büyüdü.
- **Daha az yazı:** sayfa başlığı küçüldü; açıklama paragrafları telefonda gizlenir; alanların altındaki ipucu (normal aralık vb.) yalnız o alana dokununca görünür; **Formül ve kaynak** katlanır bölümdedir.
- **Kan Gazı:** Asit-baz grubu açık, diğer gruplar ("isteğe bağlı") kapalı gelir; dokununca açılır. Fotoğraftan okunan değer olan grup kendiliğinden açılır.
- **Alt sonuç çubuğu:** Hesaplayıcılar ve Kan Gazı'nda sonuç ekranın dışında kalınca altta renkli küçük bir çubuk sonucu gösterir (ör. "Sonuç · Respiratuvar asidoz…"); dokununca sonuca kaydırır, sonuç göründüğünde kaybolur.

## 122. Cam görünüm (5.9.0)

Sitenin görünümü yenilendi; açık ve koyu temada aynı düzen:

- **Zemin ve kartlar:** açık temada açık gri-mavi zemin üstünde yumuşak renk bulutları, kartlar yarı saydam (cam). Koyu temada gece mavisi zemin. Üst çubuk ve telefondaki alt menü arkasını bulanıklaştırır. Cihazda "saydamlığı azalt" açıksa düz yüzeyler, "hareketi azalt" açıksa kıpırtısız zemin kullanılır.
- **Vurgu rengi:** varsayılan mor → mavi geçiş (birincil düğmeler, seçili sekmeler, takvimde bugün). Görünüm ayarlarında renk paleti seçen kişide palet rengi korunur; zemin bulutları da o renge döner.
- **Ana sayfa:** tarih üstte, altında karşılama ve ikinci satırda **"2 gün sonra nöbettesin"** (Bugün / Yarın / Şu an nöbettesin). Sıradaki nöbet koyu kapsülde, yeşil canlı noktayla. Altında **aylık özet halkası**: bu ayın nöbet saati / gereken saat (Takvimim'deki aylık hesapla aynı; resmî tatil ve izin düşülür), nöbet sayısı, tamamlanan nöbetler ve fazla mesai ya da eksik saat. Halkaya dokununca Takvimim açılır. Bu ay nöbeti olmayan kişide halka görünmez.
- **Kısayollar:** yönetici "Ana sayfa düzeni" kaydetmediyse renkli büyük simgeler varsayılandır. "Standart" düzen kaydedilmişse eskisi gibi küçük düğmeler kalır.
- **Telefon alt menüsü:** seçili sekmenin simgesi renkli yuvarlak zeminde, yazılar okunaklı; sütunlar düğme sayısına göre eşit bölünür (yazı paylaşımı kapalıyken sağda boşluk kalmaz). Menü kutucuklarında da renkli simgeler.
- Tarayıcı çubuğu rengi (theme-color) yeni vurgu rengidir. Yazı tipi Inter (400–800).

  - Test: e2e-klinik, e2e-tema, e2e-prefs, e2e-anasayfa, e2e-tasarim, e2e-duzen, audit-mobil.

## 123. Cam görünüm diğer ekranlarda (5.9.1)

- **Takvimim:** sıradaki / şu anki nöbet ana sayfadaki gibi koyu kapsülde, yeşil canlı noktayla. Gün kutuları daha yuvarlak; bugün vurgu renginde çerçeveli.
- **Mesajlar:** yeni sohbet renk teması **Cam** (mor → mavi) eklendi ve varsayılan oldu. Daha önce tema seçmiş kişide seçimi korunur; Sohbet görünümü penceresinden diğer temalar seçilebilir. Koyu temada da seçili filtre tema renginde.
- **Klinik Araçlar:** Doz Hesaplama'da ana sonuç (ör. pompa hızı) mor → mavi renkli büyük kartta; diğer sonuçlar ve güvenlik kontrolü cam kartlarda. Hesaplayıcı sonucunda puan büyük yazılır, renk yine sonucun düzeyini (normal / dikkat / yüksek) gösterir. Telefondaki alt sonuç çubuğu vurgu renginde; dikkat turuncu, yüksek risk kırmızı kalır.
- **SOFA yorumu düzeltildi:** 2–6 ve 7–9 puanda yalnız aralık yazıyordu. Artık: 2–6 "organ yetmezliği var; bazale göre ≥ 2 puan artış sepsisi destekler", 7–9 "belirgin organ yetmezliği; mortalite riski artar", ≥ 10 "ağır organ yetmezliği, yüksek mortalite". Hesap değişmedi.
- **Sayfa başlıkları** daha büyük ve kalın.

  - Test: e2e-klinik, e2e-sohbet-gorunum, e2e-tema, e2e-prefs, audit-mobil.

## 124. Cam görünüm ince ayar (5.9.2)

- **Sekmeler** (Nöbet, Klinik Araçlar vb.): gri kutu yerine ayrı ayrı hap düğmeler; seçili olan koyu. Sığmayınca yine alt satıra geçer, hiçbiri gizlenmez.
- **Klinik Araçlar telefonda:** Doz Hesaplama'da dış kutu kaldırıldı; kart içinde kart görünmez, gruplar (İlaç seçin, Hasta, Doz…) tek kat kart.
- **Kısayollar:** simgeler aynı hizada (etiket bir ya da iki satır olsa da).
- **Masaüstü ana sayfa:** nöbet kartı ve aylık özet yan yana; kısayollar bir kartın içinde; ana sayfadaki tüm bölümler aynı genişlikte.
- Not: telefonda alt menüde görünen düğmeler "Ana sayfa düzeni" ayarına bağlıdır (Yönetim › Ayarlar › Genel). Gizlenen düğme alt menüde çıkmaz.

  - Test: e2e-klinik, e2e-tema, e2e-prefs, e2e-tasarim, e2e-duzen, e2e-anasayfa, audit-mobil.

## 125. Sistem yöneticisi her birimin yöneticisi (5.9.3)

- Sistem yöneticisi hesabı varken her birimin yöneticisi odur (**Sistem yönetimi › Birime gir**). Birime ayrıca yönetici eklemek **isteğe bağlıdır**.
- Yeni birim yöneticisiz kalabilir; panelde "yönetici: siz" rozeti görünür (eski "yönetici bekliyor" uyarısı kalktı).
- "Son yönetici" kuralları kalktı (yalnız sistem yöneticisi hesabı varken): birimin tek yöneticisi üyeye düşürülebilir, silinebilir, birim değiştirebilir.
- Yöneticisi olmayan birimde üyelik başvurusu ve birim geçişi e-postaları sistem yöneticisinin e-postasına gider; panelde "N üyelik onay bekliyor" rozeti çıkar. Onay: Birime gir › Kullanıcılar.
- Tek birimli (MySQL) kurulumda değişiklik yok: orada en az bir yönetici kalmalıdır.

  - Test: e2e-sa-yonetici.mjs (yeni), e2e-klinik; e2e-tasima beklentisi güncellendi (tek yönetici istek gönderebilir).

## 126. Birim sorunları, iki adımlı doğrulama, inceleme düzeltmeleri (5.9.4)

- **Birim sorunları** (modül: Birim sorunları; sistem yöneticisi Yetkiler'den kapatabilir): birimdeki herkes arıza, eksik malzeme ya da diğer sorunu bildirir. Ana sayfada küçük **Birim durumu** panosu: Arızada, Eksik malzeme, Temin bekliyor, Sorun sayıları ve en acil bildirim; **Bildir** düğmesi.
  - Bildirimde ad, tarih ve saat yazar. Yazarken benzer açık bildirim varsa **Ben de yaşadım** önerilir; aynı sorunu yaşayanlar ortak olur, adları görünür.
  - Bildiren kişi, yayıncı (sorumlu) ve yönetici: düzenler, durumu değiştirir (Arızada → Serviste, Eksik → Temin bekliyor), kapatır (**Çözüldü / Temin edildi**, isteğe bağlı not) ya da siler. Kapatanın adı "Kapatan" olarak yazılır.
  - Yayıncı ve yönetici, bildirimi başkası adına açabilir ya da sonradan **Bildiren** kişiyi değiştirebilir (sözlü iletilen sorunlar için).
  - **Birim sorunları** sayfası: Açık / Arızada / Eksik malzeme / Temin bekliyor / Sorun süzgeçleri, gün gün liste, geçmiş. **Arşiv**: kapanan bildirimler ay ay, arama, Excel.
  - Bildirimler isteğe bağlı: Birim sorunları sayfasındaki zil düğmesinden yönetici seçer. Yeni sorun **yönetici ve sorumlulara** (varsayılan), **herkese** ya da **kimseye** gider; kapanış haberi bildirene ve "Ben de" diyenlere (açılıp kapatılabilir). Herkes kendi hesabında Hesabım › Bildirimler › **Birim sorunları** satırından telefon / ekran bildirimini kapatabilir.
  - **Fotoğraf**: bildirime en çok 3 fotoğraf eklenir (**Fotoğraf çek** telefonda kamerayı açar, **Galeriden** seçilir; tarayıcıda küçültülür). Fotoğraflar sunucuda dışarıdan erişilemeyen klasörde durur, yalnız giriş yapmış birim kişileri görür; bildirim silinince ya da fotoğraf çıkarılınca dosya da silinir.
  - Hasta adı yazılmaması ve fotoğrafta hasta bilgisi görünmemesi için formda uyarı var.
- **İki adımlı doğrulama**: Hesabım › Güvenlik › İki adımlı doğrulama › Aç (Google / Microsoft Authenticator ile QR okutulur). Açıkken şifre ya da Google ile girişten sonra 6 haneli kod istenir; parmak izi / Face ID ve QR ile girişte istenmez.
  - Ayarlar › Güvenlik › **Yönetici ve sorumlularda zorunlu**: açılınca kurmamış yönetici / sorumlu bir sonraki açılışta önce kurulum ekranını görür. Telefonunu kaybeden için: Yönetim › Kullanıcılar › kişi menüsü › **İki adımlı doğrulamayı sıfırla**.
- **Duyuru bandı yayıncıya da açık**: Yönetim › **Duyuru bandı** (yönetici Ayarlar'dan da düzenleyebilir). Bitiş tarihine hızlı düğmeler: Yarın akşam, 3 gün, 1 hafta, 1 ay.
- Düzeltmeler: Hesabım › Ücretim başlığı çakışması, okuma raporu telefonda kart görünümü, abonelik kapalı birimde hata yerine bilgi, sistem paneli her sekmede doğru başlık ve Birimler sekmesinde özet (yedek kapalı / başarısız / eski uyarısı, destek, başvuru).
- Sadeleşme: menüde Nöbet ve Bölümler bölümlerinde az kullanılanlar **Daha fazla** altında; Paylaş simge düğmesi; Yönetim sekmeleri hap görünümünde.

  - Test: e2e-sorun.mjs (yeni), e2e-paylas, e2e-sekme, e2e-tema, e2e-prefs, e2e-tasarim, e2e-duzen, e2e-anasayfa, audit-mobil, e2e-klinik, e2e-sa-yonetici.

## 127. İki adımlı doğrulamayı sistem yöneticisi yönetir (5.9.5)

- **Sistem yönetimi › Site ve yedek › İki adımlı doğrulama (tüm birimler)**:
  - **Kapalı** (varsayılan, 5.9.6): kimse açamaz; daha önce açmış olanlardan da girişte kod istenmez. Hesabım ve Ayarlar'da görünmez.
  - **İsteğe bağlı**: isteyen kendi hesabında açar; birim yöneticisi zorunlu yapamaz (Ayarlar'daki anahtar kilitli).
  - **İsteğe bağlı, birim yöneticisi zorunlu yapabilir** (5.9.4 davranışı).
  - **Yönetici ve sorumlulara zorunlu**: tüm birimlerde; kurmamış olan bir sonraki açılışta önce kurar. Birim yöneticisi değiştiremez.
- Her değişiklik sistem işlem günlüğüne yazılır. Tek birimli (MySQL) kurulumda sistem yöneticisi olmadığından varsayılan davranış geçerlidir.

  - Test: e2e-tfa-sa.mjs (yeni), e2e-sorun.

## 128. İki adımlı doğrulama varsayılan kapalı (5.9.6)

- Sistem yöneticisi **Sistem yönetimi › Site ve yedek › İki adımlı doğrulama**'dan açana kadar özellik kapalıdır: Hesabım ve Ayarlar'da görünmez, girişte kod istenmez. 5.9.4/5.9.5'te kodu açmış olanlardan da sistem yöneticisi yeniden açana kadar kod istenmez (kurulumları silinmez).
- Tek birimli (MySQL) kurulumda sistem yöneticisi olmadığından özellik isteğe bağlı kalır.

## 129. Güncelleme paketi telefonda okunamıyordu (5.9.7)

- Bazı Android telefonlarda "A requested file or directory could not be found…" hatasıyla zip yüklenmiyordu: dosya seçim kutusu, dosya okunmadan temizleniyordu. Artık önce okunur.
- Telefon dosyayı yine de okuyamazsa (indirme bitmemiş, aynı adla yeniden indirilmiş ya da dosya bulutta) Türkçe açıklama çıkar: indirmenin bitmesini bekleyip Dosyalar › İndirilenler'den en son dupcii-hostinger.zip seçilir.

## 130. Birim durumu: bildirirken durum, arşiv sayacı, ana sayfada yer (5.9.8)

- **Bildir** penceresinde **Durum** seçimi: türe göre Arızada / Serviste / Çözüldü, Eksik / Temin bekliyor / Temin edildi, Bildirildi / İlgileniliyor / Çözüldü. Son seçenek kaydı doğrudan **arşive** koyar (kimseye bildirim gitmez). Takip sayfasında bir sekmedeyken (ör. Temin bekliyor) Bildir'e basınca tür ve durum o sekmeye göre hazır gelir.
- Ana sayfa panosunda 5 sayaç her zaman görünür: Arızada, Eksik malzeme, Temin bekliyor, Sorun, **Arşiv** (bu ay kapanan).
- Kart artık varsayılan olarak **kısayolların üstünde**. Hesabım › Görünüm › Ana sayfam'da (ve yöneticinin herkes için düzeninde) kartlar simgesinden **sürüklenerek** ya da oklarla taşınır; modül kartları (Birim durumu, Klinik araçlar, ilanlar…) bölümün başından / sonundan üst alana (kısayolların üstü / altı), üst kartlara ya da yan kartlara geçer.

  - Test: e2e-sorun-yer.mjs (yeni), e2e-sorun, e2e-anasayfa, e2e-duzen, e2e-prefs, e2e-tasarim, audit-mobil.

## 131. Birim durumu panosunda yer ve not; kaç bildirim görüneceği (5.9.9)

- Ana sayfa panosunda en acil bildirimler (önce arızalar) **yeri (ör. Yatak 5) rozet olarak** ve **notuyla** birlikte görünür; fazlası için "N bildirim daha" bağlantısı çıkar.
- Varsayılan **3** bildirim. Yönetici panodaki ayar düğmesinden ya da Birim sorunları sayfasındaki ayar düğmesinden 0–10 arası seçer (0 = yalnız sayaçlar). Aynı pencerede bildirimlerin kime gideceği de ayarlanır.

  - Test: e2e-sorun-yer.mjs, e2e-sorun.

## 132. Birim sorunlarında video (5.9.10)

- Bildir / Düzenle penceresinde **Galeriden video** (bildirim başına en çok 2). Video seçilir seçilmez parça parça yüklenmeye başlar (kişi formu doldururken yükleme sürer, ilerleme görünür); dosya **küçültülmez, kalitesi bozulmaz**. Bağlantı koparsa parça yeniden denenir.
- Boyut sınırını **sistem yöneticisi** belirler: Sistem yönetimi › Site ve yedek › Birim sorunları: video — Kapalı / 50 / 100 / 200 (varsayılan) / 300 / 500 MB. Sınırı aşan video seçilemez; sunucu da denetler. Tek birimli kurulumda 200 MB.
- Videolar birimin veri klasöründe (data/…/sorun) saklanır, yalnız giriş yapmış birim kişilerine parça istekleriyle oynatılır (iPhone dahil). Düzenlemede çıkarılan ve silinen bildirimin videoları diskten silinir. MP4, MOV ve WEBM kabul edilir.
- Düzeltme: fotoğraf ya da video reddedildiğinde bildirim artık yarım kaydedilmiyor; düzenlemede de reddedilen dosya önceki fotoğrafları silmiyor.
- Durumu (Serviste, Çözüldü vb.) yalnız bildiren kişi, yayıncı (modülde "Yönetir") ve yönetici değiştirir (5.9.4'ten beri böyle; değişmedi).

  - Test: e2e-sorun-video.mjs (yeni; video klasörü 5. argüman), e2e-sorun, e2e-sorun-yer.


## 133. dupcii video oynatıcı (5.9.11)

- Kartlarda video artık siyah kare değil, **videonun ilk karesi** ve süresi (ör. 0:06) olarak görünür. Cihaz ilk kareyi gösteremezse boyut yazısı kalır.
- Videoya dokununca **YouTube gibi ekranın üstünde** açılır: üstte dupcii logolu oynatıcı, altında bildirimin durumu, yeri, notu, bildireni ve "Ben de" diyenler. Birden çok video varsa altta liste çıkar.
- Oynatıcı: logolu kapak, marka renginde ilerleme çubuğu (sürükle / dokun, üstünde süre), iki kez dokun ±10 sn, hız 0,5× / 1× / 1,5× / 2×, ses, tam ekran (telefon yatay döner; iPhone'da cihazın tam ekranı), 3 sn sonra düğmeler gizlenir; klavye: boşluk, ← →, F, M.
- **Geri tuşu yalnız videoyu kapatır**; bildirim penceresi ve sayfa yerinde kalır. İkinci geri basış pencereyi kapatır. Sol üstteki ok ve Esc de videoyu kapatır.

  - Test: e2e-sorun-video (ilk kare, üstte açılma, geri tuşu, kapat düğmesi), e2e-sorun, e2e-sorun-yer. Önizleme görüntüleri: onizleme-sorun.mjs.

## 134. Birim sorunları pro sürüm ve kullanım istatistiği (5.9.12)

- **Tek liste kategoriler:** Bildir penceresinde "Arıza / alt seçenek" yerine doğrudan kategoriler: Cihaz arızası, Eksik malzeme, Bina ve tesisat, Bilgisayar ve yazıcı, Temizlik, Diğer (her birinin altında kısa açıklama). Bildirirken durum sorulmaz; isteğe bağlı **Acil** ve "Sorun zaten giderildi" (doğrudan arşiv) anahtarları var.
- **Kategori yönetimi:** Sistem yöneticisi Sistem › Site ve yedek › "Kategorileri düzenle (tüm birimler)" ile genel listeyi ekler, düzenler, sıralar, kaldırır. Birim yöneticisi Birim sorunları › Ayarlar › Kategoriler ile birime özel kategori ekler, genel olanı birimde gizler ya da adını, simgesini, rengini değiştirir, sıralar. Her kategorinin tipi (Arıza / Malzeme / Genel) durum adlarını belirler. Kaldırılan kategorinin eski bildirimleri adıyla kalır; en az bir kategori açık kalmalıdır.
- **Durumlar:** Arıza tipinde Arızada → Serviste → Parça bekleniyor → Giderilemedi → Çözüldü / İptal edildi; malzemede Eksik → Temin bekliyor → Sipariş verildi → Temin edilemedi → Temin edildi; genel tipte Bildirildi → İlgileniliyor → Dışarıdan bekleniyor → Çözülemedi → Çözüldü. Her durum değişikliğine not yazılabilir; bildirene ve doğrulayanlara haber gider.
- **Düzenleme:** bildiren, sorumlu (yayıncı) ve yönetici kategoriyi, durumu, acil işaretini, yeri, notu, fotoğraf ve videoları değiştirir, siler.
- **Tek sayfa ayrıntı:** karta dokununca bildirim kendi sayfasında açılır (#/sorun/numara): durum, yer, not, fotoğraf/video, kim bildirdi, ne zamandır açık, kimler doğruladı, durum düğmeleri ve geçmiş. Arkada ikinci bir pencere kalmaz.
- **"Ben de" yerine "Doğrula":** aynı sorunu gören dokunur; "3 kişi doğruladı" yazar.
- **Tek dokunuşla geri bildirim:** bildiren dışındaki herkes "Düzelmiş" ya da "Hâlâ var" (kapanmışta "Sorun tekrar etti") der; bildirene (tekrar ettiyse kapatana da) haber gider. Aynı kişi aynı bildirime 10 dakikada bir.
- **Geçmiş silme:** birim yöneticisi geçmiş satırlarını tek tek ya da tümünü siler; bildirimin kendisi kalır. İşlem günlüğüne yazılır.
- **Belirgin düğme:** ana sayfa panosunda kırmızı "Sorun bildir", sayfada büyük "Sorun bildir · Arıza, eksik malzeme ya da başka bir sorun" düğmesi.
- **Süzgeçler:** açık listede kategori ve durum çipleri (Acil, Yeni, İşlemde, Parça / temin, Giderilemedi); arşivde ay (Tüm aylar dahil), kategori, durum (çözülen / iptal) ve arama; ortalama çözüm süresi; Excel.
- **Kişi silinince** bildirimleri ve geçmişi adıyla kalır; yalnız hesap bağı kopar (aynı numara yeni kişiye geçse de eski kaydın sahibi olmaz).
- **Kullanım istatistiği:** Yönetim › Kullanım istatistiği (birim yöneticisi): son 7 / 30 gün, 3 ay, 1 yıl; kişi kişi kullanım süresi, bölüm açılışı, girilen gün, son giriş, en çok kullandığı bölümler; bölüm çubukları, günlük grafik, hiç girmeyen etkin kişiler, Excel. Sistem yöneticisi Sistem › Kullanım sekmesinde hastane ve birim toplamlarını, birime dokununca o birimin kişilerini görür. Yalnız bölüm adı ve süre sayılır; içerik kaydedilmez. 400 günden eski kayıtlar silinir, gizlilik metnine eklendi.

  - Test: e2e-sorun-pro (yeni), e2e-sorun, e2e-sorun-yer, e2e-sorun-video. Önizleme: onizleme-sorun.mjs.

## 135. Otomatik nöbet dağıtımı yenilendi, sorumlu gündüzü, resmî tatiller kendiliğinden (5.9.13)

- **Daha adil otomatik doldurma:** Çizelge › Otomatik doldur önce eskisi gibi gün gün yerleştirir, sonra çizelgeyi birkaç saniye boyunca iyileştirir. Otomatik yazılan nöbetler kişiler arasında devredilir, takas edilir, aynı gün gündüz ↔ gece değiştirilir, 24 saat gerekirse 08-16 / 16-08 olarak bölünür ya da birleştirilir. Aynı anda eşitlenenler:
  - herkesin çalışma saati (izinli günlere göre orantılı),
  - hafta sonu ve resmî tatil nöbeti sayısı (önceki 2 ayın hafta sonları da hesaba katılır),
  - bayram / resmî tatil nöbeti (son 12 ayda bayram tutan bu ay daha az alır),
  - gece sayısı ve nöbet aralıkları (gün aşırı / ardışık nöbet ve art arda iki hafta sonu cezalı).
- Her adımda birim kuralları (dinlenme, üst üste çalışma, iki nöbet arası en fazla boşluk) ve dağıtım seçenekleri denetlenir. Günlerin gereken kişi sayısı, istekler (izin / boşluk) ve elle yazılan hücreler hiç değişmez.
- **Zor günler:** Kurallar yüzünden kimse yazılamayan bir vardiya kalırsa, bir kişinin yakındaki nöbeti başka birine devredilip o kişi boş vardiyaya yazılır. Yine olmazsa vardiya boş kalır ve bildirilir.
- **Sorumlulara gündüz:** Çizelge ayarlarında "Sorumlulara hafta içi gündüz yaz" (varsayılan açık). Nöbet dışı işaretli sorumlulara (Sorumlular ekibi) hafta içi, resmî tatil olmayan boş günlerde gündüz kodu (ya da seçilen "Sorumlu kodu") yazılır. Bu günler gereken kişi sayısına sayılmaz. "Hesaplara dahil edilmeyen" kişilere yazılmaz.
- "Basamakları birlikte planla" ekranında da aynı iyileştirme her basamakta ayrı çalışır; karşıya geçiş nöbetlerine dokunulmaz.
- **Resmî tatiller kendiliğinden:** Her yılın tatilleri bir kez hesaplanıp eklenir. Sabit günler kanundaki gibidir; Ramazan ve Kurban bayramları Diyanet'in kullandığı hilal ölçütüyle (Uluslararası Hicri Takvim Kongresi, İstanbul 2016) hesaplanır, arifeler yarım gün olarak eklenir. 2017–2030 arasında Diyanet tarihleriyle bire bir aynı çıktığı denetlendi. Yönetim › Ayarlar › Nöbet › Resmî tatiller'de düzeltilebilir; düzeltmeniz korunur. Önceden kayıtlı yıllara dokunulmaz.

  - Test: e2e-dagitim.mjs (yeni), e2e-plan, e2e-aralik, e2e-resmi (sorumlu gündüzü), e2e-blokplan.

## 136. Sistem sağlığında DKIM denetimi (5.9.14)

- Hostinger yeni alan adlarında DKIM kaydını `hostingermail-a`, `hostingermail-b`, `hostingermail-c` adlarıyla açıyor. Sistem sağlığı yalnız eski adlara (hostingermail1/2/3) baktığından kayıt varken "DKIM kaydı bulunamadı" uyarısı çıkıyordu; artık yeni adlar da denetleniyor.
- Anahtarı boş olan yedek kayıtlar (`p=` boş) geçerli DKIM sayılmaz; gerçek anahtarı olan seçici gösterilir.

## 137. Giriş ekranı metinleri ve başvuru e-postası (5.9.15)

- Giriş, kayıt ve şifre ekranlarında logonun altındaki kurum adı, marka adıyla aynıysa ("dupcii") gösterilmez; birimin kendine özel adı varsa görünmeye devam eder.
- Giriş ekranının sol panelindeki tanıtım metni güncel özelliklere göre yenilendi: otomatik ve adil nöbet çizelgesi (resmî tatiller dahil), kurallı nöbet değişimi ve eksik personel çağrısı, ekip mesajlaşması ve klinik araçlar, birim verilerinin ayrı tutulması.
- Birim açma başvurusunda kurum e-postası (saglik.gov.tr) önerisi kaldırıldı; başvuran sık kullandığı e-postayı yazar. Kurum e-postasıyla gelen başvurular inceleme ekranında yine güven işareti alır.

## 138. Birim başvurusunda sorumlu ve davet isteği (5.9.16)

**Başvuran artık birim yöneticisi olmaz.** Onaylanan başvuruda başvuran birimin **sorumlusu (yayıncı)** olarak açılır: duyuru yayımlar, nöbet çizelgesini hazırlar, değişimleri onaylar. Birim yöneticisini her zaman sistem yöneticisi atar (Sistem yönetimi › Birimler › **Yönetici ekle**). Yöneticisi olmayan birimde sistem yöneticisi zaten yönetici yetkisine sahiptir; birime girerek kişi ekleyebilir.

**Sorumlu değilim, birimimi davet edeyim.** Giriş ekranındaki "Biriminiz portalda yok mu?" kutusunda yeni bir satır var: "Sorumlu değil misiniz? **Biriminizi davet edin**". Başvuru ekranı da önce rol sorar: **Birimin sorumlusuyum** ya da **Birimde çalışıyorum**.

Çalışan ne yapar:
1. E-postasını kodla doğrular.
2. Hastanesini seçer (ya da yeni hastane yazar), birim adını, sorumlusunun adını ve isterse e-postasını ve telefonunu, kendi adını ve unvanını yazar.
3. Sorumlunun e-postası yazıldıysa ona hemen "Ekibiniz biriminizi dupcii'de açmak istiyor" e-postası gider. İçindeki bağlantı başvuru formunu hazır doldurur (hastane, birim, sorumlunun adı ve e-postası). Çalışana da aynı bağlantı verilir; **WhatsApp ile gönder** düğmesiyle sorumlusuna iletebilir.
4. Çalışana bir takip bağlantısı gelir. Bu sayfada kaç kişinin beklediğini görür, sorumluya **haftada bir hatırlatma** gönderir, sorumlunun bilgisini düzeltir ya da isteğinden vazgeçer.

Kurallar:
- Aynı hastane ve birim için ikinci kişi istek gönderirse yeni kayıt açılmaz, mevcut isteğe eklenir ("2 kişi bekliyor"). Sorumluya giden e-posta güncel sayıyı söyler (yeni kişi geldiğinde en erken 3 günde bir).
- Sorumluya isteyenlerin adı kısaltılarak gider (ör. "Selin K."); e-postaları ve telefonları gösterilmez.
- Portalı zaten kullanan birim için istek alınmaz; çalışan o birimin sorumlusundan davet ister.
- Sorumlu bağlantıyla ya da kendi başına aynı birim için başvurursa başvuru isteğe bağlanır ve isteyenlere "Sorumlunuz başvurdu" e-postası gider. Başvuru reddedilir, silinir ya da geri çekilirse istek yeniden "Sorumlu bekleniyor" olur.
- Başvuru onaylanınca isteyenler birime **üye** olarak eklenir ve giriş bilgileri e-postayla gider (e-posta ayarı yoksa onay penceresinde geçici şifreleri bir kez görünür).
- Sistem yönetimi › Başvurular › **Davet istekleri** sekmesinde bekleyen istekler, isteyenlerin iletişim bilgileri ve sorumlu bilgisi görünür. Buradan sorumlunun e-postasını ekleyebilir (davet hemen gider), hatırlatma gönderebilir, isteği kapatabilir ya da silebilirsiniz.
- Saklama: 180 gün içinde sorumlusu başvurmayan istekler, sonuçlanan ya da kapatılan istekler ise 30 gün sonra kişi bilgileriyle birlikte silinir.

## 139. Sorumlu ekibini davet eder ve üyelik onaylar (5.9.17)

Birimin sorumlusu (yayıncı) artık birim yöneticisi beklemeden ekibini kurabilir. Ana sayfasında **Ekibiniz** kartı çıkar:
- **Kişiye davet:** Ad, unvan ve isteğe bağlı e-posta yazılır. Kişiye özel bağlantı oluşur (60 gün geçerli, bir kez kullanılır); e-posta yazıldıysa davet e-postayla da gider, bağlantı WhatsApp'tan da gönderilebilir.
- **QR ile kayıt** ve **Listeden davet et:** Yöneticinin Kullanıcılar sayfasındaki aynı araçlar.
- **Üyelik başvuruları:** Bekleyen kayıtlar kartta listelenir; **Onayla** deyince kişiye "Üyeliğiniz onaylandı" e-postası gider, **Reddet** deyince bekleyen kayıt silinir (kişi isterse yeniden kayıt olur). Yeni başvuru sorumluya da bildirilir.

Sınırlar: sorumlu yalnız **üye** ekler. Kullanıcılar sayfasına giremez, kimseye yetki ya da rol veremez, var olan hesapları düzenleyemez veya silemez; bunlar birim yöneticisinindir. Birim yöneticisini sistem yöneticisi atar.

## 140. E-Tablolar'a bağlı listede NöbetMatik bağlantısı (5.12.3)

Google E-Tablolar'a bağlı nöbet listelerinde de listenin ⋯ menüsünde **NöbetMatik bağlantısı** çıkar. Kurulumu diğer listelerle aynıdır: bağlantıyı oluşturun, adresi ve anahtarı NöbetMatik'teki servise girin.

- **Göndermediğiniz sürece hiçbir şey değişmez:** Bağlantı kurmak listeyi etkilemez, bütün aylar tablodan gelmeye devam eder. Geri bildirim (kabul edilen değişimler ve onaylanan istekler) hemen kullanılabilir.
- **Bir ayı NöbetMatik'ten gönderince** o ay NöbetMatik'ten gelir. Tablodaki aynı ay kullanılmaz ve sekmesi gösterilmez; diğer aylar tablodan güncellenir.
- Listenin üstünde ayların nereden geldiği yazar (**NöbetMatik** / **E-Tablolar**).
- **Geri dönüş:** Ayı açıp **Bu ayı E-Tablolar'dan al** deyin. NöbetMatik'ten gelen dosya kalkar, ay tablodan yeniden okunur.
- Liste E-Tablolar'dan ayrılırsa hem tablodan hem NöbetMatik'ten gelen aylar listede kalır.

**Uygulamalar arası geçiş (telefon):** Ana ekrana eklenmiş uygulamalarda aynı geçiş adresi iki kez açılınca “Kod geçersiz, kullanılmış ya da süresi dolmuş” uyarısı çıkabiliyordu. Aynı kod artık 30 saniye içinde yinelenirse geçiş sürer; NöbetMatik'ten dönüşte eski adres yeniden açılırsa geçiş kendiliğinden yenilenir.

## 141. NöbetMatik ile ortak çalışma (5.13.0)

NöbetMatik'e bir kez ek kurulum yapılır (`NOBETMATIK-ORTAK.md`). Sonradan açılan birimler için orada kurulum gerekmez. Adres ve anahtar hesapla geçişinkiyle aynıdır.

**Liste gönderimi (sorumlu):** Listenin ⋯ menüsü › **NöbetMatik bağlantısı** › **NöbetMatik'e göndermeye başla**.
- Bu ay ve sonraki aylar her değişiklikten sonra kendiliğinden gider (aynı ay en erken dakikada bir). E-Tablolar, Excel ya da canlı tablo fark etmez; dosyanıza dokunulmaz. Kabul edilen nöbet değişimleri de giden listededir.
- Ay NöbetMatik'te salt okunurdur. NöbetMatik'ten gelen ay geri gönderilmez; dupcii'den giden ay NöbetMatik'ten kabul edilmez.
- NöbetMatik'te o ay için hazırlanmış çizelge varsa üstüne yazılmaz, size sorulur. Ay boş okunursa ya da kişi sayısı yarıdan fazla azalırsa gönderim bekler, orada son sağlam liste durur.
- Gönderimi kapatınca aylar NöbetMatik'te serbest kalır.

**NöbetMatik birimleri (sistem yöneticisi):** Sistem › Site ve yedek. İki uygulamadaki birimler karşılaştırılır; hastane ve birim adı aynı olan tek tıkla bağlanır, eksik olan karşıda tek tıkla açılır. Birimin sorumlusu orada da **sorumlu** olur (birim yöneticisi yapılmaz).
- Benzer adlar, çift kayıtlar ve başka birimde hesabı olan sorumlular kendiliğinden işlenmez; bu bölümde görünür ve sistem yöneticilerine bir kez e-posta gider.
- **Yeni birimleri otomatik bağla ve aç** (varsayılan kapalı): yalnız açıldıktan sonra eklenen, sorumlusu belli birimlerde çalışır. Zamanlanmış görev (`cron.php`) gerekir; yaklaşık 10 dakikada bir denetler.

**Aynı e-posta:** Geçişte karşıda aynı e-postayla hesap varsa şifre girmeden bağlanır. Kişi o oturumda Google ile doğrulanmışsa tek tık yeter; değilse e-postasına 6 haneli kod gider. Sorumlunun hesabı yoksa, eşlenmiş birimde aynı bilgilerle açılır.

Aydınlatma metninize, sorumluların ad ve e-postası ile listedeki ad, unvan ve nöbet bilgisinin NöbetMatik'le paylaşıldığını ekleyin.

## 142. Tek ana sayfa düzeni, birim ayarlarını kopyalama ve görünüm düzenlemeleri (5.16.0)

**Tek ana sayfa düzeni:** Bütün hastane ve birimlerde aynı düzen görünür. Güncellemeden sonraki ilk açılışta ilk birimin düzeni (bölümler, kısayollar, üst ve alt simgeler) kendiliğinden sistem şablonuna taşınır. Sistem yöneticisi buradan sürdürür: **Sistem › Ortak ayarlar › Görünüm › Ana sayfa düzeni**.
- Sade / Standart / Tam seçenekleri, sorumlulara ayrı düzen ve kişisel ana sayfa düzeni kalktı. Kişiler Hesabım › Görünüm'de yalnız temayı seçer.
- “1. nöbet listesi”, “2. nöbet listesi” gibi kısayollar her birimde o birimin kendi listesini açar.
- En çok 20 kısayol seçilebilir. **Eksik personel çağır** kısayolu doğrudan yeni çağrı penceresini açar; yetkisi olmayanda görünmez.
- Logo ve simgeleri yalnız sistem yöneticisi değiştirir.

**Bir birimin ayarlarını uygula:** Sistem › Ortak ayarlar'daki düğme ya da birim sayfasındaki **Ayarlarını diğer birimlere uygula**. Kaynak birimi, hedefi (tüm birimler, bir hastane ya da seçilen birimler) ve ayar gruplarını seçin; **Ne değişecek?** özetini gördükten sonra **Uygula** deyin. Kendi özel ayarı olan birim, siz istemedikçe değişmez. **Son kopyalamayı geri al** önceki değerleri getirir. Kişiler, listeler, bağlantılar, birim adı, logo ve e-posta sunucusu kopyalanmaz.

**Unvan:** Üye unvanını bir kez seçer. Sonra yalnız sorumlusu ya da yöneticisi, kişi kartındaki **Unvanı değiştir** ile değiştirir; üyeye bildirim gider.

**Damar & Enjeksiyon** Klinik Araçlar'dan ayrıldı; menüde kendi satırı vardır (`#/atlas`). Modüller'deki açık / kapalı durumu aynen kaldı.

**Görünüm:** Birim durumu kartında başlık ve saat tam okunur. Sorun bildirme formu genişledi, telefonda tam ekrandır. Hesabım bilgisayarda iki bölümlüdür; QR ile giriş telefonda adın hemen altındadır. “NöbetMatik'e geç” telefonda nöbet kartının altında, bilgisayarda Ana sayfa'nın altındadır.

## 143. Birim durumu kartının yazı boyutu (5.17.0)

Karttaki yazılar küçültüldü. Boyutu sistem yöneticisi ayarlar: Sistem › Ortak ayarlar › Görünüm › Ana sayfa düzeni › Birim durumu kartı (%80–%140), sonra “Tüm birimlere uygula”. Tek birimli kurulumda birim yöneticisi ayarlar.

## 144. Liste ve tablo kaydederken bildirim sorusu (5.18.0)

Yeni liste yüklerken, canlı tabloyu ya da çizelgeyi yayımlarken, E-Tablolar’da tablo eklerken, listeye bağlarken ve sekme seçimini kaydederken “Bildirim gitsin mi?” sorulur: telefon bildirimi ve e-posta ayrı ayrı açılıp kapanır. İkisi de kapalıysa kimseye haber gitmez. Ana sayfadaki otomatik duyuru ayrı bir ayardır (Nöbet ayarları › Otomatik duyuru); bu seçimden etkilenmez.

Tablo kendiliğinden eşitlenirken soru sorulmaz; Ayarlar › Bildirim › “Nöbet listesi güncellendiğinde” kapalıysa eşitleme de bildirim göndermez. Gizlenen ya da kaldırılan ay için “nöbetiniz değişti” bildirimi gitmez.
