# Steam Tarzı Özelleştirilebilir Sanatçı Profili Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kullanıcıların kütüphane gizliliğini koruyarak; tek bir izinli vitrin parçası (Featured Track), 4 farklı stüdyo aydınlatma teması (Theme Accents), ziyaretçi duvarı (Studio Guestbook) ve canlı profil düzenleme çekmecesi içeren Steam profili benzeri zengin bir Sanatçı Profil Sistemi oluşturmak.

**Architecture:** Mongoose modellerini (`User.js`, `ProfileComment.js`) genişletip REST API uç noktalarını hazırlayacağız; React tarafında `ProfilePage.jsx` ve `ProfilePage.css` bileşenini tam ekran HUD stüdyo düzeni, `PlayerContext` entegrasyonlu dalga formlu vitrin çaları ve canlı stüdyo modalı ile inşa edeceğiz.

**Tech Stack:** Node.js, Express, MongoDB, Mongoose, React 18, React Router v6, Axios, Vanilla CSS.

**Spec:** `docs/superpowers/specs/2026-10-02-customizable-artist-profiles-design.md`

## Global Constraints
- Sıfır emoji, sıfır kicker, saf SVG vektör ikonlar.
- Nötr stüdyo antrasit temeli (`#202226` → `#151619` → `#0e0f11`) ve tema bazlı ambient highlight glow'ları.
- Kullanıcının tüm kütüphanesi gizli kalacak; yalnızca `featuredTrack` olarak açıkça vitrine koyduğu şarkı dışarıya açık olacak.
- Sayfa tam ekran stüdyo HUD düzeninde (`isFullscreenView`) çalışacak.

## Review Focus
1. Vitrin parçası seçilmemiş veya silinmiş bir profil ziyaret edildiğinde çökmeden şık bir boş durum (empty state) göstermek.
2. Ziyaretçi yorumlarında yalnızca profil sahibinin veya yorum yazarının silme yetkisine sahip olması.
3. Vitrindeki şarkının `GlobalAudioPlayer` ile kesintisiz oynatılması ve diğer şarkılara geçerken senkronizasyonunun bozulmaması.
4. Profil resmi ve banner yüklemelerinin `/api/upload` üzerinden güvenle URL üretmesi.
5. Kullanıcı kendi profilini ziyaret ettiğinde "Profili Düzenle" butonunun çıkması, başkasının profilinde ise çıkmaması.

---

### Task 1: Backend Data Models & Endpoints for Profiles & Guestbook

**Files:**
- Modify: `models/User.js`
- Create: `models/ProfileComment.js`
- Modify: `controllers/userController.js`
- Modify: `routes/userRoutes.js`

**Interfaces:**
- Consumes: `authMiddleware`, `Project`, `Track`
- Produces: `GET /api/users/:id/public-profile`, `PUT /api/users/profile`, `GET /api/users/me/tracks`, `POST /api/users/:id/comments`, `DELETE /api/users/comments/:commentId`

- [ ] **Step 1: Update `models/User.js`**
  Add fields: `bannerImageUrl`, `bio`, `location`, `studioTheme` ('monochrome' | 'amber' | 'indigo' | 'acid'), `featuredTrack` (ObjectId ref Track).

- [ ] **Step 2: Create `models/ProfileComment.js`**
  Schema with `profileUser` (ref User), `author` (ref User), `content` (String, max 300), `timestamps`.

- [ ] **Step 3: Implement controller functions in `controllers/userController.js`**
  - `getPublicProfile(req, res)`: Fetches user, populates `featuredTrack` (with project), and fetches comments populated with `author (name, profilePicture)`.
  - `updateProfile(req, res)`: Updates `name`, `bio`, `location`, `profilePicture`, `bannerImageUrl`, `studioTheme`, `featuredTrack`.
  - `getMyTracks(req, res)`: Fetches all tracks belonging to user's projects for showcase picker.
  - `addProfileComment(req, res)`: Validates and saves comment from `req.user._id`.
  - `deleteProfileComment(req, res)`: Deletes comment if `req.user._id` is comment author OR profile owner.

- [ ] **Step 4: Register routes in `routes/userRoutes.js`**
  Connect endpoints to controller handlers with `protect` middleware.

- [ ] **Step 5: Verify backend routes**
  Verify syntax and route registrations without errors.

---

### Task 2: Frontend Routing & Navigation Links Update

**Files:**
- Modify: `client/src/App.jsx`
- Modify: `client/src/pages/HomePage.jsx`

**Interfaces:**
- Consumes: React Router `Route`, `useLocation`
- Produces: Support for `/profile/:id` and `/profile` in `isFullscreenView`

- [ ] **Step 1: Update `App.jsx`**
  - Update `isFullscreenView` check: `location.pathname === '/' || location.pathname === '/auth' || location.pathname.startsWith('/profile') || location.pathname.startsWith('/project/') || location.pathname.startsWith('/shared/')`.
  - Ensure `<Route path="/profile" element={<ProfilePage />} />` and `<Route path="/profile/:id" element={<ProfilePage />} />` are registered.

