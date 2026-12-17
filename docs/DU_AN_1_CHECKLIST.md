# Đặc tả & Checklist Nghiệp vụ Dự án 1 — Thương mại Điện tử Nấm & Cổng Hợp tác B2B/HTX

- **Nguồn đặc tả:** `MGAI-SRS-2026-V1.0` (Hệ sinh thái Số 3 Dự án tích hợp AI & IoT — Nấm Vân Chi Đỏ *Pycnoporus sanguineus*)
- **Tên miền triển khai:** `shop.mekonggreenai.vn` (dùng chung lõi PostgreSQL 16 + FastAPI Backend & Unified Admin Portal `/admin` với Dự án 2)
- **Khóa liên kết xuyên suốt (Golden Thread):** `batch_code` (VD: `VCD-2026-012`)

---

## 1. Mô hình Kinh doanh & 4 Phân khúc Kênh

- [ ] **B2C (Bán lẻ):**
  - Danh mục: Nấm Vân Chi Đỏ sấy lạnh nguyên tai (`50g/100g/250g`), Trà túi lọc thảo dược, Cao chiết lỏng, Viên nang/nén Beta-Glucan, Combo quà tặng.
  - Cơ chế: Giá niêm yết, Flash Sale, Voucher, Tích điểm hạng thành viên.
  - Thanh toán: VNPay, MoMo, VietQR, COD.
- [ ] **B2B (Đại lý / Nhà thuốc):**
  - Danh mục: Thùng carton 20–50 hộp gắn tem SSCC-18, nguyên liệu nấm khô thái lát chuẩn GACP-WHO cho xưởng dược.
  - Cơ chế: Bảng giá sỉ bậc thang (Cấp 1/2/3), hạn mức công nợ, xuất hóa đơn VAT điện tử, hợp đồng khung.
- [ ] **Hợp tác HTX & Bao tiêu:**
  - Danh mục: Bịch phôi giống *P. sanguineus* chuẩn hóa, gói chuyển giao nhà nấm IoT `8×17m`, hợp đồng bao tiêu đầu ra & hợp tác nghiên cứu khoa học.
  - Cơ chế: Đăng ký trực tuyến, đặt cọc theo lô sản xuất trước (Pre-order), theo dõi tiến độ nuôi trên Portal.
- [ ] **CTV / Affiliate:**
  - Danh mục: Link giới thiệu & mã giảm giá riêng cho từng sản phẩm/combo.
  - Cơ chế: Hoa hồng tự động `8–15%` khi đơn hoàn tất, đối soát ví hoa hồng minh bạch trên tài khoản.

---

## 2. Kiến trúc Sitemap 5 Cụm Chức năng (Storefront B2C + B2B)

1. **Trang chủ & Câu chuyện:** Hero Banner Nấm Vân Đỏ, Ticker IoT Trại nấm trực tiếp, Chứng nhận GACP/Pasteur, Quy trình Sấy lạnh `25°C`, Blog khoa học & Dược tính, Đánh giá khách có ảnh QR, SEO Schema `Product`/`Review`.
2. **Sản phẩm & Chi tiết:** 5 nhóm sản phẩm, Nhúng Hồ sơ Lô IoT (`batch_code`, nhiệt/ẩm/sấy lạnh, SHA-256, tồn kho FEFO, hướng dẫn pha trà, phiếu kiểm nghiệm) + Nút xem TXNG (Dự án 3), Gợi ý AI theo mục tiêu.
3. **Mua hàng & Thanh toán:** Giỏ hàng thông minh, Voucher/Mã giảm giá, VietQR/VNPay/MoMo, COD & Chuyển khoản B2B, Tính phí ship GHTK/GHN/Viettel Post, Theo dõi vận đơn Realtime, Tích điểm hạng thành viên.
4. **Cổng Hợp tác B2B:** Đăng ký Đại lý/Nhà thuốc, Liên kết HTX & Bao tiêu, Chuyển giao IoT Nhà nấm, Bảng giá sỉ bậc thang, Đặt cọc lô sản xuất trước, CTV Affiliate & Hoa hồng, Hợp tác nghiên cứu ĐH.
5. **Trợ lý AI Thương mại:** AI Chatbot RAG Dược liệu, Hỏi đáp Cinnabarin/Beta-Glucan, Tư vấn liều dùng & chống chỉ định, Tìm kiếm ngữ nghĩa (Vector), Gợi ý Combo cá nhân hóa, Nhắc tái mua theo chu kỳ, Chấm điểm rủi ro đơn ảo.

