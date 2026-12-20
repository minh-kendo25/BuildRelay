<div align="center">
  <img src="docs/icon.png" width="85" alt="">
  <h1>BuildRelay <img src="docs/beta.svg" alt="Beta" width="56" height="25"></h1>
  <p><a href="README.md">English</a> · Tiếng Việt</p>
  <p><strong>Giao việc cho AI ở một máy. Nhận báo cáo từ máy kia ngay trong cuộc trò chuyện.</strong></p>
  <p><strong><a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Bản mới nhất · v0.12.19</a></strong> · <a href="https://github.com/minh-kendo25/BuildRelay/releases">Tất cả phiên bản</a></p>
  <p>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-Windows-x64.exe"><img alt="Tải Windows x64 EXE" src="https://img.shields.io/badge/↓%20Windows%20x64-EXE-4966e4?style=for-the-badge"></a>
    <a href="#cai-mac"><img alt="Hướng dẫn và tải BuildRelay cho Mac" src="https://img.shields.io/badge/Mac-Hướng%20dẫn%20và%20tải%20DMG-168969?style=for-the-badge&amp;logo=apple&amp;logoColor=white"></a>
    <a href="https://buildrelay-oceandev.firebaseapp.com/mobile/"><img alt="Mở trên điện thoại" src="https://img.shields.io/badge/Điện%20thoại-Mở%20web-785fe4?style=for-the-badge"></a>
  </p>
  <p><a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Ghi chú phát hành</a> · <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/SHA256SUMS.txt">SHA-256</a> · <a href="https://theoceandev.com/">The Ocean Dev</a></p>
</div>

## Lần đầu mở ứng dụng

Xem hướng dẫn 5 bước bằng tiếng Việt hoặc tiếng Anh. Phần minh họa không giao việc thật. Sau khi thiết lập, bạn có thể dùng prompt kiểm tra chỉ đọc hoặc sao chép prompt nhờ AI hướng dẫn.

Đọc [điều khoản sử dụng](docs/terms.md) và xác nhận trên từng máy trước khi ứng dụng đồng bộ hoặc nhận việc. **Không hiện lại hướng dẫn** chỉ ẩn phần hướng dẫn. Mở lại cả hai mục trong **Cài đặt**. Quyền cũ có thể hoạt động trở lại sau khi bạn đồng ý.

## Giám sát AI

**Ngôn ngữ** · Chọn **Cài đặt → Ngôn ngữ → English** để đổi giao diện. Mỗi máy ghi nhớ lựa chọn riêng và giữ nguyên nội dung dự án.

**Thiết bị** · Dashboard và lệnh `reports` hiển thị phiên bản đang chạy và bản đã tải trong phiên này. Trên Mac, sau khi tải hãy kéo BuildRelay từ DMG vào Applications rồi mở lại. Xác nhận đã đọc báo cáo lỗi vẫn giữ trạng thái lỗi.

**Windows và Mac** · Cập nhật hai máy để CLI và MCP nhận đúng lần bật quyền của từng dự án. Khi máy Mac báo `iphoneDebug: true`, dùng `handoff --operation iphone-debug` cùng các tham số giao việc iOS để yêu cầu build Debug và mở app trên iPhone cắm USB. Duyệt việc rồi xác nhận thiết bị trên Mac. [Chi tiết và giới hạn](docs/mac-reliability.md).

**Môi trường build** được kiểm tra trên máy nhận khi chạy APK, AAB, IPA hoặc khi Codex nhận ra yêu cầu build trong việc đã duyệt. BuildRelay tìm Xcode có SDK iOS hoặc Android SDK ở các vị trí thông dụng. Chỉ tiến trình chạy việc nhận đường dẫn này. Ứng dụng không chỉnh cấu hình shell hay cài SDK. Nếu dự án dùng cấu hình riêng, hãy kiểm tra lại phiên bản công cụ trước khi phát hành.

**Chấm xanh thiết bị** tự cập nhật khi các máy cùng tài khoản mở BuildRelay. Cập nhật cả hai máy để duy trì trạng thái. Khi có máy khác đang kết nối, mỗi máy gửi một tín hiệu sau 10 phút qua tài liệu thiết bị đã có trên Firestore. Các lượt đọc và ghi này dùng hạn mức Firebase. Khi thoát bình thường, ứng dụng gửi tín hiệu ngắt kết nối. Nếu máy ngủ hoặc mất mạng đột ngột, tín hiệu hết hạn sau khoảng 12 phút. LAN giữ cơ chế kết nối trực tiếp. Chấm xanh cho biết trạng thái BuildRelay, quyền tự nhận Codex được hiển thị riêng.

