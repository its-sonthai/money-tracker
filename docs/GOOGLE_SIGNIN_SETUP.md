# Hướng dẫn cấu hình Google Sign-In (Web & Android/Capacitor)

Money Tracker sử dụng:
- **Web:** Google Identity Services (OAuth 2.0 `userinfo` — `openid email profile`).
- **Android APK (Capacitor):** Jetpack **Credential Manager API** (`androidx.credentials` + `GetSignInWithGoogleOption`), chuẩn mới nhất của Google cho Android 14 / 15 / 16+.

---

## Cách 1: Cấu hình qua Firebase Console (Khuyên dùng — hỗ trợ `google-services.json`)

1. Truy cập [Firebase Console](https://console.firebase.google.com/) → Tạo dự án mới (ví dụ: `Money Tracker`).
2. Vào **Authentication → Sign-in method** → Bật **Google** → Lưu lại.
3. Trong mục **Project Settings → Your apps → Add app → Android**:
   - **Android package name:** `com.moneytracker.app`
   - **Debug signing certificate SHA-1:** Chạy lệnh sau trong PowerShell để lấy SHA-1 debug của máy bạn:
     ```powershell
     & "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android
     ```
4. Tải file **`google-services.json`** và đặt vào đúng thư mục:
   ```text
   apps/web/android/app/google-services.json
   ```
   *(Lưu ý: `apps/web/android/app/build.gradle` đã tự động detect `google-services.json` khi file tồn tại!)*
5. Lấy **Web Client ID** (dạng `xxxx-xxxx.apps.googleusercontent.com`) từ `Firebase Console → Authentication → Sign-in method → Google → Web SDK configuration` (hoặc trường `client_id` có `"client_type": 3` trong `google-services.json`).
6. Điền Web Client ID vào **1 trong 3 nơi**:
   - File `apps/web/.env`:
     ```env
     VITE_GOOGLE_WEB_CLIENT_ID=YOUR_WEB_CLIENT_ID.apps.googleusercontent.com
     ```
   - Hoặc `apps/web/android/app/src/main/res/values/strings.xml`:
     ```xml
     <string name="google_web_client_id">YOUR_WEB_CLIENT_ID.apps.googleusercontent.com</string>
     ```
   - Hoặc dán trực tiếp trong app ở mục **Cấu hình Google Web Client ID** trên màn hình Đăng nhập / Cài đặt.

---

## Cách 2: Cấu hình trực tiếp trên Google Cloud Console (Không cần Firebase)

1. Truy cập [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Cấu hình **OAuth consent screen** (External → thêm email test của bạn vào Test users).
3. Tạo **OAuth Client ID #1 — Loại Web application** (bắt buộc cho cả Web và Android Credential Manager):
   - **Authorized JavaScript origins:** `http://localhost:5173` (và domain production của bạn).
   - Copy **Client ID** (`xxxx.apps.googleusercontent.com`).
4. Tạo **OAuth Client ID #2 — Loại Android** (bắt buộc để Google xác thực chữ ký APK):
   - **Package name:** `com.moneytracker.app`
   - **SHA-1 certificate fingerprint:** Lấy bằng lệnh `keytool` ở Bước 3 bên trên.
5. Điền **Web Client ID** (từ Client ID #1 — *không phải Android Client ID*) vào `apps/web/.env` hoặc `strings.xml`, sau đó build lại:
   ```powershell
   npm run build
   cd apps/web
   npx cap sync android
   .\android\gradlew.bat -p .\android assembleDebug
   ```
