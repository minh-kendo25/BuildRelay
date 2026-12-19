# Rà soát BuildRelay v0.12.11

So sánh với v0.12.10. Đã lập danh sách 89 tệp được Git quản lý, phân tích cú pháp 62 tệp JavaScript và CSS, kiểm tra các điểm vào desktop, CLI, MCP, web, luồng dữ liệu và bộ cài. Mục tiêu là giữ luồng AI giao việc, người dùng duyệt, máy đích nhận và báo cáo. Các số đo dưới đây dùng dữ liệu giả lập trên Windows.

| Phép đo | Trước | Sau |
| --- | ---: | ---: |
| HTML do reportPage tạo khi đóng lịch sử, ký tự | 1.965.140 | 1.250 |
| Thời gian tạo chuỗi HTML, trung vị 11 lượt | 4,99 ms | 0,51 ms |
| CSS desktop, byte | 38.624 | 25.813 |
| app.asar, byte | 4.027.924 | 3.186.489 |

Bài đo dùng một dự án, một thiết bị, 3.000 tin đã hoàn tất quá 24 giờ với câu trả lời dài 256 ký tự. Dùng hàm String thay cho biểu tượng, định dạng thời gian và mã hóa HTML để đo riêng bước tạo chuỗi. Số đo không bao gồm tải mạng, Firebase, khởi động Electron hoặc trình duyệt vẽ giao diện. Khi mở nhóm, app vẫn dựng toàn bộ thẻ trong nhóm đó.

## Những gì đã sửa

- Bỏ màn hình điều phối không còn điểm vào và hai tệp CSS cũ. Tách phần xác nhận nhận tin, bộ tự nhận và báo tin điện thoại khỏi giao diện chat thủ công. Giữ relay-client cho CLI và MCP, giữ mô-đun truyền log dùng trong kiểm thử WebRTC.
- Đếm trạng thái và số việc đang chạy theo thiết bị trong một lượt. Hoãn tạo thẻ nhóm đóng. Giữ trạng thái nhóm đang mở qua lần vẽ lại. Không xóa báo cáo cũ.
- Bỏ bước sắp xếp hàng đợi ở mỗi lần kiểm tra. Chọn việc hợp lệ có thời gian sớm nhất và giữ thứ tự khi bằng nhau. Giữ quy tắc quyền theo máy, dự án, nền tảng, phiên và thời điểm duyệt.
- Giảm vẽ lại khi mất kết nối LAN hoặc máy chủ riêng liên tục. Vẫn thử kết nối lại theo chu kỳ cũ. Không thay hạn mức hay cấu hình Firebase.
- Khôi phục thao tác mở mã QR và sao chép liên kết điện thoại. Chỉ tải thư viện QR khi mở. Danh sách tài nguyên đóng gói chỉ gồm tệp dùng trên desktop. Web điện thoại và đăng nhập vẫn được tạo riêng cho Hosting.

## Kiểm chứng và giới hạn

- Chạy npm test với Firestore giả lập và npm run smoke bằng hồ sơ thử. Kiểm tra xác nhận tin đúng một lần, từ chối sai phiên, giao việc hai chiều, quyền duyệt, báo cáo, ba thiết bị LAN, mất kết nối, lịch sử, QR, cập nhật và dữ liệu cũ. Mô phỏng phản hồi mô hình và danh tính Google.
- Kiểm tra CLI và MCP với dự án riêng biệt, máy chủ tự lưu trữ và nội dung app.asar. Kiểm tra hai DMG về kiến trúc, quyền thực thi, liên kết, chữ ký ad hoc, bố cục Finder và nội dung ứng dụng.
- Chưa chạy macOS thật, chưa đo tải của hàng trăm người đồng thời, chưa cài đè lên dữ liệu người dùng. Bộ cài vẫn gồm Electron. Không suy ra mức giảm dung lượng tải hay RAM từ số đo HTML.
- Electron cảnh báo các hàm đồng bộ safeStorage cũ. Giữ cách đọc khóa hiện tại trong lần này. Cần kiểm tra chuyển đổi với hồ sơ Windows và macOS có dữ liệu mã hóa trước khi thay đổi.