---

## 3. Chi tiết 20 Yêu cầu Chức năng (`FR-EC-01` → `FR-EC-20`)

### Nhóm P0 — Cốt lõi bắt buộc (8 chức năng)
- [ ] **`FR-EC-01` Trang chủ & Ticker IoT sống** *(IoT SCADA)*: Hiển thị câu chuyện dược liệu *P. sanguineus*, dải chỉ số vi khí hậu nhà nấm cập nhật trực tiếp từ ThingsBoard (Nhiệt, Ẩm, HEPA `+Pa`, huy hiệu `AI Sạch mốc`).
- [ ] **`FR-EC-02` Danh mục & Lọc đa tiêu chí** *(Core Store)*: Phân loại sản phẩm (Sấy lạnh, Trà, Cao chiết, Viên nang, Bịch phôi, Combo); lọc theo công dụng, khối lượng, khoảng giá, chứng nhận (GACP/Pasteur), tình trạng còn hàng thực tế.
- [ ] **`FR-EC-03` Trang chi tiết + Hồ sơ Lô IoT** *(Dự án 2 & 3)*: Mỗi SKU tự động gắn với `batch_code` đang xuất ưu tiên theo FEFO; hiển thị biểu đồ tóm tắt nhiệt/ẩm/sấy lạnh, ảnh thực địa, PDF kiểm nghiệm và nút mở hồ sơ TXNG đầy đủ.
- [ ] **`FR-EC-04` Quản lý Biến thể & Combo** *(Dự án 2 WMS)*: Hỗ trợ nhiều quy cách đóng gói (`50g/100g/250g/Thùng 20 hộp`), giá bán lẻ & giá sỉ bậc thang; tạo gói Combo tự động trừ tồn kho từng SKU thành phần.
- [ ] **`FR-EC-05` Giỏ hàng & Giữ chỗ tồn kho** *(Dự án 2 WMS)*: Đồng bộ giỏ hàng đa thiết bị (Guest/User); khi bấm thanh toán sẽ tạm khóa tồn kho (`qty_reserved`) trong **15 phút** để chống bán vượt tồn (overselling).
- [ ] **`FR-EC-07` Thanh toán Đa kênh tự động** *(Payment GW)*: Tích hợp VietQR (tự động đối soát biến động số dư qua Webhook), VNPay, MoMo, thẻ nội địa/quốc tế và COD; tự chuyển trạng thái đơn sang `"Đã thanh toán"`.
- [ ] **`FR-EC-08` Tích hợp Vận chuyển 3PL** *(Logistics)*: Kết nối API GHTK / GHN / Viettel Post tính phí ship tự động theo trọng lượng & địa chỉ, tạo mã vận đơn 1 chạm, cập nhật hành trình giao hàng thời gian thực.
- [ ] **`FR-EC-11` Cổng Đăng ký Đại lý / Nhà thuốc** *(B2B Portal)*: Form đăng ký đối tác B2B (GPKD, mã số thuế, quy mô phân phối); sau khi Admin duyệt, tài khoản tự động thấy bảng giá sỉ bậc thang và hạn mức công nợ.

