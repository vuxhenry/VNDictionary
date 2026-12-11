# Từ Điển Anh - Việt (VnDictionary)

Ứng dụng từ điển Anh - Việt đa nền tảng chạy trên **Web**, **Android**, và **iOS** sử dụng **React + TypeScript + Tailwind CSS + Capacitor**.

## Nguồn dữ liệu từ điển

1. **[redphx/tudien](https://github.com/redphx/tudien) (Offline 100%)**
   - Hơn **235.561 mục từ** (135.878 định nghĩa duy nhất) tổng hợp từ Lạc Việt, TFlat, DictBox, Babylon, Laban và Từ điển Kỹ thuật.
   - Hỗ trợ tra cứu biến thể từ (vd: `remembered` → `remember`, `cooking` → `cooking` + `cook`), cấp độ **CEFR**, phiên âm **UK / US IPA**, ví dụ song ngữ, thành ngữ, từ đồng nghĩa & từ cùng chủ đề.
   - Được biên dịch thành các shard nén gzip siêu gọn (**~14.85 MB** trong `public/dict/`) để tra cứu tức thì (<10ms) trên Web, Android và iOS mà không cần plugin SQLite phức tạp.

2. **[Wiktionary tiếng Việt](https://vi.wiktionary.org/wiki/Wiktionary) (Trực tuyến + Tự động cache offline)**
   - Kết nối trực tiếp MediaWiki API (`vi.wiktionary.org/w/api.php`) để trích xuất riêng mục **Tiếng Anh** (từ nguyên, IPA, file ghi âm phát âm từ Wikimedia Commons, định nghĩa theo từ loại, từ đồng nghĩa/trái nghĩa/dẫn xuất).
   - Tự động lưu cache các mục từ đã tra cứu để xem lại khi không có mạng.

## Tính năng chính

- **Tra cứu song nguồn tức thì**: Tìm kiếm gợi ý offline theo tiền tố kết hợp gợi ý trực tuyến từ Wiktionary tiếng Việt (`Ctrl+K` hoặc `/` trên desktop).
- **Phát âm chuẩn Anh - Anh (UK) & Anh - Mỹ (US)**: Ưu tiên âm thanh thật từ Wikimedia Commons (Wiktionary) và hỗ trợ Web Speech API.
- **Sổ tay từ vựng & Flashcard ôn tập**: Lưu từ yêu thích, đánh dấu đã thuộc và lật thẻ Flashcard ôn luyện.
- **Lịch sử tra cứu**: Tự động lưu 100 từ tra cứu gần nhất.
- **Giao diện thích ứng Web & Di động**: Thanh điều hướng dưới đáy (Bottom Tab Bar) + Safe-area cho iOS/Android, hỗ trợ nút Back phần cứng Android, rung phản hồi (Haptics), chia sẻ gốc (Capacitor Share), chế độ Sáng/Tối/Theo hệ thống và tùy chỉnh cỡ chữ.

## Cài đặt & Phát triển

### 1. Cài đặt thư viện & biên dịch dữ liệu offline từ `redphx/tudien`

```bash
npm install
npm run prepare:dict
```

> Lệnh `npm run prepare:dict` sẽ tự động tải gói StarDict mới nhất từ `github.com/redphx/tudien`, giải nén và đóng gói thành các shard gọn nhẹ trong thư mục `public/dict/`.

### 2. Chạy trên nền tảng Web

```bash
npm run dev       # Chế độ phát triển (http://localhost:5173)
npm run build     # Biên dịch production ra thư mục dist/
npm run preview   # Xem trước bản production
```

### 3. Triển khai Android & iOS với Capacitor

Các dự án native `android/` và `ios/` đã được khởi tạo sẵn. Sau mỗi lần sửa code web hoặc cập nhật từ điển, chạy:

```bash
npm run cap:sync
```

- **Mở dự án Android (Android Studio)**:
  ```bash
  npm run cap:android
  ```
  Sau đó build APK / AAB hoặc chạy trực tiếp trên máy thật / trình giả lập Android.

- **Mở dự án iOS (Xcode trên macOS)**:
  ```bash
  cd ios/App && pod install && cd ../..
  npm run cap:ios
  ```
  Sau đó chọn thiết bị iOS Simulator / iPhone và nhấn Run.

## Cập nhật OTA qua GitHub (`vuxhenry/VNDictionary`)

Ứng dụng được tích hợp sẵn **@capgo/capacitor-updater** và **GitHub Actions** tại kho [vuxhenry/VNDictionary](https://github.com/vuxhenry/VNDictionary):

- **Tự động phát hiện bản mới**: Ứng dụng kiểm tra GitHub Releases tại `vuxhenry/VNDictionary` (và dữ liệu từ điển mới tại `redphx/tudien`).
- **Cập nhật OTA trực tiếp trên Android / iOS**: Tải gói `vndictionary-web-ota-v*.zip` ngay trong ứng dụng với thanh tiến trình và áp dụng nóng mà không cần cài lại app.
- **Đẩy bản phát hành OTA mới bằng 1 lệnh**:
  ```bash
  npm run release:ota -- 1.2.0
  ```
  Lệnh trên sẽ tự động nâng phiên bản, chạy test & build, tạo tag `v1.2.0` và đẩy lên GitHub. GitHub Actions (`.github/workflows/release.yml`) sẽ tự động đóng gói `vndictionary-web-ota-v1.2.0.zip`, build `vndictionary-android-v1.2.0.apk`, và phát hành lên mục Releases.

## Kiểm thử

```bash
npm test
```

## Cấu trúc thư mục

```text
├── scripts/
│   └── prepare-dict.mjs       # Pipeline tải & nén dữ liệu redphx/tudien -> public/dict/
├── public/dict/               # Dữ liệu từ điển offline dạng shard (.json.gz & .gz)
├── src/
│   ├── types/dictionary.ts    # Kiểu dữ liệu cho Tudien, Wiktionary, Bookmarks, Settings
│   ├── services/
│   │   ├── tudienEngine.ts    # Bộ máy tìm kiếm & giải nén block offline (fflate)
│   │   ├── tudienParser.ts    # Trình phân tích HTML StarDict -> cấu trúc chuẩn
│   │   ├── wiktionaryService.ts # Kết nối vi.wiktionary.org API + parser + cache offline
│   │   ├── speechService.ts   # Phát âm Wikimedia Audio & SpeechSynthesis
│   │   ├── storageService.ts  # Lưu trữ Sổ tay, Lịch sử, Cài đặt
│   │   └── capacitorService.ts # Tích hợp Haptics, StatusBar, Share, Android Back
│   ├── components/            # SearchBar, TudienCard, WiktionaryCard, SavedView, HistoryView, SettingsView
│   └── App.tsx
├── android/                   # Dự án Android Capacitor
├── ios/                       # Dự án iOS Capacitor
└── capacitor.config.ts
```
