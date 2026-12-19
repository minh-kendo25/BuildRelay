# BuildRelay trên Mac Apple Silicon

Bản cục bộ dựa trên 0.12.15, nhánh `codex/mac-reliability`. Phiên bản hiển thị vẫn là 0.12.15. Dấu hiệu nhận biết bản mới là nút **Build Debug trên iPhone USB** trong thiết lập dự án đã liên kết thư mục iOS trên Mac.

## Chạy trên iPhone

1. Liên kết riêng repo iOS trên Mac. Repo cần đúng một scheme ứng dụng được chia sẻ, trong dự án Xcode ở gốc hoặc thư mục con `iosApp`. Giữ nguyên repo Android.
2. Mở khóa và cắm một iPhone đã ghép đôi, bật Developer Mode. Dùng tài khoản và cấu hình ký hiện có.
3. Vào **Thiết lập dự án** và bấm **Build Debug trên iPhone USB**. Kiểm tra thư mục, scheme và năm ký tự cuối của mã máy trước khi xác nhận. Chỉ duyệt mã tin cậy vì Xcode có thể chạy script của dự án.
4. Mac kiểm tra thiết bị, chứng chỉ và tiến trình. Nếu đạt, Mac chạy một build Debug, kiểm chữ ký, cài, mở và tìm lại tiến trình trên iPhone. Không chuyển sang Simulator, không xuất IPA, không tự đăng ký thiết bị hoặc mua tài khoản. Khi báo lỗi, xem tên bước trước khi thử lại. Việc tìm thấy tiến trình chưa xác nhận giao diện hiển thị đúng.

## Khi Windows giao việc

Cả bên gửi và bên nhận cần bản hỗ trợ thao tác mới. Dùng công cụ `request_job` với đúng projectId, deviceId máy Mac, `os=darwin`, `platform=iOS`, `agent=Codex`, `role=work`, `operation=iphone-debug` và tiêu đề ngắn. CLI có tùy chọn `--operation iphone-debug`. Cần quyền tự nhận dự án Codex đã bật sẵn. Đây là yêu cầu chỉ build bản hiện có. Nếu cần sửa mã, tách việc đó thành một yêu cầu riêng. Mac vẫn yêu cầu xác nhận cục bộ trước khi chạy Xcode. Không có lệnh shell từ bên gửi và không mở rộng quyền sandbox.

Với hai máy đã cập nhật, phiên nhận mới có mã thời điểm để phân biệt việc mới khi đồng hồ lệch. Máy cũ thiếu mã này vẫn dùng kiểm tra thời gian thận trọng. Nếu việc cũ bị chặn, gửi lại sau khi xác nhận quyền. Việc không có đích tự nhận được đánh dấu manual.

## Đồng bộ và khôi phục

- Tác vụ đã nhận chờ đúng phiên bản trước khi chạy. Kết quả chưa gửi được lưu cục bộ theo tài khoản, máy và mã việc. Khi mở lại, bộ nhận đối chiếu quyền và chủ phiên trước khi ghi. Tác vụ bị gián đoạn không tự chạy lại. Khi hết hạn mức, chờ đồng bộ được khôi phục.
- MCP và CLI trả `syncStatus`, `syncedAt` và `publishedAt` trong trạng thái dự án. Xem trạng thái cùng thời gian để phân biệt dữ liệu cũ được xuất lại. Để lấy mục cũ hơn trang đầu, dùng `limit=50` và `offset=50, 100, ...`.
- Khóa theo đường dẫn thực dùng chung cho các bộ build BuildRelay. Xcode và Terminal bên ngoài không dùng khóa này. Mac kiểm tra tiến trình trước khi chạy nhưng không thể ngăn một tiến trình ngoài khởi chạy ngay sau đó. Nếu ứng dụng bị tắt đột ngột, cần xác minh đã hết tiến trình trước khi xử lý khóa còn sót.
- Giao diện Chat trên điện thoại dùng tệp web riêng. Phải triển khai lại phần web để người dùng bản đã phát hành nhìn thấy sửa đổi. Bản DMG không cập nhật hosting hay Windows.

## Kiểm chứng

Bộ Node chạy với Firestore Emulator tại localhost, dữ liệu giả, 81 đạt, 0 lỗi. Một ca cập nhật Windows chưa chạy. Các kiểm thử mô phỏng Xcode bao gồm đổi máy, hủy, đang build, khóa màn hình, sai bundle, dừng cấp quyền, app thoát sớm và chạy thành công. Đã kiểm tra cấu hình thật trên Mac tới bước nhận iPhone 17 và Xcode 27.3. Chưa cài hoặc mở bản Kanji Kachi mới trên máy thật trong đợt này.

Các bước còn lại là thử Windows thật với Mac đã cập nhật, xác minh tiến trình và giao diện trên iPhone, kiểm tra trình cập nhật Windows, rồi triển khai bản web khi được phép. Bộ cài Apple Silicon được ký ad hoc trên Mac, chưa notarize.
