# Hướng dẫn cấu hình Google Sign-In & Đồng bộ Google Drive AppData (Web & Android)

Money Tracker lưu dữ liệu đồng bộ xuyên thiết bị trực tiếp trong **thư mục ẩn `appDataFolder` của Google Drive riêng của từng người dùng** (`money-tracker-vault.json`) — **không cần thuê server hay database riêng**.

- **Web:** Google Identity Services (OAuth 2.0 với scope `openid email profile https://www.googleapis.com/auth/drive.appdata`).
- **Android APK (Capacitor):**
  - Xác thực: Jetpack **Credential Manager** (`GetSignInWithGoogleOption`) + fallback **Android System Account Picker** (`AccountManager`).
  - Quyền đồng bộ Drive: Play Services **`Identity.getAuthorizationClient`** với scope `https://www.googleapis.com/auth/drive.appdata`.

---

## Các bước bật Google Sign-In + Đồng bộ Google Drive (mất ~3 phút)

### Bước 1: Tạo dự án & Bật Google Drive API
1. Vào [Google Cloud Console](https://console.cloud.google.com/) (hoặc dùng đúng dự án Firebase bạn vừa tạo).
2. Vào **APIs & Services → Library** → tìm **Google Drive API** → bấm **Enable**.

### Bước 2: Cấu hình OAuth Consent Screen
1. Vào **APIs & Services → OAuth consent screen** (hoặc **Google Auth Platform → Branding / Audience**).
2. Chọn **External**, điền tên app `Money Tracker`.
3. Trong mục **Scopes**, thêm 3 scope không nhạy cảm:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `https://www.googleapis.com/auth/drive.appdata` *(chỉ cho phép app đọc/ghi thư mục ẩn riêng của chính app, không đụng vào file cá nhân trên Drive của bạn)*
4. Trong **Test users**, thêm email Gmail bạn dùng để test.

### Bước 3: Tạo 2 OAuth Client ID (Web + Android)
1. **OAuth Client ID #1 — Loại Web application** *(dùng cho Web và Credential Manager)*:
   - **Authorized JavaScript origins:** `http://localhost:5173` (và domain web của bạn nếu deploy).
   - Copy **Web Client ID** (`xxxx.apps.googleusercontent.com`).
2. **OAuth Client ID #2 — Loại Android** *(bắt buộc để Android cấp token `drive.appdata` và Credential Manager)*:
   - **Package name:** `com.moneytracker.app`
   - **SHA-1 certificate fingerprint** của máy bạn — lấy bằng lệnh PowerShell:
     ```powershell
     & "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android
     ```
   *(Nếu bạn dùng Firebase Console thì tải `google-services.json` đặt vào `apps/web/android/app/google-services.json` là xong bước Android Client ID!)*

### Bước 4: Điền Web Client ID vào app
Điền **Web Client ID** (từ Client ID #1) vào **1 trong 3 nơi**:
- File `apps/web/.env`:
  ```env
  VITE_GOOGLE_WEB_CLIENT_ID=YOUR_WEB_CLIENT_ID.apps.googleusercontent.com
  ```
- Hoặc `apps/web/android/app/src/main/res/values/strings.xml`:
  ```xml
  <string name="google_web_client_id">YOUR_WEB_CLIENT_ID.apps.googleusercontent.com</string>
  ```
- Hoặc dán trực tiếp trong mục **Cấu hình Google Web Client ID** ngay trong app.

### Cơ chế đồng bộ & khôi phục khi đổi máy
- **Đăng nhập trên máy mới / sau khi xóa dữ liệu app (0đ):** App tự tìm `money-tracker-vault.json` trong Google Drive `appDataFolder` và **tự động khôi phục toàn bộ ví, giao dịch, ngân sách, quy tắc và danh mục tùy chỉnh**.
- **Chỉnh sửa offline trên 2 máy:** App tự động **gộp thông minh theo `id` và `updatedAt`** (bao gồm cả trạng thái xóa mềm `deletedAt`) để không bị mất dữ liệu.
- **Bảo mật:** Mã PIN khóa két cục bộ (`passcodeHash`) và OAuth token **không bao giờ** bị đẩy lên file Drive.
