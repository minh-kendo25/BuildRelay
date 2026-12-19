<div align="center">
  <img src="docs/icon.png" width="85" alt="">
  <h1>BuildRelay</h1>
  <p><strong>Giao việc cho AI ở một máy. Nhận báo cáo từ máy kia ngay trong cuộc trò chuyện.</strong></p>
  <p><strong><a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Bản mới nhất · v0.12.0</a></strong> · 19/12/2026 · <a href="https://github.com/minh-kendo25/BuildRelay/releases">Tất cả phiên bản</a></p>
  <p>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-Windows-x64.exe"><img alt="Tải Windows x64 EXE" src="https://img.shields.io/badge/↓%20Windows%20x64-EXE-4966e4?style=for-the-badge"></a>
    <a href="#cai-mac"><img alt="Hướng dẫn và tải BuildRelay cho Mac" src="https://img.shields.io/badge/Mac-Hướng%20dẫn%20và%20tải%20DMG-168969?style=for-the-badge&amp;logo=apple&amp;logoColor=white"></a>
    <a href="https://buildrelay-oceandev.firebaseapp.com/mobile/"><img alt="Mở trên điện thoại" src="https://img.shields.io/badge/Điện%20thoại-Mở%20web-785fe4?style=for-the-badge"></a>
  </p>
  <p><a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Ghi chú phát hành</a> · <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/SHA256SUMS.txt">SHA-256</a> · <a href="https://theoceandev.com/">The Ocean Dev</a></p>
</div>