### Nhóm P1 — Quan trọng (9 chức năng)
- [ ] **`FR-EC-06` Mã giảm giá & Khuyến mãi** *(Marketing)*: Voucher theo `%` hoặc tiền mặt, miễn phí vận chuyển, mua X tặng Y, giới hạn lượt dùng theo user/thời gian, hỗ trợ Flash Sale theo khung giờ.
- [ ] **`FR-EC-09` Tài khoản Khách & Tích điểm** *(CRM)*: Đăng nhập SĐT/OTP/Google/Zalo; xem lịch sử đơn hàng, tải hóa đơn, quản lý sổ địa chỉ, tích điểm hạng Đồng/Bạc/Vàng/Kim cương khi mua hoặc quét QR chính hãng.
- [ ] **`FR-EC-10` Đánh giá Xác thực qua QR** *(Dự án 3 QR)*: Chỉ khách đã mua hoặc quét kích hoạt tem QR chống giả trên hộp mới được gắn nhãn *"Đã xác thực mua chính hãng"* khi viết đánh giá kèm ảnh/video.
- [ ] **`FR-EC-12` Cổng Hợp tác HTX & Bao tiêu** *(B2B/HTX)*: Trang giới thiệu mô hình liên kết trồng nấm (phôi giống + IoT + bao tiêu đầu ra); tiếp nhận hồ sơ đăng ký HTX, diện tích nhà nấm, lịch khảo sát thực tế.
- [ ] **`FR-EC-13` Đặt cọc Lô Sản xuất (Pre-order)** *(Dự án 2 ERP)*: Cho phép đại lý/HTX đặt trước sản lượng nấm khô hoặc bịch phôi của các Lô đang nuôi trong nhà nấm (xem tiến độ ngày tuổi & sản lượng dự kiến từ Dự án 2).
- [ ] **`FR-EC-16` Blog Khoa học & Chuẩn SEO** *(SEO/CMS)*: CMS đăng bài kiến thức dược liệu, hướng dẫn sử dụng, nhật ký trại nấm; hỗ trợ SSR (Next.js), Schema.org (`Product`/`FAQ`/`Article`), `sitemap.xml` tự động.
- [ ] **`FR-EC-17` Thông báo Đa kênh (Zalo ZNS/Email)** *(Automation)*: Gửi tự động xác nhận đơn, mã vận đơn, nhắc lịch tái mua (sau 25–30 ngày dùng hết hộp trà/nấm) qua Zalo ZNS và Email.
- [ ] **`FR-EC-18` Trợ lý AI Chatbot Tư vấn (RAG)** *(AI Engine)*: Tư vấn 24/7 về công dụng, liều dùng, cách hãm trà, phân biệt nấm sấy lạnh/sấy nhiệt dựa trên kho tài liệu khoa học nội bộ; có cảnh báo y tế an toàn & đính kèm thẻ sản phẩm.
- [ ] **`FR-EC-19` Tìm kiếm Ngữ nghĩa & Gợi ý AI** *(AI Engine)*: Tìm kiếm thông minh theo triệu chứng/nhu cầu (VD: *"quà biếu người lớn tuổi tăng đề kháng"*); gợi ý sản phẩm mua kèm (Cross-sell / Up-sell) theo hành vi.

### Nhóm P2 — Mở rộng & Tăng trưởng (3 chức năng)
- [ ] **`FR-EC-14` Hệ thống CTV / Affiliate** *(Growth)*: Cấp link giới thiệu/mã coupon cá nhân cho dược sĩ/CTV; ghi nhận cookie 30 ngày, tự tính hoa hồng theo tỷ lệ từng nhóm sản phẩm, báo cáo đối soát thanh toán.
- [ ] **`FR-EC-15` Cổng Hợp tác Nghiên cứu & Chuyển giao** *(R&D Portal)*: Khu vực công bố đề tài khoa học, dữ liệu nghiên cứu hoạt chất, quy trình chuyển giao công nghệ IoT/AI cho trường Đại học & doanh nghiệp.
- [ ] **`FR-EC-20` Chống đơn ảo & Hỗ trợ Đổi trả** *(AI / CSKH)*: AI chấm điểm rủi ro đơn COD (SĐT bom hàng, địa chỉ bất thường) để yêu cầu cọc trước; luồng khiếu nại/đổi trả kèm ảnh hộp & mã QR đồng bộ về Admin.

---

## 4. Kiến trúc AI, Cơ sở Dữ liệu & API Liên thông

### 4.1. 3 Thành phần AI cho Dự án 1
- [ ] **AI Chatbot Tư vấn Dược liệu (RAG):** Lưu tài liệu nghiên cứu *P. sanguineus*, bảng Cinnabarin/Beta-Glucan, hướng dẫn sử dụng, chính sách đại lý và thông tin Lô vào `PostgreSQL pgvector` (1536 dims); bật **Anti-Hallucination Guardrails** (tuyệt đối không bịa đặt công dụng chữa bệnh, kèm cảnh báo y tế) và tự đính kèm thẻ sản phẩm mua ngay.
- [ ] **AI Recommendation & Retention Engine:** Kết hợp lọc cộng tác (Collaborative Filtering) và chu kỳ tiêu thụ thực tế (hộp 100g dùng `25–30` ngày) để gợi ý combo & kích hoạt nhắc tái mua.
- [ ] **AI Dynamic Content & Anti-Fraud Scoring:** Chấm điểm rủi ro gian lận đơn COD mới (tần suất đặt, lịch sử hủy, bất thường địa chỉ/IP) giảm tỷ lệ hoàn hàng `< 2%`; tự động tóm tắt đánh giá khách hàng.