![Dashboard BuildRelay trong bài kiểm thử LAN với ba máy mô phỏng](docs/reports.png)

> “Nhờ Codex bên Mac kiểm tra dự án này đang dừng ở đâu rồi báo lại cho tôi.”

Giao việc ngay trong cuộc trò chuyện với AI. Dashboard trên máy tính chỉ dùng để quan sát. Mở **Tất cả dự án** hoặc chọn một dự án để theo dõi máy gửi, máy nhận, tiến độ, kết quả và xác nhận của bên giao. Dùng **Tìm kiếm** để xem lại dữ liệu cũ. **Phiên AI** hiển thị các phiên đang gửi trạng thái qua MCP.

Việc chờ nhận hoặc đang chạy mà **30 phút** chưa cập nhật sẽ vào **Lâu chưa cập nhật**. Khi có phản hồi mới, thẻ tự hiện lại. Nếu bạn muốn ngừng nhận kết quả, mở nhóm này và chọn **Đóng yêu cầu**. AI chạy ngoài BuildRelay vẫn có thể tiếp tục. **Lịch sử** giữ việc đã hủy, lỗi sau 1 giờ và báo cáo sau 24 giờ. Mở **Chi tiết** để xem các mốc đã qua.

### Thiết lập một lần

1. Tạo dự án nếu cần. Trong **Thiết bị và mạng**, chọn dự án và nền tảng của máy này.
2. Bấm **Kết nối Codex** trên thẻ **Máy này**. Lần đầu, chọn thư mục Git nếu cần và xác nhận tự nhận báo cáo. Thực hiện một lần trên mỗi máy. Giữ riêng Android và iOS.
3. Nếu phiên Codex hiện tại chưa thấy MCP, mở lại Codex. Tự nhận qua CLI hoạt động độc lập với cửa sổ chat. Dự án chỉ đọc chỉ đăng ký MCP. Muốn tắt tự nhận, mở **Cài đặt → Thiết lập AI** của dự án.
4. Dùng CLI hoặc kết nối MCP với AI bên gửi. Nếu đã cấu hình, mở lại phiên AI sau nâng cấp để nhận danh sách công cụ mới. Khi cần cấu hình lần đầu, mục **Kết nối và quyền AI** có hướng dẫn theo từng trợ lý.

## Chạy prompt trong dự án Codex có sẵn

<details>
<summary>Xem vị trí công tắc trên máy nhận</summary>

![Thiết lập chạy trong Codex với dự án thử nghiệm](docs/codex-setup.png)

</details>

1. Cập nhật cả hai máy. Trên máy nhận, chọn dự án → **Cài đặt → Thiết lập AI**.
2. Liên kết đúng thư mục gốc đã có trong Codex cho Android hoặc iOS. Bật tự nhận rồi bật **Chạy trong Codex** một lần. Xem tên dự án và đường dẫn trước khi xác nhận. Chỉ bật nếu tin cậy tất cả máy trong tài khoản hoặc phòng LAN.
3. Giao việc mới qua CLI hoặc MCP. Mỗi việc chạy nền trong một phiên tạm của dự án đã liên kết. Codex không lưu thêm chat vào danh sách. Báo cáo chỉ đọc. Việc sửa tệp cần **Duyệt** trước khi chạy, có thể duyệt ngay trên máy gửi.
4. Theo dõi tiến độ và kết quả trong **Hộp báo cáo** của BuildRelay. Không cần bấm **Thử lại** hoặc tạo nhánh trong Codex. Các chat cũ vẫn được giữ nguyên. Không giao lại khi việc vẫn đang chạy.

Cần Codex đã đăng nhập ChatGPT và hỗ trợ `project/list`, `thread/start` với `projectId`. Nếu thư mục khớp nhiều dự án, sai quyền hoặc hết hạn mức, BuildRelay sẽ dừng. Không tự chuyển việc cũ sang chế độ mới. Phiên dùng hạn mức Codex hiện có. Hãy tắt tự nạp và chi tiêu vượt hạn mức trước khi bật.

CLI và MCP dùng `reports` để xem `targets` có `projectMode: true`. Gọi `request_job` hoặc `handoff --device <UUID> --platform iOS --os darwin --agent Codex --role work --title "…"` trong đúng dự án. Nếu có nhiều máy phù hợp, bắt buộc chọn máy. Kiểm tra `projectRun: true` và dùng `reports --id <UUID việc>` để lấy kết quả. Việc cũ chỉ định hệ điều hành vẫn cần phiên AI nhận thủ công. Với chuỗi nhiều trợ lý, chế độ mới tự chạy bước sửa của Codex, các bước sau cần trợ lý tương ứng.