- [ ] **Step 2: Update Profile Links in `HomePage.jsx`**
  - Make `[user.name]` link in navbar point to `/profile/${user._id}`.

---

### Task 3: Profile Page Architecture, HUD Layout & Studio Themes

**Files:**
- Create: `client/src/pages/ProfilePage.css`
- Modify: `client/src/pages/ProfilePage.jsx`

**Interfaces:**
- Consumes: `AuthContext`, `api`, `TimeDisplay`
- Produces: Fullscreen responsive profile layout with dynamic ambient theme styles (`theme-monochrome`, `theme-amber`, `theme-indigo`, `theme-acid`)

- [ ] **Step 1: Write `ProfilePage.css`**
  - Define container, top/bottom HUD bars, persona header, custom banner area, avatar with studio border, and 4 theme accent glowing classes (`theme-monochrome`, `theme-amber`, `theme-indigo`, `theme-acid`).

- [ ] **Step 2: Implement profile data fetching in `ProfilePage.jsx`**
  - Read `id` from `useParams()`. If no `id` in param, use `user._id`.
  - Fetch `GET /api/users/${targetId}/public-profile`.
  - Render top bar with `[projects]` and `← Kütüphaneye Dön`.
  - Render persona header with banner, avatar, name, location, and "Profili Düzenle" button (if owner).

---

### Task 4: Featured Track Showcase Widget with Waveform & Play Trigger

**Files:**
- Modify: `client/src/pages/ProfilePage.jsx`
- Modify: `client/src/pages/ProfilePage.css`

**Interfaces:**
- Consumes: `PlayerContext` (`playTrack`, `currentTrack`, `isPlaying`, `togglePlay`), `formatUrl`
- Produces: Interactive Featured Track showcase card with animated waveform bars and play trigger

- [ ] **Step 1: Style Featured Track Showcase in `ProfilePage.css`**
  - Large album cover artwork, track title, release format, animated audio waveform bars, and play badge.

- [ ] **Step 2: Implement Featured Track JSX and playback in `ProfilePage.jsx`**
  - If `profileUser.featuredTrack` exists:
    - Display cover image, track title, artist name, and release format.
    - Wire play button to `playTrack(featuredTrack, [featuredTrack], featuredTrack.project)`.
    - Provide "Kütüphaneme Ekle" button for visitors if track belongs to another user.
  - If no featured track: Show clean placeholder with "Vitrin parçası belirlenmedi" (and "Şarkı Ekle" action for owner).

---

### Task 5: Studio Guestbook & Comments Module

**Files:**
- Modify: `client/src/pages/ProfilePage.jsx`
- Modify: `client/src/pages/ProfilePage.css`

**Interfaces:**
- Consumes: `POST /api/users/:id/comments`, `DELETE /api/users/comments/:commentId`
- Produces: Interactive comments feed on the profile with instant post and delete

- [ ] **Step 1: Style Guestbook in `ProfilePage.css`**
  - Form input, submit button, comment rows with author avatar, timestamp, message bubble, and minimalist delete button.

- [ ] **Step 2: Implement Guestbook logic in `ProfilePage.jsx`**
  - Add comment form submit handler calling `POST /api/users/${targetId}/comments`.
  - Add delete comment handler calling `DELETE /api/users/comments/${commentId}`.
  - Optimistically update comments array in state.

---

### Task 6: Live In-Place Profile Editor Modal (Profili Düzenle)

**Files:**
- Modify: `client/src/pages/ProfilePage.jsx`
- Modify: `client/src/pages/ProfilePage.css`

**Interfaces:**
- Consumes: `Modal`, `PUT /api/users/profile`, `GET /api/users/me/tracks`, `POST /api/upload`
- Produces: Live in-place editing modal for Avatar, Banner, Name, Bio, Location, Studio Theme, and Featured Track

- [ ] **Step 1: Style Profile Editor in `ProfilePage.css`**
  - Theme selector pills with ambient preview dots, file upload dropzones for avatar and banner, featured track dropdown picker.

- [ ] **Step 2: Implement Editor state and submit handler in `ProfilePage.jsx`**
  - Fetch user's available tracks from `/api/users/me/tracks` when modal opens.
  - Handle image uploads for profilePicture and bannerImageUrl.
  - Submit `PUT /api/users/profile` and immediately update `profileData` state without page reload.

---

### Task 7: Build Verification & End-to-End Testing

**Files:**
- Test all client and server files

- [ ] **Step 1: Run `npm run build`**
  - Verify client builds with 0 errors.

- [ ] **Step 2: End-to-end flow check**
  - Verify public profile loading, theme switching, featured track playback, comment submission, and profile editing.