### 4.2. CSDL Phân vùng 1 — TMĐT (P1)
- [ ] `products` / `categories`: `id`, `sku`, `gtin`, `name`, `price`, `default_batch_id` (FK -> `mushroom_batches`), `b2b_tiers`.
- [ ] `orders` / `order_items`: `id`, `order_no`, `channel (B2C/B2B)`, `customer_id`, `batch_id`, `status`, `total`, `payment_ref`, `tracking_no`.
- [ ] `b2b_partners` / `contracts`: `id`, `type (Agency/HTX/Research)`, `tier_level`, `credit_limit`, `discount`.
- [ ] `vouchers` / `reviews`: `id`, `code`, `verified_qr_serial` (FK -> `qr_labels`), `rating`, `media_urls`, `loyalty_pts`.
- [ ] `chat_sessions` / `rag_docs`: `id`, `user_id`, `vector_embedding (pgvector 1536 dims)`, `intent`, `recommended_skus`.

### 4.3. RESTful API & Admin Portal Dùng chung
- [ ] `GET /api/v1/iot/batches/{code}/summary`: Lấy tổng hợp nhiệt/ẩm/CO₂/HEPA, thời gian hấp PT100 `121°C` và đường cong sấy lạnh từ ThingsBoard lên P1.
- [ ] `POST /api/v1/ecom/orders`: Tạo đơn B2C/B2B, khóa tồn kho `qty_reserved` theo Lô FEFO ở Dự án 2 và sinh mã VietQR/VNPay.
- [ ] `POST /api/v1/ai/chat/consult`: Truy vấn `pgvector` tài liệu *P. sanguineus*, trả câu tư vấn kèm thẻ sản phẩm & trích dẫn nguồn.
- [ ] **Unified Admin Portal (`/admin` — Module Bán hàng P1):** Quản trị Đơn B2C/B2B, Voucher, CMS Blog, duyệt đối tác B2B/HTX (phân quyền RBAC cho `Super Admin`, `Sales/CSKH`, `Kế toán/QC`).

---

## 5. Lộ trình Triển khai & Tiêu chí Nghiệm thu

### Lộ trình Track D (Kế hoạch Chồng Kế hoạch)
- [ ] **Track D1 (Tuần 9–16):** Dựng Storefront Next.js, Danh mục, Giỏ hàng, Thanh toán VietQR/VNPay, Ship GHTK/GHN, nhúng Hồ sơ Lô IoT -> **Mốc M4 (Cuối Tuần 16):** Soft-Launch TMĐT, `100%` đơn đối soát VietQR tự động, tốc độ tải trang `< 1.5s`.
- [ ] **Track D2 (Tuần 17–21):** Hoàn thiện Cổng Đại lý/Nhà thuốc (giá sỉ bậc thang, công nợ), Hợp tác HTX/Bao tiêu, Pre-order Lô, CTV Affiliate.
- [ ] **Hiệu năng mục tiêu (NFR):** Chịu tải tối thiểu `200` phiên mua hàng TMĐT/phút nhờ Redis cache + Cloudflare CDN.

### 4 Tiêu chí Nghiệm thu Vàng trước khi Go-Live
- [ ] **`[P1-01]`** Đặt hàng B2C/B2B thanh toán VietQR tự động đối soát `< 30s`.
- [ ] **`[P1-02]`** Trang sản phẩm hiển thị đúng Hồ sơ Lô IoT đang bán.
- [ ] **`[P1-03]`** AI Chatbot RAG trả lời chuẩn khoa học, không ảo giác.
- [ ] **`[P1-04]`** Cổng B2B hiển thị đúng giá sỉ bậc thang & đặt cọc Lô.
