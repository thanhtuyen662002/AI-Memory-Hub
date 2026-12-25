# Phiên 5 · Nhật ký kiểm thử cuối

25/12/2026 · Codex · `nang-cap-tiep` · mã `913d88c` · giờ Việt Nam

Năm thư mục tạm độc lập lấy từ `git archive` cùng commit. Dùng các phụ thuộc đã có trên máy. Mỗi bản sao tự dựng giao diện và gói máy chủ. Thời gian đo tính bằng giây. Mã 0 là đạt. Bảng giữ cả những lần hỏng, không ghi đường dẫn tạm, phiên đăng nhập hay địa chỉ mở khóa.

- **Node** có 802 bài, 800 đạt, 0 hỏng, 2 tự bỏ qua theo điều kiện có sẵn. E5 thật chưa chạy. MCP stdio với Docker đã chạy riêng ở K7. Không bỏ hoặc nới bài cũ.
- **Gói ZIP Windows** không chứa sáu mô-đun chưa nối. Chạy ba mẫu Godot, ERP .NET mã cũ và Web.config, Vite. Từ giao việc, duyệt, thử hỏng, sửa đạt, Lưu, hỏi lại tới Hoàn tác. Có thử hai Claude giả và việc 60 tệp với Codex giả.
- **Giao diện** đã qua 16 nhóm của `web-layout`, phòng bản nháp và đường cục bộ Windows. Nhóm 5 dùng tệp đánh dấu giả cho trình trợ giúp đăng nhập trong thư mục tạm trước khi dựng lại enterprise. Không dùng tài khoản thật.
- **Hai lệnh phải chạy lại** do quá 15 giây điều hướng khi mở tay từ `2f42c62` và quá 9 giây khi bấm trong `crew-ui`. Lần đầu 46/48 lần gọi trả 0. Bản sao mới chạy tuần tự hai lệnh đầy đủ sau khi dựng lại. Không sửa mã, thời hạn hoặc chọn lọc ca. `stay` là mở tay, `update` là tự cập nhật.

## Lượt đầu

### Bản sao 1

| Bắt đầu | Lệnh | Mã thoát | Giây |
| --- | --- | ---: | ---: |
| 10:38:12 | `npx tsc --noEmit` | 0 | 2.4 |
| 10:38:15 | `npx vite build` | 0 | 2.3 |
| 10:38:17 | `node enterprise/build.mjs` | 0 | 2.0 |
| 10:38:19 | `node --test --test-concurrency=4 tests/*.test.mjs` | 0 | 330.9 |
| 10:43:50 | `node tests/finora-windows-ui.mjs package` | 0 | 98.0 |
| 10:45:28 | `node tests/draft-ui.mjs` | 0 | 32.5 |
| 10:46:00 | `node tests/native-ui.mjs` | 0 | 23.0 |

### Bản sao 2

| Bắt đầu | Lệnh | Mã thoát | Giây |
| --- | --- | ---: | ---: |
| 10:38:12 | `npx tsc --noEmit` | 0 | 2.4 |
| 10:38:14 | `npx vite build` | 0 | 2.2 |
| 10:38:17 | `node enterprise/build.mjs` | 0 | 2.0 |
| 10:38:19 | `node tests/finora-windows-ui.mjs upgrade` | 1 | 427.3 |

### Bản sao 3

| Bắt đầu | Lệnh | Mã thoát | Giây |
| --- | --- | ---: | ---: |
| 10:38:12 | `npx tsc --noEmit` | 0 | 2.4 |
| 10:38:14 | `npx vite build` | 0 | 2.3 |
| 10:38:17 | `node enterprise/build.mjs` | 0 | 2.0 |
| 10:38:19 | `node tests/local.mjs` | 0 | 333.9 |
| 10:43:53 | `node tests/finora-windows-ui.mjs connect` | 0 | 32.3 |
| 10:44:25 | `node tests/finora-windows-ui.mjs update` | 0 | 62.6 |
| 10:45:28 | `node tests/finora-windows-ui.mjs stay` | 0 | 64.2 |

