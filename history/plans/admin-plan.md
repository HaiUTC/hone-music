# Admin

**Mục tiêu:** admin tự quản lý toàn bộ nội dung và người dùng.

**Phạm vi**
- Quản lý user: xem danh sách, đổi role, khoá/xoá.
- Quản lý nghệ sĩ: tạo, sửa, xoá, ảnh nghệ sĩ.
- Quản lý nhạc theo nghệ sĩ: thêm, sửa, xoá; upload mp3 và ảnh bìa lên R2 bằng presigned URL.

**Đã chốt:** admin tự upload nhạc; chỉ role `admin` truy cập được, kiểm tra ở RLS và guard route.

**Chưa bàn:** xoá nghệ sĩ thì nhạc đi theo hay chặn, giới hạn dung lượng file, định dạng nhạc được phép.