> **Windows · v0.12.0** — Nếu thoát rồi mở lại vẫn thấy bản cũ, hãy lưu công việc, đóng BuildRelay và [chạy bộ cài v0.12.0 một lần](https://github.com/minh-kendo25/BuildRelay/releases/download/v0.12.0/BuildRelay-Windows-x64.exe). Không cần gỡ ứng dụng. Các bản cập nhật tiếp theo có nút **Cài và mở lại**.

## Hộp báo cáo · v0.12.0

![BuildRelay hiển thị báo cáo hai chiều trên Windows và Mac trong bài thử LAN](docs/reports.png)

> “Nhờ Codex bên Mac kiểm tra dự án này đang dừng ở đâu rồi báo lại cho tôi.”

AI trên máy gửi tìm đúng máy đã bật tự nhận, chuyển câu hỏi, chờ kết quả và xác nhận đã đọc. **Hộp báo cáo** hiển thị hoạt động của từng dự án. Các màn hình cũ nằm trong **Công cụ dự án**.

**Thiết lập một lần** trên mỗi máy nhận. Mở cùng dự án qua Google hoặc LAN, bật quyền AI đọc và ghi, chọn nền tảng ở **Tự nhận trên máy này** và duyệt đúng thư mục Git. Giữ BuildRelay chạy trên cả hai máy. Nếu đã bật, các quyền cũ vẫn có hiệu lực cho đúng thư mục đó. Máy gửi dùng MCP đã kết nối lại sau nâng cấp hoặc CLI từ thư mục đã liên kết.

| AI cần làm | MCP | CLI sau `--cli` |
| --- | --- | --- |
| Xem máy nhận và báo cáo | `reports` | `reports` |
| Gửi một lần | `dispatch` | `dispatch --title "Kiểm tra tiến độ"` |
| Chờ kết quả theo mã việc | `reports` | `reports --id UUID --seconds 40` |
| Xác nhận đã đọc | `acknowledge_report` | `ack --id UUID --revision N` |

CLI tự xác định dự án nếu thư mục hiện hành thuộc đúng một dự án đã chia sẻ. Ở nơi khác, thêm `--project UUID`. Khi có nhiều đích, chọn theo `--device UUID` và `--platform Android|iOS`. Máy đã bật tự nhận có thể đang ngoại tuyến. Trạng thái `ready` là đang xếp hàng, `running` là máy đích đã nhận. Chỉ xác nhận khi đã đọc kết quả `done`. Khi hết thời gian chờ, tiếp tục tra cùng mã việc.

Máy nhận dùng Codex CLI đã đăng nhập ChatGPT và hạn mức sẵn có để phân tích tóm tắt Git và dữ liệu dự án. Tắt tự nạp và chi tiêu vượt hạn mức. Luồng này không chạy lệnh tùy ý, tự kéo mã, sửa tệp hay build. Giữ hai thư mục Android và iOS độc lập. Việc thay đổi mã cần duyệt riêng.

## Tự nhận trên Mac · v0.11.2

Cập nhật máy nhận lên **v0.11.2** nếu đã tìm thấy Codex nhưng vẫn chưa có báo cáo. BuildRelay kiểm tra các tùy chọn dòng lệnh trước khi gửi yêu cầu. Với CLI cũ từ chối `--no-subagents`, ứng dụng kiểm tra `--disable multi_agent` và trạng thái tắt công cụ chạy lệnh. Nếu không xác nhận được, ứng dụng dừng.

BuildRelay tìm Codex CLI trong **ChatGPT.app** và **Codex.app** ở thư mục Ứng dụng của máy hoặc của người dùng. Nếu không tìm được, bấm **Chọn ứng dụng hoặc CLI…** và chọn bản đã cài từ OpenAI. Kiểm tra tên dự án, nền tảng, thư mục Git và đường dẫn CLI trước khi xác nhận.

- **Thử lại một tin đang chờ** trên Mac bằng cách mở đúng dự án → **Trạm AI → Hộp thư** → chọn tin Codex chưa ghép → bật **Tự nhận · Chỉ đọc** ngay trong tin đó. Nếu đã bật ở phiên khác, gửi một tin mới để kiểm tra.
- **Thực hiện** cần một phiên AI nhận việc qua MCP. **Phân tích** hoặc **Review** mới đủ điều kiện tự nhận khi gửi đích danh máy đã bật và duyệt sau thời điểm bật.
- Nếu máy chưa có CLI, xem [hướng dẫn chính thức của OpenAI](https://github.com/openai/codex#installing-and-running-codex-cli). Dùng tài khoản ChatGPT và kiểm tra hạn mức trước khi bật.

## Không gian theo dự án · v0.11.0

![Tổng quan dự án với các bản build Android và iOS riêng biệt](docs/workspace.png)

Chọn dự án bên trái. Tên và biểu tượng ở đầu cửa sổ cho biết bạn đang làm việc với dự án nào. Số bên cạnh tên là tổng số việc chờ duyệt và tin trong hộp thư.

| Bạn muốn | Mở |
| --- | --- |
| Xem tiến độ Android và iOS | **Tổng quan** → chọn từng nền tảng |
| Quản lý việc, phiên bản và tài liệu | **Công việc**, **Bản build**, **Ghi chú** |
| Kiểm tra phiên đang chạy hoặc duyệt việc | **Điều phối AI** |
| Nhắn đúng máy và đọc phản hồi | **Trạm AI → Hộp thư** |
| Đổi quyền AI của dự án | Nhấn nhãn bên cạnh cần gạt ở đầu cửa sổ |
| Xem các máy và phiên của nhiều dự án | **Dùng chung → Thiết bị** hoặc **Tất cả phiên AI** |

Trong **Thiết bị**, kiểm tra ô **Dự án** trước khi bấm **Nhắn AI** hoặc **Giao việc**. Dùng `Ctrl K` hoặc `⌘ K` để tìm nhanh dự án và nội dung của dự án đang mở.

## Codex tự nhận báo cáo · v0.10.0

1. Cập nhật cả hai máy. Trên máy nhận, đăng nhập Codex CLI bằng ChatGPT, tắt tự nạp và chi tiêu vượt hạn mức. Chỉ dùng với máy và phòng tin cậy.
2. Chọn dự án, bật **Kết nối AI → Ghi và điều phối**. Mở **Trạm AI → Codex**, chọn đúng nền tảng và **Máy này**. Nếu có tin đang chờ, mở tin đó trong **Hộp thư** trước.
3. Bật **Tự nhận · Chỉ đọc**, chọn thư mục gốc Git đúng nền tảng rồi xác nhận. Giữ BuildRelay mở. Mỗi máy chỉ xử lý một lượt tự động tại một thời điểm.
4. Trên máy gửi, chọn đúng thiết bị và gửi tin vào **Phiên mới**. Hoặc dùng **Giao việc → Codex → Phân tích** rồi duyệt. Máy đích tự trả lời trong cùng luồng hoặc ghi kết quả vào bước tương ứng.

Mỗi lượt tạo một phiên Codex CLI tạm. Phiên đã ghép thủ công vẫn dành cho người đang lắng nghe. Chế độ tự nhận xử lý tin Codex mới chưa ghép, tin đang chọn khi bật và bước Phân tích hoặc Review được duyệt sau khi bật. Thực hiện, sửa mã, build và kiểm thử vẫn cần thao tác riêng.

Codex nhận câu hỏi, dữ liệu BuildRelay trong phạm vi dự án và tóm tắt Git gồm nhánh, tiêu đề commit, số thay đổi đã theo dõi và tên tệp. Báo cáo không xác nhận nội dung mã nguồn hay kết quả chạy thử mới. Tắt cần gạt để ngừng nhận.

Không dùng API key hoặc mua tín dụng. Codex có thể tính vào hạn mức ChatGPT. BuildRelay dừng khi không xác minh được hạn mức hoặc có cửa sổ sử dụng đã đạt 95%. Đây là kiểm tra trước lượt chạy. Nếu tài khoản còn tín dụng, [Codex có thể tự dùng tín dụng](https://help.openai.com/en/articles/12642688) khi vượt hạn mức trong lượt chạy.

## Hộp thư và ghép phiên AI · v0.9.2

**Hai máy có thể dùng hai tài khoản Codex khác nhau.** Cập nhật cả hai máy, khởi động lại MCP BuildRelay và mở đúng dự án trong cùng phòng LAN, cùng tài khoản Google trên BuildRelay hoặc cùng máy chủ riêng.

1. **Máy gửi** mở **Thiết bị → Nhắn AI**, chọn trợ lý và nền tảng. Dùng **Phiên mới** để đặt tên, rồi gửi tin.
2. **Máy nhận** mở **Trạm AI → Hộp thư** và chọn tin. Có thể **Trả lời tay** ngay để kiểm tra kết nối.
3. Để AI trả lời, bật **Kết nối AI → Ghi và điều phối** cho dự án trên máy nhận. Bấm **Prompt ghép phiên** và dán vào đúng một cuộc trò chuyện của trợ lý có MCP BuildRelay. Với tin đang chờ từ bản cũ, chọn **Ghép tin cũ**.
4. **Máy gửi** chọn lại tên và mã phiên đó cho các tin sau. Khi AI dừng lắng nghe, dán lại prompt trong cùng cuộc trò chuyện.

| Trạng thái | Ý nghĩa |
| --- | --- |
| Chờ máy xác nhận | Đã lưu vào hàng đợi. Kiểm tra thiết bị và không gian làm việc nếu chờ lâu. |
| Máy đã nhận | BuildRelay trên thiết bị đích đã nhận tin. AI có thể chưa mở. |
| Đã ghép | Trợ lý từng xác nhận đúng mã phiên. Trạng thái này vẫn còn khi trợ lý dừng lắng nghe. |
| AI đã nhận | Phiên đã nhận xử lý. Phản hồi sẽ hiện trong luồng tin và Hộp thư của máy gửi. |

Tên phiên do bạn đặt. BuildRelay không đọc danh sách hội thoại cá nhân và không tự đánh thức phiên Codex cũ. Chỉ dán mỗi prompt vào một cuộc trò chuyện. Các máy cùng không gian làm việc vẫn chia sẻ dữ liệu dự án. Mã phiên giúp chuyển tin đúng nơi, không phải mật khẩu.

<details>
<summary>Xem một tin đến từ máy khác</summary>

![Tin thử nghiệm từ Mac trong Hộp thư trên Windows](docs/inbox.png)

</details>

## Thiết bị · v0.9.0

![Ba máy trong phòng thử nghiệm LAN trên Windows](docs/devices.png)

Cập nhật **tất cả máy** lên v0.9.0 trước khi giao việc cho một thiết bị cụ thể. Mở **Thiết bị → Đổi tên** để đặt tên dễ nhận biết. Mỗi bản cài có mã riêng, kể cả khi hai máy có cùng tên hoặc cùng hệ điều hành.

| Cách kết nối | Thiết lập | Theo dõi |
| --- | --- | --- |
| **Chung mạng LAN** | Một máy chọn **Tạo phòng**, chọn địa chỉ Wi-Fi hoặc Ethernet và **Sao chép mã mời**. Những máy khác chọn **Nhập mã mời**. | Danh sách cập nhật mỗi 3 giây qua mạng nội bộ. Chỉ tải lại danh sách dự án khi dữ liệu đổi. |
| **Khác mạng** | Đăng nhập cùng tài khoản Google trên từng máy. | Firebase nhận trạng thái khi mở app và khi có yêu cầu kiểm tra. Mở **Thiết bị** hoặc bấm **Kiểm tra** để làm mới. |

Chọn dự án rồi mở thẻ máy đích và bấm **Giao việc** hoặc **Nhắn AI**. Chọn tên máy kèm mã trong danh sách để gửi đích danh. Khi giao việc, chọn Windows hoặc Mac chung để máy phù hợp nhận trước. Tin nhắn mới luôn gửi tới một thiết bị cụ thể. Tín hiệu MCP cho biết trợ lý đang kết nối ở máy đó. Để xử lý yêu cầu, phiên AI vẫn cần lắng nghe đúng dự án.

<details>
<summary>Dữ liệu, mã mời và hạn mức</summary>

- Phòng LAN dùng HTTPS trên IPv4 nội bộ, cổng TCP 45861. Giữ máy tạo phòng mở và kết nối cùng mạng. Không cần Google hoặc máy chủ bên ngoài. Nếu mạng chặn liên lạc giữa các thiết bị hoặc máy giữ phòng đổi IP, bấm **Đổi địa chỉ LAN** trên máy giữ phòng, chọn IP Wi-Fi hoặc Ethernet rồi sao chép mã mời mới.
- Người có mã mời và truy cập được máy giữ phòng có quyền đọc, sửa toàn bộ dự án trong phòng. Chỉ gửi mã riêng cho thiết bị tin cậy. Đóng phòng để vô hiệu hóa mã. Mở lại ứng dụng sau khi thoát thông thường sẽ kết nối lại phòng đã lưu.
- Dự án phòng LAN lưu trên máy giữ phòng, tách riêng khỏi Google và danh sách cục bộ cá nhân. Khi tạo lại phòng trên cùng máy, dữ liệu phòng cũ vẫn còn. Không tự nhập dự án Google vào LAN. Mã nguồn và đường dẫn thư mục ở lại từng máy.
- Trên Firebase, lần kiểm tra thủ công cách nhau ít nhất 30 giây trên mỗi máy. Một lần kiểm tra thường ghi một yêu cầu và tối đa một phản hồi từ mỗi máy khác đang mở. Sau 60 giây chưa có tín hiệu mới, trạng thái trở về **Chưa xác nhận**. Hạn mức Firebase vẫn dùng chung cho tất cả tài khoản.
- Chế độ kết nối được chọn thủ công. Trang điện thoại và Web Push vẫn cần Google. Không có bước tự chuyển dữ liệu LAN lên Firebase khi mất mạng.

</details>

## Trạm AI · v0.8.0

![Trò chuyện theo dự án, nền tảng và máy nhận](docs/studio.png)

| Muốn làm gì? | Mở ở đâu? |
| --- | --- |
| Nhắn cho Codex, Claude Code hoặc Antigravity | Trong **Trò chuyện**, chọn trợ lý, Android hoặc iOS và máy nhận. Trên máy nhận, bật **Kết nối AI** và quyền ghi cho đúng dự án. Dán **Prompt ghép phiên** vào phiên MCP đang mở. |
| Chia việc cho nhiều trợ lý | Chọn vai trò trong **Năng lực**. Mở **Điều phối AI → Giao việc → Tự phân công**. Bật thêm review và kiểm thử nếu cần. Thuật toán xét vai trò được chọn, công việc đang chạy và kết quả trước đó. Kiểm tra tên từng trợ lý trước khi duyệt. |
| Chạy build hoặc xem log | Trên máy có mã nguồn, chọn thư mục tại **Tổng quan**, sau đó **Build & log → Cấp quyền một lượt**. Từ máy còn lại hoặc mục **Build** trên điện thoại, bấm **Bắt đầu** trong 30 phút. |
| Nhận thông báo khi đóng trang | Chọn một máy tính làm máy gửi trong **Cài đặt → Báo tin trên điện thoại**, rồi chọn **Bật báo tin** trên [điện thoại](https://buildrelay-oceandev.firebaseapp.com/mobile/). Giữ BuildRelay mở trên máy gửi. Dùng **Gửi thử** để kiểm tra. |
| Xem token và chi phí | Mục **Sử dụng** cộng số liệu mà AI đã gửi theo từng dự án. Dấu gạch ngang biểu thị thiếu dữ liệu. Số liệu này không dùng để đối soát hóa đơn. |

<details>
<summary>Trò chuyện, cấp quyền và giới hạn của phiên AI</summary>

Khi chưa có ai nhận, tin nằm trong hàng đợi. Hủy sẽ chặn việc ghi câu trả lời muộn. Để dừng tác vụ bên ngoài, hãy kiểm tra trực tiếp trong trợ lý.

- MCP dùng `connect_chat` một lần theo prompt, rồi `wait_for_chat`, `claim_chat` và `reply_chat` với cùng `sessionId`. Mỗi lần chờ tối đa 45 giây và chỉ đọc dữ liệu trên máy. Kết nối cần quyền ghi cho dự án đã chọn.
- CLI dùng `messages --session UUID`, `chat-claim` và `reply`. Dùng mã từ prompt và revision mới sau khi nhận tin. Bỏ mã khi đọc hàng đợi cũ chưa ghép. Xem `--cli help` để biết các tham số còn lại.
- Với `reply_chat` và `finish_job`, chỉ báo `usage` khi biết số token đầu vào, đầu ra của lượt đó. Trường `usd` là tùy chọn. Trên CLI dùng `--input`, `--output`, `--usd`.
- BuildRelay không điều khiển cửa sổ hay tự mở phiên suy luận của dịch vụ bên ngoài. Hãy kiểm tra hạn mức của trợ lý trước khi sử dụng. Tin nhắn được lưu theo dự án. Tránh gửi mật khẩu hoặc mã nguồn nhạy cảm.

</details>

<details>
<summary>Chuẩn bị máy build và xem trực tiếp</summary>

- Android dùng Gradle Wrapper ở thư mục gốc, module `app`, tác vụ `:app:assembleDebug` cho APK hoặc `:app:bundleRelease` cho AAB. Chuẩn bị sẵn phiên bản Gradle, SDK và dependency. Gradle chạy với `--offline`. Wrapper và script của dự án vẫn có thể truy cập mạng. AAB cần cấu hình ký trên máy để phát hành.
- IPA cần Mac với Xcode, scheme, `ExportOptions.plist` trong thư mục đã chọn và thông tin ký hợp lệ có sẵn. Tệp được xuất vào `build/BuildRelay/<mã lượt>`. BuildRelay không mua tài khoản hay chứng chỉ.
- Tệp đầu ra ở lại máy build. Kết quả nằm trong **Build & log**. Chỉ cấp quyền cho thư mục tin cậy vì công cụ build sẽ chạy mã của dự án. Mỗi quyền gắn với một lượt trên máy đích và hết hiệu lực khi thoát ứng dụng. Mỗi lượt chạy tối đa 30 phút.
- **Xem trực tiếp** truyền đầu ra của build hoặc dòng mới của tệp `.log` / `.txt` đã chọn. Cần hai desktop đang mở. Không có lệnh shell tùy ý. WebRTC dùng STUN, không thuê TURN. Một số mạng chặn kết nối trực tiếp. Dữ liệu bắt tay có thể chứa địa chỉ mạng. Phần cuối log, tối đa 2.000 ký tự, lưu cùng kết quả. Bộ lọc chỉ nhận diện một số mẫu nhạy cảm.
- Báo tin dùng Web Push, khóa bí mật lưu trên máy gửi. Trên iPhone, thêm trang vào Màn hình chính rồi mở từ biểu tượng. Nếu đổi máy gửi, tắt và bật lại báo tin trên từng điện thoại. Thông báo chỉ ghi loại hoạt động. Có thể gộp các thay đổi dồn dập.

</details>

![Điều phối AI với hai phiên trùng việc và một yêu cầu chờ duyệt](docs/control.png)

## Điều phối AI

| Mục | Cách dùng |
| --- | --- |
| Hoạt động | Lọc theo dự án hoặc xem tất cả. Bấm vào số liệu để xem việc đang chạy, việc chờ duyệt và những phiên trùng việc. |
| Giao việc | Chọn dự án, Android hoặc iOS, Windows hoặc Mac và trợ lý. Có thể thêm người review và kiểm thử. |
| Tính năng | Đối chiếu trạng thái có kèm căn cứ. **Nhờ AI kiểm tra** tạo yêu cầu phân tích một repo. Lặp lại với nền tảng còn lại rồi bấm **Giao AI** ở hàng cần xử lý. |
| Bộ nhớ | Ghim quyết định, quy ước, lỗi đã sửa và ghi chú bàn giao theo dự án. Chọn **Chung** khi muốn cả hai nền tảng cùng sử dụng. |
| [Điện thoại](https://buildrelay-oceandev.firebaseapp.com/mobile/) | Đăng nhập cùng tài khoản Google để duyệt, từ chối, thu hồi yêu cầu chưa nhận, xem các phiên và kết quả build. Bật Web Push trong **Cài đặt → Báo tin trên điện thoại** để nhận tin khi đóng trang. |

### Gửi từ Windows sang Mac

1. Cập nhật BuildRelay trên hai máy, đăng nhập cùng tài khoản Google hoặc kết nối cùng máy chủ riêng. Chọn thư mục Git trên từng máy. Gạt **Kết nối AI** ở hàng tên của đúng dự án trên máy dùng AI. Kết nối lại MCP sau khi nâng cấp.
2. Trên Windows, chọn **Điều phối AI → Giao việc → iOS → Mac**. Chọn trợ lý. Nếu cần, bật **Thêm bước review và kiểm thử**. Xem kỹ yêu cầu và duyệt trên desktop hoặc điện thoại. Các bước dùng cùng máy và cùng nền tảng.
3. Trên Mac, mở BuildRelay. Chọn yêu cầu trong **Hàng đợi → Prompt nhận việc** rồi dán vào trợ lý đã kết nối. Hoặc chọn **Nhận việc** để tạo prompt chờ tối đa 45 giây. Máy tắt vẫn giữ việc chưa nhận trên dịch vụ đồng bộ. Khi chỉ chọn hệ điều hành, phiên hợp lệ đầu tiên nhận việc sẽ giữ bước đó. Chọn tên máy để chỉ định thiết bị.
4. Mỗi bước trả một tóm tắt. Thành công thì bước sau được mở. Nếu thất bại, xem báo cáo, xử lý lỗi rồi chọn **Giao lại** và duyệt lại. Dừng trợ lý cũ trước khi giao lại việc đang chạy. Đóng yêu cầu không dừng tiến trình của trợ lý bên ngoài.

<details>
<summary>Chi phí và quyền truy cập</summary>

- Tự nhận Codex mặc định tắt. Khi bật, mỗi lượt báo cáo dùng Codex CLI với tài khoản ChatGPT đã đăng nhập trên máy nhận. Xem hướng dẫn đầu trang.
- Để hoàn thành việc không cần AI, mở yêu cầu đã duyệt trên máy nhận, chọn **Nhập kết quả**, điền tóm tắt và chọn trạng thái. Lịch sử ghi rõ bước nào nhập tay.
- Dự án Firebase mặc định dùng gói Spark. Khi Firestore báo giới hạn tài nguyên, bản desktop dừng đồng bộ, giữ danh sách đang hiển thị và báo khi chưa thể lưu. Chọn **Cài đặt → Thử đồng bộ lại** sau khi hạn mức phục hồi. Dữ liệu cục bộ độc lập với tài khoản đồng bộ.
- BuildRelay bỏ qua báo cáo phiên trùng nội dung khi đồng bộ với Google. Tải ban đầu vẫn đọc toàn bộ dữ liệu của tài khoản. Số người dùng có thể phục vụ phụ thuộc vào lượng dữ liệu và tần suất truy cập. [Xem hạn mức Firestore](https://firebase.google.com/docs/firestore/quotas).
- Bộ nhớ, yêu cầu, bằng chứng và báo cáo được lưu theo dự án. Chỉ gửi tóm tắt, giữ mã nguồn và thông tin bí mật ngoài biểu mẫu. Mã QR chỉ chứa địa chỉ trang điện thoại. Trang này sử dụng dữ liệu Google, chưa kết nối với máy chủ riêng.
- Khi tự host, cập nhật cả `server.cjs` lên v0.8.0 để nhận các loại dữ liệu mới. Bộ cài và máy chủ không tự thêm dự án mẫu.

</details>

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

## Bắt đầu trên hai máy

1. **Cài ứng dụng**
   - **Windows** · Đóng BuildRelay, mở tệp `.exe` và chọn thư mục cài đặt.
   - **Mac** · [Chọn bản tải và xem cách mở lần đầu](#cai-mac).
2. **Đăng nhập Google** trên hai máy bằng cùng tài khoản. Giữ BuildRelay mở trong lúc chọn tài khoản. Dự án đã tạo trên máy sẽ tự đồng bộ khi đăng nhập lần đầu. Nếu đã đăng nhập từ bản cũ, chỉ cần mở bản mới. Khi thấy **Đã đồng bộ**, bạn có thể xem dự án trên máy còn lại.
3. **Chọn thư mục** cho từng nền tảng trên máy tương ứng. Hai repo giữ lịch sử Git riêng. Khi ghi build, BuildRelay đọc tên nhánh từ thư mục đã chọn.
4. **Ghi build** để lưu phiên bản, số build và kết quả. Thêm việc hoặc ghi chú để máy kia biết bước tiếp theo. Dùng `Ctrl K` hoặc `⌘ K` để tìm.

**Dữ liệu đã nhập trước khi đăng nhập**

- BuildRelay ghi nhớ tài khoản Google đầu tiên cho từng dự án. Đổi tài khoản không chuyển các dự án đã liên kết. Hai dự án trùng tên vẫn tách riêng.
- Công việc, ghi chú, bản build và phiên AI đi cùng dự án. Đăng xuất để xem lại bản cục bộ trên máy gốc. Bản này không tự nhận thay đổi từ Google.
- Nếu bạn sửa cả hai bản, BuildRelay giữ nguyên dữ liệu trên Google và báo **Có khác biệt**. Bản đã xóa trên Google không được nhập lại. Khi kết nối gặp lỗi, vào **Cài đặt → Thử đồng bộ lại**.

> **Bản thử nghiệm** · Bộ cài Windows chưa ký số. [Hướng dẫn mở bản Mac lần đầu](#cai-mac).
>
> Khi nâng cấp từ 0.1.0, hãy bật lại chia sẻ cho từng dự án.

## Cập nhật ứng dụng

**Windows từ v0.6.1** · Lưu công việc và đóng cửa sổ BuildRelay. Nếu bộ cài phát hiện kết nối AI cũ giữ tệp trong thư mục đích, chọn **OK** để ngắt riêng kết nối đó. Bạn có thể giữ Codex mở. Kết nối lại MCP sau khi cập nhật.

Khi có Node.js 20 trở lên trong thư mục cài đặt mặc định của Windows, cấu hình MCP mới chạy bằng Node riêng để tránh giữ tệp ứng dụng. Với kết nối cũ, vào **Kết nối AI** và sao chép prompt mới để cập nhật cấu hình cho từng dự án. Máy chưa có Node vẫn dùng được MCP qua Electron đi kèm.

BuildRelay kiểm tra GitHub Releases khi khởi động và mỗi 6 giờ trong lúc chạy. Chọn **Tải bản mới** để mở gói phù hợp với máy trong trình duyệt, hoặc **Để sau** để hoãn thông báo phiên bản đó 24 giờ. Bạn có thể kiểm tra bất cứ lúc nào trong **Cài đặt → Kiểm tra cập nhật**.

Vào **Cài đặt** để bật tự cập nhật. BuildRelay xác minh kích thước và SHA-256 của bộ cài từ GitHub Releases. Trên Windows, từ **v0.9.3**, chọn **Cài và mở lại** để cập nhật ngay hoặc **Cài khi thoát** khi đã bật tự cập nhật. Nếu mở ứng dụng trong lúc đang cài, trình cập nhật sẽ mở lại sau khi xác nhận phiên bản mới. Nếu thất bại, lần mở tiếp theo sẽ hiện thông báo và tùy chọn tải thủ công. Tắt tự cập nhật trước khi thoát để hủy lượt cài tự động. Trên Mac, mở DMG đã tải rồi kéo BuildRelay vào Applications.

Khi repo còn riêng tư, cài GitHub CLI và đăng nhập bằng `gh auth login` trên từng máy có quyền đọc repo. Trình duyệt cần đăng nhập GitHub để tải bản riêng tư. Khi repo công khai, app tự kiểm tra qua API công khai.

## Dán prompt vào AI

Chọn dự án, bấm vào nhãn AI bên cạnh cần gạt ở đầu cửa sổ, chọn trợ lý và phạm vi Android, iOS hoặc Chung rồi sao chép prompt. Khi kết nối đang tắt, nút **Bật kết nối và sao chép prompt** thực hiện cả hai bước. ChatGPT web nhận bản tóm tắt riêng. Dán vào cuộc trò chuyện của đúng dự án trên cùng máy. Sao chép lại khi mở phiên mới.

| Trợ lý | Prompt cung cấp |
| --- | --- |
| Codex | Cấu hình MCP dạng TOML và mã phiên riêng |
| Claude Code | Hướng dẫn cấu hình cục bộ ở dự án hiện tại |
| Antigravity, Claude Desktop | Cấu hình JSON để gộp vào `mcpServers` |
| ChatGPT | Bản tóm tắt tại thời điểm sao chép với build, việc còn dở và phiên gần đây |

Nếu trợ lý thiếu quyền cấu hình, mở **Cấu hình MCP thủ công** để sao chép. Sau khi thêm server, có thể cần khởi động lại trình AI. Mỗi cấu hình trỏ tới một dự án cụ thể. Bộ lọc Android/iOS trong prompt định hướng câu hỏi, quyền đọc MCP áp dụng cho cả dự án.

<table>
<tr><td width="50%"><img src="docs/ai.png" alt="Chọn trợ lý và sao chép prompt"></td><td width="50%"><img src="docs/sessions.png" alt="Hai phiên báo cùng sửa một file"></td></tr>
<tr><td><b>Kết nối AI</b> · Xem từng trợ lý và giờ phản hồi gần nhất.</td><td><b>Phiên AI</b> · Xem trợ lý, máy, việc đang làm và cảnh báo trùng việc.</td></tr>
</table>

### AI đã kết nối chưa?

Khi bật AI, tín hiệu của dự án đang chọn nằm ngay dưới dòng quyền truy cập. Mở **Kết nối AI** để xem tên trợ lý, MCP hoặc CLI và giờ nhận tín hiệu trên máy này. Sau khi nâng cấp, khởi động lại MCP và dán prompt mới để trợ lý kiểm tra kết nối.

| Tín hiệu | Ý nghĩa |
| --- | --- |
| Chờ phản hồi | Đã cho phép truy cập. Chưa có trợ lý phản hồi. |
| Đã kết nối | Một hoặc nhiều phiên MCP vừa phản hồi. BuildRelay kiểm tra mỗi 15 giây. |
| Mất tín hiệu / Đã ngắt | Không nhận phản hồi trong 45 giây hoặc MCP đã đóng phiên. |
| Đã gọi CLI | Một lệnh vừa chạy thành công. CLI thoát sau mỗi lệnh. |

Tín hiệu được xử lý cục bộ và tự hết hạn. Tên do phần mềm kết nối cung cấp. Tắt chia sẻ, đổi tài khoản hoặc khởi động lại app sẽ xóa trạng thái cũ. Các lần kiểm tra không ghi Firestore. ChatGPT web chỉ nhận bản tóm tắt. Mở **Phiên AI** để xem các công việc trợ lý đã báo cáo.

### Ghi trực tiếp bằng MCP và CLI

Gạt **Kết nối AI** ở đầu cửa sổ để bật hoặc tắt truy cập cho dự án đang chọn. Bấm vào tên mục để đổi quyền **Ghi và điều phối**. Với kết nối mới, quyền này bật sẵn.

| Quyền của dự án | AI được phép làm gì |
| --- | --- |
| Tắt | Không thể truy cập dự án qua MCP hoặc CLI. |
| AI · Chỉ đọc | Xem dữ liệu và báo trạng thái phiên. |
| AI · Đọc và ghi | Thêm hoặc cập nhật dữ liệu, gửi yêu cầu, nhận việc đã duyệt và báo kết quả. |

App ghi nhớ lựa chọn **Chỉ đọc** khi kết nối lại, kể cả với dự án đang chỉ đọc ở bản cũ. Tắt kết nối hoặc chuyển tài khoản sẽ thu hồi quyền truy cập. Việc duyệt yêu cầu và cấp quyền sửa mã nguồn vẫn tách riêng.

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

### Khi nhiều AI chạy đồng thời

Mở BuildRelay để đồng bộ trạng thái. Các phiên chủ động gửi cập nhật qua MCP sẽ xuất hiện trong **Tất cả phiên AI**. Sau 10 phút không có thay đổi, phiên hiện **Chưa cập nhật**. Mở **Kết nối AI** để xem tín hiệu MCP. Hai phiên đang làm cùng dự án, cùng phạm vi và trùng tên việc hoặc đường dẫn file sẽ có cảnh báo.

<details>
<summary><strong>Các công cụ MCP và dữ liệu chia sẻ</strong></summary>

- `list_projects` xác nhận dự án của kết nối. Cấu hình có ID cố định dùng ID đó. Kết nối cũ có thể nhận diện thư mục hiện tại nếu tìm được một dự án phù hợp.
- `check_connection` nhận `projectId` và tùy chọn `agent`. CLI tương ứng là `--cli ping --project <UUID> --agent Codex`. Chỉ coi lần kiểm tra thành công khi nhận `connected: true` và đúng `projectId`. Phản hồi có thêm `agent`, `transport`, `writable` và `confirmedAt`. Nếu app đã đóng hoặc chưa phản hồi sau 8 giây, kiểm tra sẽ báo lỗi.
- `project_status` nhận `projectId`, tùy chọn `platform` và `limit` từ 1 đến 50. Kết quả gồm build, công việc, ghi chú và phiên AI. Kiểm tra `syncedAt` để biết thời điểm cập nhật.
- `session_update` gửi mã phiên, trợ lý, nền tảng, trạng thái, việc và các đường dẫn tương đối. BuildRelay xử lý cập nhật khi đang mở. AI có thể báo `working`, `waiting` hoặc `done`.
- Tên nhánh, ghi chú, thông tin build và trạng thái phiên đã ghi có thể đồng bộ. Mã nguồn, APK, IPA và đường dẫn thư mục gốc nằm trên máy. Cấu hình MCP trong prompt chứa đường dẫn cục bộ tới ứng dụng và tệp trạng thái. Dùng **Xem prompt** để kiểm tra trước khi gửi.

</details>

## Máy chủ riêng

Một tiến trình Node.js 24 chạy `server.cjs` phục vụ một workspace chung. Đặt biến môi trường `RELAY_TOKEN` bằng chuỗi ngẫu nhiên riêng (ít nhất 32 ký tự), rồi chạy `npm run server`. Mặc định server lắng nghe tại 127.0.0.1:8787. Có thể đặt `PORT`, `RELAY_BIND` và `RELAY_DIR` (mặc định `relay-data`). Chạy một tiến trình cho mỗi thư mục dữ liệu.

Đặt reverse proxy HTTPS trước server để truy cập từ máy khác. Trong **Cài đặt → Máy chủ riêng**, nhập URL gốc HTTPS và token trên hai máy. Máy cục bộ hỗ trợ http://127.0.0.1:8787. Mọi người có token đều đọc và sửa được dữ liệu workspace. App kiểm tra thay đổi mỗi 7 giây.

## Phát triển

Dùng Node.js 24, chạy `npm ci` rồi `npm start`. Kiểm tra giao diện bằng `npm run smoke`. Chạy `npm test` để kiểm tra logic đồng bộ hoặc `firebase emulators:exec --only firestore --project demo-buildrelay "npm test"` để kiểm tra cả giao dịch với Firestore giả lập. Đóng gói bằng `npm run win` trên Windows (dùng trình biên dịch C# của .NET Framework 4.x x64 cho bộ cài) hoặc `npm run mac` trên macOS. File xuất ở `release/v0.12.0/`.

Bản phân phối mặc định dùng Firebase của BuildRelay. Để triển khai Firebase riêng, tạo Web App, bật Google Sign-In, thay `firebase-config.json` bằng cấu hình Web App và tạo Firestore. Chạy `npm run bundle`, sau đó `firebase deploy --only firestore:rules,hosting --project PROJECT_ID`. Đảm bảo miền PROJECT_ID.web.app có trong Authorized domains. Trang đăng nhập chuyển kết quả về cổng loopback ngẫu nhiên trên máy mở app.