BuildRelay gọi [Codex app-server](https://developers.openai.com/codex/app-server) qua CLI trên máy nhận, xác minh mã dự án và thư mục, chỉ gửi prompt sau khi Codex xác nhận phiên tạm (`ephemeral`). Nếu Codex không xác nhận, BuildRelay dừng và báo lỗi. Tính năng chọn dự án dùng giao thức thử nghiệm. Mỗi lượt chạy tối đa 25 phút. Việc sửa dùng quyền ghi trong thư mục đã chọn, tắt truy cập mạng của lệnh chạy trong sandbox. Hạn chế này có thể khiến một số bài kiểm thử cần tải thư viện bị chặn.

### Phạm vi tự động

Máy nhận tự mở cửa sổ BuildRelay và đi tới thẻ việc khi ứng dụng còn chạy. Thanh tiến trình hiển thị các mốc gửi, duyệt, tới máy nhận, từng bước xử lý và kết quả. AI ghi mốc bổ sung bằng `job_progress` hoặc `--cli progress --note` sau khi nhận việc, dùng cùng mã phiên và revision mới nhất.

Máy nhận hiện **Máy này có việc mới** ở đầu cửa sổ. Hộp báo cáo trên máy giao hiện tên máy khi BuildRelay bên kia xác nhận đã nhận dữ liệu. Trạng thái chuyển sang **Đang làm** khi AI nhận việc.

Trong **Hộp báo cáo**, chọn **Duyệt** trên thẻ yêu cầu, xem nội dung và máy đích rồi xác nhận. Việc đã duyệt chuyển sang **Chờ nhận**.

AI bên gửi gọi lệnh qua MCP hoặc CLI. Khi chỉ có một đích phù hợp, BuildRelay tự chọn máy. Ở chế độ báo cáo mặc định, Codex trên máy nhận chạy một phiên chỉ đọc và trả báo cáo từ dữ liệu dự án và tóm tắt Git. Không cần chờ sẵn trong cửa sổ chat bên nhận. AI bên gửi cần đọc kết quả và xác nhận qua công cụ. Trạng thái **Đã xác nhận** cho biết bên gửi đã xác nhận nhận được báo cáo.

- Luồng tự động dùng Codex CLI đăng nhập bằng ChatGPT, trong hạn mức sẵn có. Tắt tự nạp và chi tiêu vượt hạn mức trước khi bật. Máy nhận không dùng API key hoặc mua lượt. Khi hết hạn mức Firestore, đồng bộ tạm dừng.
- Máy đã bật tự nhận có thể đang ngoại tuyến. Mốc thời gian là tín hiệu gần nhất. LAN cập nhật trực tiếp. Với Firebase, vào **Cài đặt → Thiết bị và mạng** để kiểm tra lại khi cần.
- Việc sửa mã cần duyệt riêng. Luồng báo cáo không tự kéo Git, sửa tệp, chạy lệnh tùy ý hoặc build. Các yêu cầu cũ dạng chờ duyệt vẫn được giữ nguyên. [Xem tài liệu các phiên bản trước](https://github.com/minh-kendo25/BuildRelay/blob/v0.12.0/README.md).

| AI cần làm | MCP | CLI sau `--cli` |
| --- | --- | --- |
| Xem máy nhận và báo cáo | `reports` | `reports` |
| Gửi một lần | `dispatch` | `dispatch --title "Kiểm tra tiến độ"` |
| Chờ kết quả theo mã việc | `reports` | `reports --id UUID --seconds 40` |
| Xác nhận đã đọc | `acknowledge_report` | `ack --id UUID --revision N` |

CLI tự xác định dự án nếu thư mục hiện hành thuộc đúng một dự án đã chia sẻ. Ở nơi khác, thêm `--project UUID`. Khi có nhiều đích, chọn theo `--device UUID` và `--platform Android|iOS`. Máy đã bật tự nhận có thể đang ngoại tuyến. Trạng thái `ready` là đang xếp hàng, `running` là máy đích đã nhận. Chỉ xác nhận khi đã đọc kết quả `done`. Khi hết thời gian chờ, tiếp tục tra cùng mã việc.

<a name="cai-mac"></a>

## Cài BuildRelay trên Mac

1. **Cài ứng dụng.** Mở tệp `.dmg` trong **Tải về**, kéo **BuildRelay** vào **Applications (Ứng dụng)** rồi mở **Finder → Ứng dụng → BuildRelay**. Nếu đang cập nhật, hãy thoát bản cũ trước khi thay thế.
2. **Nếu Apple báo không thể xác minh BuildRelay**, chọn **Xong** để giữ lại ứng dụng. Bản Mac dùng chữ ký ad hoc và chưa được Apple công chứng. Chỉ tiếp tục nếu bạn tin tưởng nguồn tải và tệp cài đặt.
3. **Cho phép mở lần đầu.** Vào **menu Apple → Cài đặt hệ thống → Quyền riêng tư & Bảo mật**. Cuộn xuống **Bảo mật**, bấm **Vẫn mở** bên cạnh BuildRelay rồi xác nhận **Mở**. Xác thực nếu máy yêu cầu.

Nếu chưa thấy **Vẫn mở**, hãy thử mở lại BuildRelay từ **Ứng dụng** rồi quay lại mục **Bảo mật**. Nút này chỉ hiện trong khoảng một giờ sau lần thử mở. [Hướng dẫn của Apple](https://support.apple.com/vi-vn/guide/mac-help/mh40616/mac)

**Chọn bản tải cho macOS 13 trở lên.** Vào **menu Apple → Giới thiệu về máy Mac này** để xem máy dùng chip nào.

| Máy của bạn | Tải từ GitHub Releases |
| --- | --- |
| Chip Apple dòng M | [Tải cho Apple Silicon (.dmg)](https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-macOS-arm64.dmg) |
| Bộ xử lý Intel | [Tải cho Intel (.dmg)](https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-macOS-x64.dmg) |

**[Xem video cài đặt và mở BuildRelay lần đầu (MP4)](docs/cai-mac.mp4?raw=true)**

[![Minh họa cách kéo BuildRelay vào Ứng dụng, bấm Xong và tìm Vẫn mở trong Quyền riêng tư & Bảo mật](docs/cai-mac.gif)](docs/cai-mac.mp4?raw=true)

## Cập nhật ứng dụng

**Windows từ v0.6.1** · Lưu công việc và đóng cửa sổ BuildRelay. Nếu bộ cài phát hiện kết nối AI cũ giữ tệp trong thư mục đích, chọn **OK** để ngắt riêng kết nối đó. Bạn có thể giữ Codex mở. Kết nối lại MCP sau khi cập nhật.

Khi có Node.js 20 trở lên trong thư mục cài đặt mặc định của Windows, cấu hình MCP mới chạy bằng Node riêng để tránh giữ tệp ứng dụng. Nút kết nối dùng Codex CLI để đăng ký MCP theo mã dự án và giữ nguyên cấu hình trùng tên nếu có khác biệt. Máy chưa có Node vẫn dùng được MCP qua Electron đi kèm.

BuildRelay kiểm tra GitHub Releases khi khởi động và mỗi 6 giờ. Bạn có thể kiểm tra ngay trong **Cài đặt → Kiểm tra cập nhật**. Chọn **Để sau** để hoãn thông báo phiên bản đó 24 giờ.

Từ v0.12.4, chọn **Cài và mở lại** trên Windows hoặc **Tải bản mới** trên Mac để tải phần thay đổi. Ứng dụng tìm bộ cài cũ trong bộ nhớ đệm hoặc thư mục Tải về theo tên gốc. Khi không thể dùng lại, BuildRelay tự tải trọn gói. Bản cũ hơn v0.12.4 cần tải đầy đủ một lần. Trình duyệt luôn tải nguyên bộ cài. Chỉ cần tải EXE hoặc DMG, ứng dụng tự xử lý tệp `.brmap`.

Từ **v0.12.10** trên Windows, sau khi đóng app bạn có thể theo dõi từng bước trong cửa sổ cập nhật riêng. Cài xong, cửa sổ hiển thị số phiên bản và nút **Mở BuildRelay** nếu bạn chọn cài khi thoát. Nếu cài thất bại, cửa sổ hiển thị mã lỗi và hướng dẫn cho đến khi bạn đóng. Khi nâng cấp từ bản cũ lên v0.12.10, bạn vẫn dùng trình cập nhật cũ cho lần đó.

Vào **Cài đặt** để bật tự cập nhật. BuildRelay xác minh kích thước và SHA-256 của bộ cài từ GitHub Releases. Trên Windows, từ **v0.9.3**, chọn **Cài và mở lại** để cập nhật ngay hoặc **Cài khi thoát** khi đã bật tự cập nhật. Nếu mở ứng dụng trong lúc đang cài, trình cập nhật sẽ mở lại sau khi xác nhận phiên bản mới. Nếu thất bại, lần mở tiếp theo sẽ hiện thông báo và tùy chọn tải thủ công. Tắt tự cập nhật trước khi thoát để hủy lượt cài tự động. Trên Mac, mở DMG đã tải rồi kéo BuildRelay vào Applications.

BuildRelay kiểm tra bản mới công khai mà không cần đăng nhập GitHub. Khi API bị giới hạn, app tự chuyển sang trang phát hành và kiểm tra kích thước cùng mã SHA-256 trước khi cài tự động.

Nếu bản cũ báo “Repo riêng”, hãy [tải bộ cài mới](https://github.com/minh-kendo25/BuildRelay/releases/latest) và cài đè một lần. Bạn có thể giữ nguyên dữ liệu hiện có.

<details>
<summary>Tham khảo MCP và CLI</summary>

| MCP | CLI | Thao tác |
| --- | --- | --- |
| `check_connection` | `ping` | Xác nhận kết nối hai chiều với app đang mở, kể cả khi chỉ đọc |
| `project_status` | `status` | Đọc build, công việc, ghi chú và phiên AI |
| `record_build` | `build` | Ghi phiên bản, số build, trạng thái và nhánh của Android hoặc iOS |
| `create_task` | `task` | Tạo công việc |
| `update_task` | `task-update` | Đổi trạng thái với ID và revision hiện tại |
| `add_note` | `note` | Thêm ghi chú bàn giao |
| `request_job` | `handoff` | Gửi yêu cầu chờ duyệt |
| `wait_for_jobs` | `inbox` | Đọc việc đã duyệt trên hệ điều hành này |
| `claim_job` | `claim` | Nhận bước với ID phiên và revision hiện tại |
| `job_progress` | `progress` | Ghi mốc đã đạt trong bước đang chạy, dùng cùng ID phiên và revision hiện tại |
| `finish_job` | `finish` | Báo kết quả bằng chính ID phiên và revision đã nhận |
| `add_memory` | `memory` | Ghi bộ nhớ cho dự án |
| `report_feature` | `feature` | Ghi trạng thái và căn cứ cho một nền tảng |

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

</details>

## Máy chủ riêng

Bạn có thể bỏ qua mục này nếu dùng Google hoặc phòng LAN.

<details>
<summary>Thiết lập nâng cao cho người tự vận hành máy chủ</summary>

1. Dùng Node.js 24. Đặt biến môi trường `RELAY_TOKEN` thành chuỗi ngẫu nhiên riêng dài ít nhất 32 ký tự và chạy `npm run server`.
2. Trên máy chạy server, dùng `http://127.0.0.1:8787` để kiểm tra. Địa chỉ này chỉ hoạt động trên chính máy đó.
3. Để máy khác kết nối, cấu hình reverse proxy nhận kết nối HTTPS và chuyển tiếp tới server. Trên các máy, nhập địa chỉ HTTPS và token vào **Cài đặt → Máy chủ riêng**.

**Giữ kín token.** Ai có token và truy cập được máy chủ đều có thể đọc và sửa dữ liệu trong không gian làm việc chung.

Ứng dụng kiểm tra thay đổi mỗi 7 giây. Bạn có thể cấu hình `PORT`, `RELAY_BIND` và `RELAY_DIR` (mặc định `relay-data`). Chỉ chạy một tiến trình cho mỗi thư mục dữ liệu.

</details>

## Phát triển

Dùng Node.js 24, chạy `npm ci` rồi `npm start`. Kiểm tra giao diện bằng `npm run smoke`. Chạy `npm test` để kiểm tra logic đồng bộ hoặc `firebase emulators:exec --only firestore --project demo-buildrelay "npm test"` để kiểm tra cả giao dịch với Firestore giả lập. Đóng gói bằng `npm run win` trên Windows (dùng trình biên dịch C# của .NET Framework 4.x x64 cho bộ cài) hoặc `npm run mac` trên macOS. File xuất ở `release/v0.12.19/`.

Trước khi phát hành, chạy `npm run maps -- <đường-dẫn-bộ-cài>` cho từng EXE và DMG cuối cùng. Đăng tệp `.brmap` cạnh từng bộ cài trên GitHub Releases, kèm `SHA256SUMS.txt`. Tạo lại bản đồ nếu thay đổi hoặc ký lại bộ cài.

Bản phân phối mặc định dùng Firebase của BuildRelay. Để triển khai Firebase riêng, tạo Web App, bật Google Sign-In, thay `firebase-config.json` bằng cấu hình Web App và tạo Firestore. Chạy `npm run bundle`, sau đó `firebase deploy --only firestore:rules,hosting --project PROJECT_ID`. Đảm bảo miền PROJECT_ID.web.app có trong Authorized domains. Trang đăng nhập chuyển kết quả về cổng loopback ngẫu nhiên trên máy mở app.
