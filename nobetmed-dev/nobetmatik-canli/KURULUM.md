# NöbetMatik PRO: dupcii ile canlı çalışma (tek dosya)

Bu ek **uzmanhemsire.com.tr (NöbetMatik)** tarafına kurulur. dupcii tarafı 5.15.0 ile hazırdır. NöbetMatik'in sunucu kodunda ve veritabanında değişiklik yoktur.

## Kurulum
1. NöbetMatik'in `index.html` dosyasını yedekle.
2. `dupcii-canli.js` dosyasını `index.html` ile **aynı klasöre** yükle.
3. `index.html` dosyasının en sonunda, `</body>` satırının hemen üstüne ekle:
   ```html
   <script src="dupcii-canli.js?v=2"></script>
   ```
   Ana betikten sonra gelmelidir. Daha önce `?v=1` kurduysan dosyayı değiştir ve satırı `?v=2` yap. NöbetMatik'in `index.html` dosyası sonradan yenilenirse bu satır korunmalıdır.
4. Sayfayı yenile. Çizelge'de ilgili ay açıkken bir kez **⇪ dupcii'ye aktar**'a bas. Yanında **🟢 dupcii canlı** görünür.

## Nasıl çalışır
- **Liste:** Bir ay ilk kez elle aktarılır (yarım taslak ekibe gitmesin). Sonra her değişiklik kaydedilir ve birkaç saniye içinde dupcii'ye gider. Rozete basınca o ay için kapanır.
- Nöbetlerin yarıdan fazlası birden silinirse kendiliğinden gitmez; rozet uyarır.
- Ay dupcii'de elle değiştirildiyse üstüne yazılmaz; yeniden "dupcii'ye aktar" gerekir.
- **İstekler:** 20 saniyede bir sorulur ve **beklemede** görünür. Hiçbir istek ya da değişim listeye kendiliğinden eklenmez; sorumlu “Takvime işle” deyince işlenir.
- Sayfanın açık ve görünür olması gerekir. Kapalıyken gelen istekler sunucuda bekler, sayfa açılınca görünür.

## Denetim (deneme hesabı, uydurma liste)
- [ ] Bir ay aktarılıp bir hücre değiştirilince dupcii'de aynı hücre değişiyor
- [ ] `save` ve `dupcii_push` uçlarında sık istek sınırı varsa dakikada 6 gönderime izin veriyor
- [ ] `save` ucu `state.dupciiCanli` alanını saklıyor (saklamıyorsa canlı durum yalnız o cihazda hatırlanır)
- [ ] `dupcii_push`, dupcii'nin hata iletisini ve gelen dosya adını (`…_canli.xlsx`) değiştirmeden aktarıyor
- [ ] Geri çekilip yeniden onaylanan istek `…-2` ekli yeni `externalId` ile geliyor ve kabul ediliyor

Tarayıcı konsolunda `[dupcii-canli] çalışmadı, bulunamayan işlevler` yazarsa sayfadaki bir işlevin adı değişmiştir; ek kendini kapatır, NöbetMatik eskisi gibi çalışır.