### Bản sao 4

| Bắt đầu | Lệnh | Mã thoát | Giây |
| --- | --- | ---: | ---: |
| 10:38:12 | `npx tsc --noEmit` | 0 | 2.4 |
| 10:38:15 | `npx vite build` | 0 | 2.3 |
| 10:38:17 | `node enterprise/build.mjs` | 0 | 1.9 |
| 10:38:19 | `node tests/web-layout.mjs` | 0 | 570.4 |

### Bản sao 5

| Bắt đầu | Lệnh | Mã thoát | Giây |
| --- | --- | ---: | ---: |
| 10:40:10 | `npx tsc --noEmit` | 0 | 4.4 |
| 10:40:15 | `npx vite build` | 0 | 3.7 |
| 10:40:19 | `node enterprise/build.mjs` | 0 | 4.0 |
| 10:40:23 | `node tests/destination-ui.mjs` | 0 | 7.9 |
| 10:40:30 | `node tests/account-ui.mjs` | 0 | 27.1 |
| 10:40:58 | `node tests/panes-ui.mjs` | 0 | 11.7 |
| 10:41:09 | `node tests/crew-ui.mjs` | 1 | 69.1 |
| 10:42:18 | `node tests/document-ui.mjs` | 0 | 4.5 |
| 10:42:23 | `node tests/enterprise-ui.mjs` | 0 | 30.7 |
| 10:42:54 | `node tests/memory-ui.mjs` | 0 | 71.0 |
| 10:44:05 | `node tests/pages-ui.mjs` | 0 | 14.6 |
| 10:44:19 | `node tests/popup-ui.mjs` | 0 | 9.4 |
| 10:44:29 | `node tests/remember-ui.mjs` | 0 | 24.6 |
| 10:44:53 | `node tests/theme-transition-ui.mjs` | 0 | 3.4 |
| 10:44:57 | `node tests/decision-ui.mjs` | 0 | 8.8 |
| 10:45:06 | `node tests/claude-ui.mjs` | 0 | 14.4 |
| 10:45:20 | `node enterprise/build.mjs` | 0 | 1.4 |
| 10:45:21 | `node tests/account-ui.mjs code` | 0 | 9.9 |
| 10:45:31 | `node tests/account-ui.mjs google` | 0 | 6.3 |
| 10:45:38 | `node tests/account-ui.mjs secrets` | 0 | 7.9 |
| 10:45:45 | `node tests/account-ui.mjs helper` | 0 | 6.4 |
| 10:45:52 | `node tests/account-ui.mjs manage` | 0 | 11.4 |
| 10:46:03 | `node tests/account-ui.mjs again` | 0 | 4.4 |
| 10:46:08 | `node tests/account-ui.mjs models` | 0 | 9.1 |
| 10:46:17 | `node tests/account-ui.mjs gaps` | 0 | 12.6 |
| 10:46:29 | `node tests/enterprise-ui.mjs` | 0 | 22.2 |

## Lượt chạy lại

| Bắt đầu | Lệnh | Mã thoát | Giây |
| --- | --- | ---: | ---: |
| 10:45:43 | `npx tsc --noEmit` | 0 | 3.8 |
| 10:45:47 | `npx vite build` | 0 | 3.9 |
| 10:45:51 | `node enterprise/build.mjs` | 0 | 2.0 |
| 10:45:53 | `node tests/finora-windows-ui.mjs upgrade` | 0 | 348.8 |
| 10:51:42 | `node tests/crew-ui.mjs` | 0 | 25.7 |

Cả ba mốc `5f450c8`, `2f42c62`, `c9f2323` đều qua cả `stay` và `update`. Cả 12 tình huống của `crew-ui` đạt. Kết quả cuối của 48 lần gọi theo kế hoạch đều đạt sau khi chạy lại hai lệnh. Xem thêm [các phép đo riêng](KET-QUA-DO.vi.md) và [kết quả soát lần cuối](soat/86-K1-K9.md).
