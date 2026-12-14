# Money Tracker iOS — Build trên GitHub Actions & Cài lên iPhone 17 Pro

Ứng dụng iOS (`apps/ios/`) được xây dựng theo kiến trúc **XcodeGen + Swift 6 + GitHub Actions (`macos-15`)** (tương tự dự án `GRAINY`), không cần máy Mac ở local để build ra file `.ipa` ARM64 cho iPhone 17 Pro.

---

## 1. Kiến trúc iOS Native

- **Host SwiftUI + WKWebView (`apps/ios/App/`):**
  - `LocalAssetServer.swift`: Máy chủ HTTP loopback nội bộ (`127.0.0.1`) đảm bảo chuẩn **W3C Secure Context** để WebCrypto (`PBKDF2-SHA256` khóa PIN & `AES-256-GCM` sao lưu mã hóa) hoạt động đầy đủ trên iOS 17–26.
  - `VaultFileStore.swift`: Tự động nhân bản dữ liệu sổ chi tiêu vào `Application Support/MoneyTracker/vault_state.json` với cờ `.completeFileProtection` của iOS, chống mất dữ liệu khi WebKit dọn cache.
  - `IOSNativeBridge.swift`: Cầu nối native cho Share Sheet (`UIActivityViewController` xuất CSV / sao lưu AES-256), AirPrint / Lưu PDF (`UIPrintInteractionController`), đồng bộ Dark/Light status bar & Dynamic Island, rung Haptics và đọc hàng đợi giao dịch từ Apple Pay.
  - `MoneyTrackerAppIntents.swift`: Hỗ trợ **AppIntents (`LogApplePayTransactionIntent`)** + **Apple Shortcuts** + thông báo tương tác 1 chạm (`UNNotificationCategory`) để tự động ghi chi tiêu mỗi khi thanh toán Apple Pay NFC.
  - `AppIcon.appiconset`: Bộ icon ví xanh ngọc `1024×1024` chuẩn Apple iOS.

---

## 2. Build file `.ipa` tự động trên GitHub Actions

1. Push code lên nhánh `main` (hoặc vào tab **Actions** trên GitHub → chọn workflow **iOS Build, Tests & IPA** → bấm **Run workflow**).
2. GitHub Actions (`macos-15`) sẽ tự động:
   - Chạy `npm test` (`60/60` unit & financial-integrity tests) và `npm run build`.
   - Đóng gói `apps/web/dist/` vào `apps/ios/App/Resources/WebDist/`.
   - Chạy `xcodegen generate` từ `apps/ios/project.yml`.
   - Chạy `xcodebuild test` (`MoneyTrackerTests`) trên iPhone Simulator.
   - Build bản Release ARM64 và tạo artifact **`MoneyTracker-iOS-IPA`** (`MoneyTracker-unsigned.ipa`).
3. Sau khi job xanh, tải artifact **`MoneyTracker-iOS-IPA`** về máy Windows và giải nén để lấy `MoneyTracker-unsigned.ipa`.

---

## 3. Cài đặt lên iPhone 17 Pro (không cần Mac)

### Cách nhanh nhất trên Windows — Sideloadly (hoặc AltStore / SideStore)
1. Trên iPhone 17 Pro:
   - Bật **Developer Mode** (Chế độ nhà phát triển): **Cài đặt → Quyền riêng tư & Bảo mật → Chế độ nhà phát triển → Bật** (khởi động lại máy nếu lần đầu).
2. Kết nối iPhone 17 Pro vào máy Windows bằng cáp USB-C (bấm **Tin cậy / Trust** trên iPhone).
3. Mở **Sideloadly** (hoặc **AltStore / SideStore**):
   - Kéo thả file `MoneyTracker-unsigned.ipa` vào Sideloadly.
   - Nhập Apple ID (tài khoản Apple miễn phí là đủ, không cần Apple Developer $99/năm).
   - Bấm **Start** để ký lại và cài lên iPhone 17 Pro.
4. Lần đầu mở app trên iPhone:
   - Vào **Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị** → chọn email Apple ID của bạn → bấm **Tin cậy (Trust)**.
   - Mở **Money Tracker** ngay từ màn hình chính iPhone 17 Pro!

---

## 4. Thiết lập tự động ghi khi chạm Apple Pay (khuyến nghị)

1. Mở **Money Tracker → Cài đặt → Apple Pay & Phím tắt (iOS)** → bấm **Bật thông báo phân loại nhanh**.
2. Mở app **Phím tắt (Shortcuts)** trên iPhone 17 Pro → tab **Tự động hóa (Automation)** → dấu `+`.
3. Chọn **Giao dịch (Transaction)** → chọn thẻ Apple Pay của bạn → chọn **Chạy ngay lập tức (Run Immediately)**.
4. Thêm tác vụ **Ghi giao dịch Money Tracker** (`LogApplePayTransactionIntent`) và nối **Số tiền (Amount)** + **Đơn vị bán hàng (Merchant)**.
5. Từ đó mỗi lần chạm Apple Pay, giao dịch tự vào sổ Money Tracker kèm thông báo nhấn giữ để chọn danh mục (Ăn uống / Mua sắm / Di chuyển / Thêm ghi chú).
