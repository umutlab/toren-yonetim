# Tören Yönetim

Okullar ve kurumlar için **internetsiz** tören yönetim sistemi. Teknik görevli laptoptan
töreni yönetir; projeksiyonda yalnızca tören içeriği görünür; telefondan da kumanda edilebilir.

![Laptop kontrol paneli: solda tören akışı, ortada projeksiyon önizlemesi, sağda sıradaki öğe ve Töreni başlat düğmesi](docs/screenshots/panel.png)

<p align="center">
  <img src="docs/screenshots/kumanda.png" alt="Telefon kumandası: Başlat, Önceki, Durdur, Siyah, Sessiz, Logo ve ses ayarı" width="280">
  <br><em>Telefon kumandası — QR kodu okutup PIN girerek açılır</em>
</p>

## Ne işe yarar?

Tören sırasında görevli tek ekrandan her şeyi yönetir: geri sayım, logo, yazı kartları, konuşmacı
adları, videolar, İstiklal Marşı ve saygı duruşu sırayla akar. Projeksiyonda yalnızca seyircinin
görmesi gerekenler görünür; menüler, dosyalar ve bildirimler görünmez. İnternet gerekmez,
okulun yerel Wi-Fi'ı telefon kumandası için yeterlidir.

- **Hazır şablonlar:** 10 Kasım (09:05'te otomatik saygı duruşu), 29 Ekim, 24 Kasım, 23 Nisan,
  19 Mayıs, 30 Ağustos, 18 Mart, 15 Temmuz, Mezuniyet, Genel Etkinlik, Boş.
- **Sürükle-bırak:** mp4, mov, mp3, wav, jpg, png… Bırakılan dosyanın ses yüksekliği ölçülür ve
  otomatik dengelenir (-16 LUFS). Telefon videoları (iPhone HEVC vb.) gerekirse otomatik dönüştürülür.
- **Projeksiyon:** Sahne ikinci ekranda tam ekran açılır, imleç ve menü görünmez, geçişler yumuşaktır.
- **Fon müziği:** Konuşmada kısılır, video ve İstiklal Marşı/saygı duruşunda durur.
- **Telefon kumandası:** QR kodu okutun, PIN girin (PIN her açılışta yeniden üretilir, panelde görünür). Sonraki, Önceki, Siyah, Sessiz, Logo, ses.

## Ekran görüntüleri

**Hazır şablonla yeni tören:** milli bayramlar, anma günleri, mezuniyet ve genel etkinlik.

![Yeni tören penceresi: 10 Kasım, 29 Ekim, 24 Kasım, 23 Nisan, 19 Mayıs, 30 Ağustos, 18 Mart, 15 Temmuz, Mezuniyet, Genel Etkinlik ve Boş tören şablonları](docs/screenshots/sablonlar.jpg)

**Akışa öğe ekleme:** yazı kartı, video, ses, görsel, İstiklal Marşı, saygı duruşu, geri sayım, saat,
logo, kamera, bekleme ve siyah ekran.

![Öğe ekle menüsü](docs/screenshots/oge-ekle.jpg)

**Öğe ayarları:** akıştan bir öğe seçince sağda başlığı, alt yazısı ve geçiş ayarları açılır.

![Konuşmacı yazı kartının ayarları](docs/screenshots/oge-ayarlari.jpg)

**Medya kütüphanesi:** dosya ekleme ve fon müziği listesi.

![Medya kütüphanesi paneli](docs/screenshots/medya.jpg)

## Başlatma

**Paketlenmiş sürüm (okul laptopu):** `TorenYonetim.zip` dosyasını açın ve `Baslat.bat` dosyasına çift tıklayın.
Kurulum, yönetici hakkı ya da internet gerekmez.

**Geliştirme:** Node.js 20+ gerekir.

```bash
npm install
npm run build
```

```bash
npm start
```

Ya da `Baslat.bat`. Geliştirme modunda arayüz anında yenilensin isterseniz `npm run dev` çalıştırıp `http://localhost:5173/panel` adresini açın.

| Adres | Ne için |
|---|---|
| `http://localhost:5050/panel` | Laptop kontrol paneli |
| `http://localhost:5050/sahne` | Projeksiyon çıkışı |
| `http://<laptop-ip>:5050/kumanda` | Telefon kumandası (PIN ister) |

## Tören sırasında

| Tuş | İşlev |
|---|---|
| `Boşluk` | Sonraki öğe |
| `B` | Siyah ekran (aç/kapa) |
| `M` | Sesi kes (aç/kapa) |
| `L` | Logoya dön (aç/kapa) |
| `Esc` | Durdur |

- **Düzenleme modu:** akışı kurun, dosya bırakın, sıralayın.
- **Canlı mod:** öğe silme ve tören değiştirme kilitlenir; saatli tetikler yalnız bu modda çalışır.
  Tetik saati geçmişse otomatik başlamaz, panel size sorar.
- Sahne penceresinden çıkmak için projeksiyon ekranında `Alt + F4`.

## Sorun giderme

- **Telefon bağlanmıyor:** Telefon ve laptop aynı Wi-Fi'da olmalı. Windows Güvenlik Duvarı izin
  vermemişse `Telefon-Izni-Ac.bat` dosyasını bir kez sağ tık → *Yönetici olarak çalıştır* ile açın.
- **Sahnede “Sahneyi hazırlamak için tıklayın” yazıyor:** Sahne Baslat.bat dışında açılmış. Bir kez
  tıklayın; tarayıcı ses iznini alır.
- **Ses yok:** Windows ses çıkışının projeksiyon (HDMI) ya da hoparlör olduğunu kontrol edin.

## Paket üretme (internetli makinede)

```bash
npm run paket
```

Çıktı `paket/TorenYonetim.zip` dosyasına yazılır. İçinde taşınabilir Node.js, ffmpeg ve derlenmiş uygulama bulunur.

## Testler

```bash
npm test
```


İstiklal Marşı, siren gibi ses/video dosyaları pakete dahil değildir; kurumun kendi dosyalarını bırakması gerekir.
