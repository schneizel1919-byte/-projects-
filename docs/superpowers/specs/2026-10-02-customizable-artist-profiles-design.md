# Tasarım Şartnamesi: Steam Tarzı Özelleştirilebilir Sanatçı Profili

## 1. Genel Bakış
Bu sistem; platform kullanıcılarının kişisel kütüphanelerinin gizliliğini (%100 private vault) korurken, Steam profilleri benzeri yüksek düzeyde kişiselleştirilebilir bir **Sanatçı Profil Sayfası (`/profile/:id`)** sunar.

Kullanıcılar; kendi seçtikleri vitrin parçasını sergileyebilir, özel stüdyo ambiyans temasını belirleyebilir, banner/avatar yükleyebilir ve diğer kullanıcıların profil duvarına stüdyo notları/yorumlar bırakmasına imkan tanır.

---

## 2. Mimari Bileşenler & Kapsam

### 2.1 Backend Modelleri & Veri Yapısı

#### `User.js` Güncellemesi
```javascript
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  
  // Profil Alanları
  profilePicture: { type: String, default: '' },
  bannerImageUrl: { type: String, default: '' },
  bio: { type: String, default: '', maxlength: 500 },
  location: { type: String, default: '' }, // örn: "Berlin, DE"
  
  // Stüdyo Ambiyans Teması
  studioTheme: {
    type: String,
    enum: ['monochrome', 'amber', 'indigo', 'acid'],
    default: 'monochrome',
  },
  
  // Yaklaşım 1: İzinli Vitrin Parçası (Pinned Featured Track)
  featuredTrack: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Track',
    default: null,
  },
}, { timestamps: true });
```

#### Yeni Model: `ProfileComment.js` (Ziyaretçi Duvarı)
```javascript
const mongoose = require('mongoose');

const profileCommentSchema = new mongoose.Schema({
  profileUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  content: {
    type: String,
    required: true,
    maxlength: 300,
    trim: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('ProfileComment', profileCommentSchema);
```

---

### 2.2 API Uç Noktaları (Endpoints)

1. **`GET /api/users/:id/public-profile`**
   - Kullanıcının temel profil bilgilerini, `studioTheme`, `featuredTrack` (populate edilmiş parça & proje detayları) ve profil duvarı yorumlarını (`ProfileComment` populate author) döndürür.
2. **`PUT /api/users/profile`** (JWT Auth Zorunlu)
   - Profil sahibi için; `name`, `bio`, `location`, `profilePicture`, `bannerImageUrl`, `studioTheme`, `featuredTrack` alanlarını günceller.
3. **`GET /api/users/me/tracks`** (JWT Auth Zorunlu)
   - Profil düzenleme modalında vitrine parça seçebilmek için kullanıcının kütüphanesindeki tüm parçaları listeler.
4. **`POST /api/users/:id/comments`** (JWT Auth Zorunlu)
   - Bir kullanıcının profiline yeni ziyaretçi yorumu ekler.
5. **`DELETE /api/users/comments/:commentId`** (JWT Auth Zorunlu)
   - Yorumun yazarı veya profil sahibi tarafından yorumu siler.

---

### 2.3 Frontend Sayfası & Arayüz Mimarisi (`ProfilePage.jsx` & `ProfilePage.css`)

Sayfa, tam ekran stüdyo HUD düzeninde (`isFullscreenView` içinde) şu ana modüllerden oluşur:

1. **Dinamik Ambient Arkaplan:**
   - Seçilen `studioTheme`ye göre renk alan radial glow (`monochrome`, `amber`, `indigo`, `acid`).
   - Analog film grain dokusu overlay'i.
2. **Top & Bottom HUD Barlar:**
   - Üstte `[projects]` logosu ve `← Kütüphaneye Dön` bağlantısı.
   - Altta `[projects]` statüsü ve canlı `<TimeDisplay />` saati.
3. **Header & Persona Bölümü:**
   - Özel Banner görseli (veya seçilen temanın gradyanı).
   - Avatar + Sanatçı İsmi + Konum Rozeti (`📍 Berlin, DE`) + Sanatçı Bio'su.
   - Profil sahibiyse: **"Profili Düzenle"** stüdyo butonu.
4. **Steam Tarzı Vitrin Parçası (Featured Track Master Showcase):**
   - Eğer sanatçı bir vitrin parçası seçtiyse:
     - Büyük albüm kapağı, parça adı, sanatçı adı.
     - Dalga formu (waveform) animasyonu ve tek tıkla çalma butonu.
     - Ziyaretçiler için "Kütüphaneme Ekle" klonlama aksiyonu.
   - Eğer parça seçilmediyse: Profil sahibine vitrine şarkı ekleme çağrısı.
5. **Stüdyo Ziyaretçi Duvarı (Studio Guestbook):**
   - Kayıtlı kullanıcılar için hızlı stüdyo notu yazma alanı (`"Harika miks..."`).
   - Yorum listesi: Yazar adı, tarihi, mesajı ve silme aksiyonu (izinli).
6. **Canlı Profil Düzenleme Modalı (In-Place Studio Editor Modal):**
   - Resim yüklemeleri (Avatar & Banner).
   - İsim, Bio, Konum girdileri.
   - Tema Seçici (Monochrome / Amber / Indigo / Acid görsel butonları).
   - Vitrin Parçası Seçici (Kendi şarkıları arasından arama ve seçme dropdown'u).

---

## 3. Doğrulama & Test Kriterleri
- Kütüphanedeki vitrine eklenmeyen şarkıların gizli kalıp kalmadığının doğrulanması.
- Vitrin parçasının `GlobalAudioPlayer` ile kesintisiz çalabilmesi.
- Tema değiştirildiğinde profilin ambiyans ışıklarının canlı güncellenmesi.
- Yorum ekleme ve silme izinlerinin (yetkilendirme) test edilmesi.
- `npm run build` ile 0 hata derleme doğrulaması.
