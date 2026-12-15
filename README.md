<div align="center">
  <img src="docs/icon.png" width="85" alt="">
  <h1>BuildRelay</h1>
  <p><strong>Theo dõi Android trên Windows, iOS trên Mac và các phiên AI đang làm việc cùng bạn.</strong></p>
  <p><strong><a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Bản mới nhất · v0.6.2</a></strong> · 15/12/2026 · <a href="https://github.com/minh-kendo25/BuildRelay/releases">Tất cả phiên bản</a></p>
  <p>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-Windows-x64.exe"><img alt="Tải Windows x64 EXE" src="https://img.shields.io/badge/↓%20Windows%20x64-EXE-4966e4?style=for-the-badge"></a>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-macOS-arm64.dmg"><img alt="Tải macOS Apple Silicon" src="https://img.shields.io/badge/↓%20Mac-Apple%20Silicon%20DMG-168969?style=for-the-badge&amp;logo=apple&amp;logoColor=white"></a>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-macOS-x64.dmg"><img alt="Tải macOS Intel" src="https://img.shields.io/badge/↓%20Mac-Intel%20DMG-60687c?style=for-the-badge&amp;logo=apple&amp;logoColor=white"></a>
  </p>
  <p><a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Ghi chú phát hành</a> · <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/SHA256SUMS.txt">SHA-256</a> · <a href="https://theoceandev.com/">The Ocean Dev</a></p>
</div>

![Màn hình bắt đầu với đăng nhập Google, tạo dự án trên máy hoặc kết nối máy chủ riêng](docs/preview.png)

## Bắt đầu trên hai máy

1. **Cài ứng dụng**
   - **Windows** · Đóng BuildRelay, mở tệp `.exe` và chọn thư mục cài đặt.
   - **Mac từ macOS 13** · Vào **menu Apple → Giới thiệu về máy Mac này**. Chọn bản **Apple Silicon** nếu máy dùng chip M, hoặc **Intel** nếu máy dùng bộ xử lý Intel. Mở tệp `.dmg` trong **Tải về**, kéo **BuildRelay** vào **Applications (Ứng dụng)** rồi mở app từ đó. Nếu đã cài bản cũ, thoát app trước khi thay thế.
2. **Đăng nhập Google** trên hai máy bằng cùng tài khoản. Giữ BuildRelay mở trong lúc chọn tài khoản. Dự án đã tạo trên máy sẽ tự đồng bộ khi đăng nhập lần đầu. Nếu đã đăng nhập từ bản cũ, chỉ cần mở bản mới. Khi thấy **Đã đồng bộ**, bạn có thể xem dự án trên máy còn lại.
3. **Chọn thư mục** cho từng nền tảng trên máy tương ứng. Hai repo giữ lịch sử Git riêng. BuildRelay chỉ đọc tên nhánh khi bạn mở biểu mẫu ghi build.
4. **Ghi build** để lưu phiên bản, số build và kết quả. Thêm việc hoặc ghi chú để máy kia biết bước tiếp theo. Dùng `Ctrl K` hoặc `⌘ K` để tìm.

**Dữ liệu đã nhập trước khi đăng nhập**

- BuildRelay ghi nhớ tài khoản Google đầu tiên cho từng dự án. Đổi tài khoản không chuyển các dự án đã liên kết. Hai dự án trùng tên vẫn tách riêng.
- Công việc, ghi chú, bản build và phiên AI đi cùng dự án. Đăng xuất để xem lại bản cục bộ trên máy gốc. Bản này không tự nhận thay đổi từ Google.
- Nếu bạn sửa cả hai bản, BuildRelay giữ nguyên dữ liệu trên Google và báo **Có khác biệt**. Bản đã xóa trên Google không được nhập lại. Khi kết nối gặp lỗi, vào **Cài đặt → Thử đồng bộ lại**.

