# Moongo Restoran (Windows)

Restoranların Chrome yerine kullandığı masaüstü uygulaması. İçinde Moongo paneli (`https://moongo-panel.com.tr`) açılır;
uygulama panele yalnızca iki şey ekler: bilgisayardaki yazıcıları listelemek ve fişi seçilen yazıcıdan pencere açmadan basmak.

## Restoranda kurulum
1. `Moongo-Restoran-Setup-<sürüm>.exe` dosyasını çalıştırın. İmzasız olduğu için Windows "tanınmayan uygulama" derse
   **Ek bilgi → Yine de çalıştır**.
2. Uygulamada panele giriş yapın, sol menüden **Fiş yazdırma**:
   - fiş yazıcısını ve kâğıt genişliğini (80 / 58 mm) seçin,
   - otomatik yazdırmayı açıp platformları işaretleyin,
   - **Test fişi yazdır** ile deneyin, **Kaydet**.
3. Kâğıdın her fişten sonra kesilmesi için yazıcı sürücüsünde "kes / cut" seçeneğini açın.

Pencere kapatılınca uygulama saatin yanındaki simgeye küçülür ve yazdırmaya devam eder. Tamamen kapatmak için simgeye
sağ tıklayıp **Çıkış**. Uygulama Windows açılınca kendiliğinden başlar (simge menüsünden kapatılabilir).

## Geliştirme
```bash
npm install
npm start                       # canlı paneli açar
MOONGO_PANEL_URL=http://localhost:5173 npm start   # yerel panel
npm run dist:win                # dist/Moongo-Restoran-Setup-<sürüm>.exe
```

## Güncelleme
Uygulama açılışta ve 6 saatte bir `https://moongo-panel.com.tr/desktop/latest.yml` dosyasına bakar. Yeni sürüm için
`package.json` sürümünü artırın, `npm run dist:win` çalıştırın ve `dist/` altındaki `latest.yml`, `.exe` ve `.blockmap`
dosyalarını bu adrese koyun. Adreste dosya yoksa uygulama sessizce mevcut sürümle devam eder.