> **Bản thử nghiệm** · Bộ cài Windows chưa ký số. Hai bản Mac được đóng gói và kiểm tra trên Windows, chưa chạy thử trên macOS. Ứng dụng dùng chữ ký ad hoc, chưa có Developer ID và chưa được Apple công chứng. Nếu macOS chặn ứng dụng, hãy đọc [hướng dẫn của Apple](https://support.apple.com/en-us/102445). Chỉ mở khi bạn tin tưởng nguồn tải.
>
> Khi nâng cấp từ 0.1.0, hãy bật lại chia sẻ cho từng dự án.

## Cập nhật ứng dụng

**Windows từ v0.6.1** · Lưu công việc và đóng cửa sổ BuildRelay. Nếu bộ cài phát hiện kết nối AI cũ giữ tệp trong thư mục đích, chọn **OK** để ngắt riêng kết nối đó. Bạn có thể giữ Codex mở. Kết nối lại MCP sau khi cập nhật.

Khi có Node.js 20 trở lên trong thư mục cài đặt mặc định của Windows, cấu hình MCP mới chạy bằng Node riêng để tránh giữ tệp ứng dụng. Với kết nối cũ, vào **Kết nối AI** và sao chép prompt mới để cập nhật cấu hình cho từng dự án. Máy chưa có Node vẫn dùng được MCP qua Electron đi kèm.

BuildRelay kiểm tra GitHub Releases khi khởi động và mỗi 6 giờ trong lúc chạy. Chọn **Tải bản mới** để mở gói phù hợp với máy trong trình duyệt, hoặc **Để sau** để hoãn thông báo phiên bản đó 24 giờ. Bạn có thể kiểm tra bất cứ lúc nào trong **Cài đặt → Kiểm tra cập nhật**.

Khi repo còn riêng tư, cài GitHub CLI và đăng nhập bằng `gh auth login` trên từng máy có quyền đọc repo. Trình duyệt cần đăng nhập GitHub để tải bản riêng tư. Khi repo công khai, app tự kiểm tra qua API công khai.

## Dán prompt vào AI

Mở dự án, vào **Kết nối AI**, chọn trợ lý, chọn Android, iOS hoặc Chung rồi bấm **Sao chép prompt**. Dán vào cuộc trò chuyện của đúng dự án trên cùng máy. Sao chép lại khi mở phiên mới.

| Trợ lý | Prompt cung cấp |
| --- | --- |
| Codex | Cấu hình MCP dạng TOML và mã phiên riêng |
| Claude Code | Hướng dẫn cấu hình cục bộ ở dự án hiện tại |
| Antigravity, Claude Desktop | Cấu hình JSON để gộp vào `mcpServers` |
| ChatGPT | Bản tóm tắt tại thời điểm sao chép với build, việc còn dở và phiên gần đây |

Nếu trợ lý thiếu quyền cấu hình, mở **Cấu hình MCP thủ công** để sao chép. Sau khi thêm server, có thể cần khởi động lại trình AI. Mỗi cấu hình trỏ tới một dự án cụ thể. Bộ lọc Android/iOS trong prompt định hướng câu hỏi, quyền đọc MCP áp dụng cho cả dự án.

<table>
<tr><td width="50%"><img src="docs/ai.png" alt="Chọn trợ lý và sao chép prompt"></td><td width="50%"><img src="docs/sessions.png" alt="Hai phiên báo cùng sửa một file"></td></tr>
<tr><td><b>Kết nối AI</b> · Xem trước prompt và bật chia sẻ riêng.</td><td><b>Phiên AI</b> · Xem trợ lý, máy, việc đang làm và cảnh báo trùng việc.</td></tr>
</table>

### Ghi trực tiếp bằng MCP và CLI

Trong **Kết nối AI**, bật chia sẻ và chọn **Cho phép AI ghi** một lần cho từng dự án. Các kết nối cũ vẫn chỉ được đọc và báo trạng thái phiên sau khi nâng cấp. Khởi động lại trợ lý hoặc kết nối lại MCP để nhận bộ công cụ mới. Tắt quyền ghi bất cứ lúc nào. Tắt chia sẻ hoặc chuyển tài khoản sẽ thu hồi quyền ghi.

| MCP | CLI | Thao tác |
| --- | --- | --- |
| `project_status` | `status` | Đọc build, công việc, ghi chú và phiên AI |
| `record_build` | `build` | Ghi phiên bản, số build, trạng thái và nhánh của Android hoặc iOS |
| `create_task` | `task` | Tạo công việc |
| `update_task` | `task-update` | Đổi trạng thái với ID và revision hiện tại |
| `add_note` | `note` | Thêm ghi chú bàn giao |

Mở **Kết nối AI → Dòng lệnh CLI** để sao chép lệnh đúng đường dẫn và mã dự án trên máy. CLI đi kèm ứng dụng. Giữ BuildRelay mở khi ghi. Trên Windows dùng PowerShell, trên Mac dùng Terminal. Ví dụ dưới đây chỉ đọc dữ liệu.

```powershell
& "$env:LOCALAPPDATA\Programs\buildrelay\BuildRelay.exe" --cli --help
& "$env:LOCALAPPDATA\Programs\buildrelay\BuildRelay.exe" --cli status --project <UUID> --platform Android
```

```sh
/Applications/BuildRelay.app/Contents/MacOS/BuildRelay --cli status --project <UUID> --platform iOS
```

Thay `<UUID>` bằng ID trong lệnh đã sao chép. Để ghi build, thay phần sau `--cli` bằng `build --project <UUID> --platform Android --version <VERSION> --number <N> --status success --branch main`. Chỉ dùng `success` khi đã kiểm chứng. Các trạng thái còn lại là `building`, `failed`.

Lệnh ghi trả JSON có `saved: true` khi ứng dụng đã lưu hoặc tìm thấy bản giống hệt. Nếu quá hạn hoặc có xung đột, đọc lại `status` trước khi thử lại. CLI và MCP không cung cấp lệnh xóa. Quyền ghi áp dụng cho các trợ lý và tiến trình có quyền truy cập dữ liệu BuildRelay trên máy này.

### Khi nhiều AI chạy đồng thời

Mở BuildRelay để đồng bộ trạng thái. Các phiên chủ động gửi cập nhật qua MCP sẽ xuất hiện trong **Phiên AI**. App đánh dấu mất tín hiệu sau 10 phút im lặng. Hai phiên đang làm cùng dự án, cùng phạm vi và trùng tên việc hoặc đường dẫn file sẽ có cảnh báo.

<details>
<summary><strong>Các công cụ MCP và dữ liệu chia sẻ</strong></summary>

- `list_projects` xác nhận dự án của kết nối. Cấu hình có ID cố định dùng ID đó. Kết nối cũ có thể nhận diện thư mục hiện tại nếu tìm được một dự án phù hợp.
- `project_status` nhận `projectId`, tùy chọn `platform` và `limit` từ 1 đến 50. Kết quả gồm build, công việc, ghi chú và phiên AI. Kiểm tra `syncedAt` để biết thời điểm cập nhật.
- `session_update` gửi mã phiên, trợ lý, nền tảng, trạng thái, việc và các đường dẫn tương đối. BuildRelay xử lý cập nhật khi đang mở. AI có thể báo `working`, `waiting` hoặc `done`.
- Tên nhánh, ghi chú, thông tin build và trạng thái phiên đã ghi có thể đồng bộ. Mã nguồn, APK, IPA và đường dẫn thư mục gốc nằm trên máy. Cấu hình MCP trong prompt chứa đường dẫn cục bộ tới ứng dụng và tệp trạng thái. Dùng **Xem prompt** để kiểm tra trước khi gửi.

</details>

## Máy chủ riêng

Một tiến trình Node.js 24 chạy `server.cjs` phục vụ một workspace chung. Đặt biến môi trường `RELAY_TOKEN` bằng chuỗi ngẫu nhiên riêng (ít nhất 32 ký tự), rồi chạy `npm run server`. Mặc định server lắng nghe tại 127.0.0.1:8787. Có thể đặt `PORT`, `RELAY_BIND` và `RELAY_DIR` (mặc định `relay-data`). Chạy một tiến trình cho mỗi thư mục dữ liệu.

Đặt reverse proxy HTTPS trước server để truy cập từ máy khác. Trong **Cài đặt → Máy chủ riêng**, nhập URL gốc HTTPS và token trên hai máy. Máy cục bộ hỗ trợ http://127.0.0.1:8787. Mọi người có token đều đọc và sửa được dữ liệu workspace. App kiểm tra thay đổi mỗi 7 giây.

## Phát triển

Dùng Node.js 24, chạy `npm ci` rồi `npm start`. Kiểm tra giao diện bằng `npm run smoke`. Chạy `npm test` để kiểm tra logic đồng bộ hoặc `firebase emulators:exec --only firestore --project demo-buildrelay "npm test"` để kiểm tra cả giao dịch với Firestore giả lập. Đóng gói bằng `npm run win` trên Windows (dùng trình biên dịch C# của .NET Framework 4.x x64 cho bộ cài) hoặc `npm run mac` trên macOS. File xuất ở `release/v0.6.2/`.

Bản phân phối mặc định dùng Firebase của BuildRelay. Để triển khai Firebase riêng, tạo Web App, bật Google Sign-In, thay `firebase-config.json` bằng cấu hình Web App và tạo Firestore. Chạy `npm run bundle`, sau đó `firebase deploy --only firestore:rules,hosting --project PROJECT_ID`. Đảm bảo miền PROJECT_ID.web.app có trong Authorized domains. Trang đăng nhập chuyển kết quả về cổng loopback ngẫu nhiên trên máy mở app.
