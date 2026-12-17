# Kế hoạch Triển khai Chi tiết (20 Task Chính · 131 Task Con = 151 Tasks) — Dự án 1

- **Dự án:** Thương mại Điện tử Nấm Vân Chi Đỏ & Cổng Hợp tác B2B/HTX (`shop.mekonggreenai.vn`)
- **Tài liệu gốc:** `MGAI-SRS-2026-V1.0` (`FR-EC-01 → FR-EC-20`, Phần V ERD/API/NFR, Phần VI Track D1/D2 & `[P1-01..04]`)
- **Quy chuẩn code bắt buộc:**
  - Backend: [BACKEND.md](BACKEND.md) (`app/modules/<ten>/{models,schemas,service,router}.py`, `db_models.py`, `api_router.py`, `write_audit`, `require_permission("ecom", ...)`)
  - Frontend: [FRONTEND.md](FRONTEND.md) (`app → components → hooks → service → types`, không import chéo giữa các `features/`)

---

## T01 — Backend `ecom_catalog`: Models & Database Migration (`FR-EC-02`, `FR-EC-04` · P0)
- [ ] **T01.1** Tạo package `backend/app/modules/ecom_catalog/__init__.py` và khung `models.py` kế thừa `Base` từ `core/base.py` (giữ nguyên `products/` từ PR #25).
- [ ] **T01.2** Kế thừa bảng `product_categories` có sẵn của team làm danh mục dùng chung P1/P2 (không tạo trùng).
- [ ] **T01.3** Kế thừa bảng `products` (`sku`, `gtin`, `unit`, `spec`) và tạo bảng `ecom_products` (`category_id` FK, `name`, `slug` unique, `short_desc`, `description`, `uses`, `usage_guide`, `certifications` JSON, `images` JSON, `is_combo`, `default_batch_code`, `seo_title`, `seo_desc`, `sort_order`, `is_published`).
- [ ] **T01.4** Định nghĩa bảng `product_variants` (`id`, `ecom_product_id` FK, `product_id` FK -> `products.id`, `pack_label`, `weight_grams`, `retail_price`, `compare_at_price`, `b2b_tiers` JSON, `is_active`).
- [ ] **T01.5** Định nghĩa bảng `combo_items` (`id`, `combo_product_id` FK, `component_variant_id` FK, `quantity`).
- [ ] **T01.6** Import 3 model vào `backend/app/db_models.py`, tạo migration `0005_p1_ecom_catalog_tables.py`, bổ sung `seed_ecom_catalog` vào `seed.py` và chạy `alembic upgrade head`.

## T02 — Backend `ecom_catalog`: Schemas, Service, Router & Tests (`FR-EC-02`, `FR-EC-04` · P0)
- [ ] **T02.1** Viết `schemas.py` cho EcomProduct, ProductVariant, ComboItem (Create/Update/Out/FilterQuery).
- [ ] **T02.2** Viết `service.py` phần Admin CRUD sản phẩm TMĐT (kiểm tra trùng `slug` raise `ConflictError`, thiếu raise `NotFoundError`, gọi `write_audit`, `db.commit()`).
- [ ] **T02.3** Viết `service.py` phần Admin quản lý biến thể (`50g/100g/250g/Thùng 20 hộp` nối `products.id`) & thành phần Combo.
- [ ] **T02.4** Viết `service.py` phần Public lọc đa tiêu chí (danh mục `product_categories`, công dụng, khối lượng, `min_price`/`max_price`, chứng nhận GACP/Pasteur, tình trạng còn hàng, tìm từ khóa).
- [ ] **T02.5** Viết `router.py` mỏng: nhóm Public (`/api/v1/ecom/categories`, `/api/v1/ecom/products`, `/api/v1/ecom/products/{slug}`) và nhóm Admin (`/api/v1/admin/ecom-products...` dùng `require_permission("ecom", ...)`).
- [ ] **T02.6** Gắn `ecom_catalog_router` vào `backend/app/api_router.py`.
- [ ] **T02.7** Viết `backend/tests/test_ecom_catalog.py` (test phân quyền RBAC, trùng `slug`/biến thể, lọc đa tiêu chí, CRUD combo) và chạy `pytest` pass 100%.

## T03 — Frontend Admin Quản trị Sản phẩm TMĐT (`/admin/ecom-products` · P0)
- [ ] **T03.1** Tạo `frontend/features/ecom-catalog/types.ts` (tách DTO snake_case và UI camelCase, không dùng `any`).
- [ ] **T03.2** Tạo `frontend/features/ecom-catalog/service.ts` (gọi API qua `shared/http.ts`, map DTO ↔ UI).
- [ ] **T03.3** Tạo hooks `useEcomProducts.ts` trong `frontend/features/ecom-catalog/hooks/`.
- [ ] **T03.4** Tích hợp chọn danh mục từ `product_categories` và SKU từ `products` trong form cấu hình TMĐT.
- [ ] **T03.5** Tạo `EcomProductForm.tsx` (tạo/sửa thông tin hiển thị TMĐT, chứng nhận, công dụng, hướng dẫn dùng, SEO, Combo).
- [ ] **T03.6** Tạo `VariantForm.tsx` & `EcomProductsView.tsx` (bảng sản phẩm TMĐT, mở rộng/sửa danh sách biến thể quy cách đóng gói).
- [ ] **T03.7** Tạo `frontend/app/admin/ecom-products/page.tsx` nối quyền `ecom` từ `useSession()` và bật link `/admin/ecom-products` trong `features/admin-shell/navigation.ts`.

## T04 — Frontend Storefront Danh mục & Chi tiết Biến thể (`/shop` · P0)
- [ ] **T04.1** Tạo `frontend/features/storefront/types.ts` và `service.ts` gọi Public API sản phẩm/danh mục.
- [ ] **T04.2** Tạo hooks `useStorefrontCatalog.ts` và `useProductDetail.ts`.
- [ ] **T04.3** Tạo layout Storefront (`StoreHeader.tsx`, `StoreFooter.tsx`, thanh tìm kiếm, nút Giỏ hàng) dùng chung bảng màu `Organic Biophilic`.
- [ ] **T04.4** Tạo `CatalogFilterBar.tsx` (lọc theo loại SP, công dụng, khối lượng, khoảng giá, chứng nhận, còn hàng).
- [ ] **T04.5** Tạo `ProductCard.tsx` & `CatalogGrid.tsx` (hiển thị giá, quy cách, huy hiệu GACP/IoT).
- [ ] **T04.6** Tạo `ProductDetailView.tsx` (gallery ảnh, chọn biến thể `50g/100g/250g/Thùng 20 hộp`, hiển thị giá lẻ & gợi ý giá sỉ từ 10 hộp, danh sách thành phần Combo).
- [ ] **T04.7** Tạo routes `frontend/app/shop/page.tsx` và `frontend/app/shop/products/[slug]/page.tsx`.

## T05 — Backend `iot_bridge`: ThingsBoard SCADA & Gắn Lô FEFO (`FR-EC-01`, `FR-EC-03` · P0)
- [ ] **T05.1** Bổ sung cấu hình ThingsBoard (`THINGSBOARD_URL`, `THINGSBOARD_TOKEN`/credentials) vào `backend/app/core/config.py`.
- [ ] **T05.2** Tạo `backend/app/modules/iot_bridge/{__init__,models,schemas,service,router}.py` và bảng `iot_batch_snapshots` (nếu chưa có).
- [ ] **T05.3** Implement `GET /api/v1/iot/live-ticker` đọc chỉ số sống (Nhiệt, Ẩm, CO₂, HEPA `+Pa`, `AI Sạch mốc`) có cache Redis 30–60s + fallback an toàn.
- [ ] **T05.4** Implement `GET /api/v1/iot/batches/{code}/summary` trả về đồ thị vi khí hậu ươm sợi/quả thể, hấp PT100 `121°C`, đường cong sấy lạnh `25°C`, `sha256`.
- [ ] **T05.5** Cập nhật `ecom_catalog/service.py` tự động tra `inventory_lots` lấy `batch_code` còn tồn khả dụng HSD gần nhất (**FEFO**) + URL TXNG `trace.mekonggreenai.vn` gắn vào Chi tiết SP.
- [ ] **T05.6** Viết `backend/tests/test_iot_bridge.py` (mock ThingsBoard HTTP & test fallback khi timeout).

## T06 — Frontend Trang chủ Dược liệu, Ticker IoT Sống & Hồ sơ Lô IoT (`FR-EC-01`, `FR-EC-03` · P0)
- [ ] **T06.1** Tạo `LiveIotTicker.tsx` hiển thị dải chỉ số vi khí hậu nhà nấm cập nhật từ `/api/v1/iot/live-ticker`.
- [ ] **T06.2** Tạo `HomeHero.tsx` (Hero Banner Nấm Vân Chi Đỏ *P. sanguineus*, CTA Mua ngay / Hợp tác B2B).
- [ ] **T06.3** Tạo `CertificationsAndProcess.tsx` (Chứng nhận GACP-WHO/Pasteur & Quy trình Sấy lạnh `25°C`).
- [ ] **T06.4** Tạo `BatchIotCertificateCard.tsx` trên Chi tiết SP (bám Wireframe Sơ đồ 4: `batch_code` FEFO, nhiệt/ẩm/sấy lạnh, ảnh thực địa, PDF kiểm nghiệm, tồn kho thực tế, `SHA-256`, nút *"Xem đầy đủ TXNG →"*).
- [ ] **T06.5** Tích hợp biểu đồ mini đường cong nhiệt/ẩm/sấy lạnh (ECharts hoặc SVG lightweight).
- [ ] **T06.6** Nối trang chủ Storefront (`app/page.tsx` hoặc `app/shop/home/page.tsx`) và kiểm tra tiêu chí **`[P1-02]`**.

## T07 — Backend & Frontend Giỏ hàng & Giữ chỗ Tồn kho 15 phút (`FR-EC-05` · P0)
- [ ] **T07.1** Tạo `backend/app/modules/cart/{__init__,models,schemas,service,router}.py` với bảng `cart_items` & `inventory_reservations` (`expires_at`).
- [ ] **T07.2** Implement API giỏ hàng (`GET/POST/PATCH/DELETE /api/v1/ecom/cart...`) hỗ trợ cả `session_id` (Guest) và `customer_id` (User).
- [ ] **T07.3** Implement `POST /api/v1/ecom/cart/merge` gộp giỏ hàng Guest vào tài khoản khi khách đăng nhập.
- [ ] **T07.4** Implement `POST /api/v1/ecom/cart/reserve` khóa `qty_reserved` trong **15 phút** (dùng `SELECT ... FOR UPDATE`, tách cả SKU thành phần nếu là Combo).
- [ ] **T07.5** Tạo Celery task định kỳ mỗi 1 phút giải phóng `qty_reserved` của các reservation quá hạn 15 phút.
- [ ] **T07.6** Viết `backend/tests/test_cart.py` (test đồng thời 2 request tranh mua món cuối cùng không bị âm tồn).
- [ ] **T07.7** Tạo `frontend/features/cart/` (`CartDrawer.tsx`, `useCart.ts`, đồng hồ đếm ngược giữ chỗ 15 phút).

## T08 — Backend `orders` & `payments`: Đặt hàng & Thanh toán Đa kênh (`FR-EC-07` · P0)
- [ ] **T08.1** Tạo `backend/app/modules/orders/{__init__,models,schemas,service,router}.py` với `orders` & `order_items` (gắn `batch_id` FEFO, `channel` B2C/B2B).
- [ ] **T08.2** Implement `POST /api/v1/ecom/orders` tạo đơn từ giỏ đã giữ chỗ, tính tổng tiền, trừ tồn khi thanh toán thành công.
- [ ] **T08.3** Implement Admin API (`/api/v1/admin/orders`): lọc, xem chi tiết, xác nhận, hủy đơn (hoàn tồn kho + `write_audit`).
- [ ] **T08.4** Tạo `backend/app/modules/payments/{__init__,models,schemas,service,router}.py` với bảng `payment_transactions`.
- [ ] **T08.5** Implement sinh mã **VietQR** động + Webhook nhận biến động số dư (xác thực secret, idempotent), đổi trạng thái đơn `"Đã thanh toán"` trong `< 30s`.
- [ ] **T08.6** Implement cổng **VNPay** & **MoMo** (tạo payment URL + IPN callback verify chữ ký HMAC) và **COD**.
- [ ] **T08.7** Viết `backend/tests/test_orders.py` và `backend/tests/test_payments.py` (test idempotency webhook VietQR).

## T09 — Backend `shipping`: Tích hợp Vận chuyển 3PL (`FR-EC-08` · P0)
- [ ] **T09.1** Tạo `backend/app/modules/shipping/{__init__,schemas,service,router}.py` và cấu hình API key GHTK / GHN / Viettel Post trong `core/config.py`.
- [ ] **T09.2** Implement adapter chuẩn hóa `BaseShippingProvider` (tính phí, tạo vận đơn, tra hành trình).
- [ ] **T09.3** Implement `POST /api/v1/ecom/shipping/calculate` tính phí ship tự động theo tổng `weight_grams` & địa chỉ.
- [ ] **T09.4** Implement `POST /api/v1/admin/orders/{id}/create-shipment` tạo vận đơn 1 chạm từ Admin và lưu `tracking_no`.
- [ ] **T09.5** Implement Webhook nhận cập nhật trạng thái giao hàng thời gian thực từ 3PL.
- [ ] **T09.6** Viết `backend/tests/test_shipping.py` (mock API GHTK/GHN).

## T10 — Frontend Checkout & Admin Quản trị Đơn hàng (`/shop/checkout`, `/admin/orders` · P0)
- [ ] **T10.1** Tạo `frontend/features/checkout/` (`types.ts`, `service.ts`, `useCheckout.ts`).
- [ ] **T10.2** Tạo `CheckoutAddressStep.tsx` & `ShippingSelector.tsx` (chọn địa chỉ, hiển thị phí ship GHTK/GHN/VTP tự động).
- [ ] **T10.3** Tạo `PaymentMethodStep.tsx` & `VietQRModal.tsx` (hiển thị QR động + polling/SSE tự động chuyển trang thành công `< 30s`).
- [ ] **T10.4** Tạo `frontend/app/shop/checkout/page.tsx` và trang kết quả đơn hàng `/shop/orders/[orderNo]`.
- [ ] **T10.5** Tạo `frontend/features/orders/` + `app/admin/orders/page.tsx` (lọc đơn B2C/B2B, xác nhận, tạo vận đơn 1 chạm, hủy đơn) & bật menu trong `navigation.ts`.
- [ ] **T10.6** Kiểm tra end-to-end đạt tiêu chí **`[P1-01]`** (VietQR đối soát `< 30s`).

## T11 — Backend & Frontend Tài khoản Khách hàng & Tích điểm (`FR-EC-09` · P1)
- [ ] **T11.1** Tạo `backend/app/modules/customers/{__init__,models,schemas,service,router}.py` với `customers`, `customer_addresses`, `loyalty_transactions`.
- [ ] **T11.2** Implement đăng nhập SĐT/OTP (lưu OTP Redis TTL) & Google/Zalo OAuth, cấp JWT riêng cho Customer.
- [ ] **T11.3** Implement API sổ địa chỉ, lịch sử đơn hàng, tải hóa đơn PDF/chi tiết.
- [ ] **T11.4** Implement logic tích điểm & nâng hạng **Đồng / Bạc / Vàng / Kim cương** (khi đơn hoàn tất hoặc nhận sự kiện quét QR chính hãng từ Dự án 3).
- [ ] **T11.5** Viết `backend/tests/test_customers.py`.
- [ ] **T11.6** Tạo `frontend/features/customer-account/` (`ShopLoginView.tsx`, `AccountProfileView.tsx`, `OrderHistoryView.tsx`, `AddressBookView.tsx`, `LoyaltyBadge.tsx`).
- [ ] **T11.7** Tạo routes `/shop/login` và `/shop/account`.

## T12 — Backend & Frontend Voucher, Khuyến mãi & Flash Sale (`FR-EC-06` · P1)
- [ ] **T12.1** Tạo `backend/app/modules/promotions/{__init__,models,schemas,service,router}.py` với `vouchers`, `voucher_usages`, `flash_sales`.
- [ ] **T12.2** Implement engine tính giảm giá (`%`, tiền mặt, freeship, mua X tặng Y), kiểm tra giới hạn lượt dùng theo user & thời gian.
- [ ] **T12.3** Implement API Flash Sale theo khung giờ (tự áp giá sale khi nằm trong khung giờ hiệu lực).
- [ ] **T12.4** Implement Admin CRUD Voucher & Flash Sale (`require_permission("ecom", ...)` + `write_audit`) + `tests/test_promotions.py`.
- [ ] **T12.5** Tạo `frontend/features/promotions/` + `/admin/vouchers` để Admin quản lý khuyến mãi.
- [ ] **T12.6** Tích hợp ô nhập/chọn Voucher vào Giỏ hàng/Checkout và block Flash Sale đếm ngược trên Trang chủ.

## T13 — Backend & Frontend Đánh giá Xác thực qua QR (`FR-EC-10` · P1)
- [ ] **T13.1** Tạo `backend/app/modules/reviews/{__init__,models,schemas,service,router}.py` với bảng `reviews` (`verified_qr_serial`, `is_verified_purchase`, `rating`, `media_urls`).
- [ ] **T13.2** Implement kiểm tra điều kiện xác thực: khách đã mua đơn hoàn tất hoặc có `verified_qr_serial` hợp lệ từ Dự án 3 mới được gắn nhãn *"Đã xác thực mua chính hãng"*.
- [ ] **T13.3** Implement API upload ảnh/video đánh giá lên MinIO S3 (giới hạn dung lượng & định dạng).
- [ ] **T13.4** Implement Admin duyệt/ẩn đánh giá vi phạm (`write_audit`) + `tests/test_reviews.py`.
- [ ] **T13.5** Tạo `ProductReviewsSection.tsx` (thống kê sao, lọc đánh giá có ảnh/xác thực QR, gắn huy hiệu xanh).
- [ ] **T13.6** Tạo `ReviewSubmitModal.tsx` (nhập serial QR hoặc chọn từ đơn đã mua, upload ảnh/video).

## T14 — Backend & Frontend Cổng B2B Đại lý / Nhà thuốc (`FR-EC-11` · P0 / P1)
- [ ] **T14.1** Tạo `backend/app/modules/b2b/{__init__,models,schemas,service,router}.py` với `b2b_partners` (`type`, `tax_code`, `license_url`, `tier_level`, `credit_limit`, `current_debt`, `status`) & `contracts`.
- [ ] **T14.2** Implement `POST /api/v1/ecom/b2b/register` nộp hồ sơ đăng ký Đại lý/Nhà thuốc kèm file GPKD lên MinIO.
- [ ] **T14.3** Implement Admin API duyệt/từ chối B2B, gán `tier_level` (Cấp 1/2/3) & `credit_limit` (`require_permission("ecom", "approve")` + `write_audit`).
- [ ] **T14.4** Implement logic tính giá sỉ bậc thang theo `tier_level` & số lượng đặt, kiểm tra hạn mức công nợ khi đặt đơn B2B, ghi nhận yêu cầu xuất VAT.
- [ ] **T14.5** Viết `backend/tests/test_b2b.py`.
- [ ] **T14.6** Tạo `frontend/features/b2b-portal/` + `/shop/b2b` (Form đăng ký, Bảng giá sỉ bậc thang, Công nợ & Đặt đơn B2B).
- [ ] **T14.7** Tạo `frontend/features/b2b-admin/` + `/admin/b2b` (duyệt đại lý, cấu hình cấp sỉ & hạn mức công nợ).

## T15 — Backend & Frontend Cổng HTX, Đặt cọc Lô Pre-order & R&D (`FR-EC-12`, `FR-EC-13`, `FR-EC-15` · P1/P2)
- [ ] **T15.1** Mở rộng `b2b` với API đăng ký **Hợp tác HTX & Bao tiêu** (`FR-EC-12`: diện tích nhà nấm, nhu cầu phôi/IoT `8×17m`, lịch khảo sát thực tế).
- [ ] **T15.2** Implement API **Đặt cọc Lô Sản xuất Pre-order** (`FR-EC-13`): đọc các Lô đang ở giai đoạn *Ươm sợi / Ra quả thể* từ Dự án 2 (ngày tuổi, sản lượng dự kiến còn nhận cọc).
- [ ] **T15.3** Implement tạo đơn Pre-order & theo dõi tiến độ nuôi của Lô đã cọc trên Portal.
- [ ] **T15.4** Implement API **Cổng R&D** (`FR-EC-15`): công bố đề tài khoa học, dữ liệu hoạt chất & form liên hệ chuyển giao công nghệ cho trường Đại học.
- [ ] **T15.5** Tạo `frontend/app/shop/coop/page.tsx` (trang Hợp tác HTX & Bao tiêu).
- [ ] **T15.6** Tạo `frontend/app/shop/preorder/page.tsx` (danh sách lô đang nuôi, tiến độ ngày tuổi & form đặt cọc).
- [ ] **T15.7** Tạo `frontend/app/shop/research/page.tsx` (Cổng R&D) & kiểm tra tiêu chí **`[P1-04]`**.

## T16 — Backend & Frontend Blog SEO & Thông báo Đa kênh (`FR-EC-16`, `FR-EC-17` · P1)
- [ ] **T16.1** Tạo `backend/app/modules/cms/{__init__,models,schemas,service,router}.py` với `blog_posts` (`slug`, `content_md`, `category`, `seo_title`, `seo_desc`, `published_at`).
- [ ] **T16.2** Tạo `frontend/features/cms/` + `/admin/blog` để Admin soạn thảo, xuất bản bài viết khoa học.
- [ ] **T16.3** Tạo `/shop/blog` và `/shop/blog/[slug]` render SSR/ISR, nhúng **JSON-LD Schema.org** (`Product`, `FAQ`, `Article`).
- [ ] **T16.4** Tạo `frontend/app/sitemap.ts` và `frontend/app/robots.ts` tự động sinh sitemap từ sản phẩm & bài viết.
- [ ] **T16.5** Tạo `backend/app/modules/notifications/{__init__,service}.py` với adapter **Zalo ZNS** & **SMTP Email**.
- [ ] **T16.6** Tạo Celery task gửi thông báo xác nhận đơn hàng & cập nhật mã vận đơn.
- [ ] **T16.7** Tạo Celery Beat schedule nhắc lịch tái mua sau `25–30 ngày` kể từ khi khách nhận hộp nấm/trà.

## T17 — Backend & Frontend AI Chatbot Tư vấn Dược liệu RAG (`FR-EC-18` · P1)
- [ ] **T17.1** Kích hoạt extension `pgvector` trong PostgreSQL 16 (migration) và tạo bảng `rag_docs` (vector `1536 dims`) + `chat_sessions`.
- [ ] **T17.2** Tạo `backend/app/modules/ai_ecom/{__init__,models,schemas,service,router}.py`.
- [ ] **T17.3** Viết script nạp & chunking tài liệu *P. sanguineus*, bảng Cinnabarin/Beta-Glucan, hướng dẫn dùng, chính sách đại lý vào `rag_docs`.
- [ ] **T17.4** Implement `POST /api/v1/ai/chat/consult`: truy vấn `pgvector` lấy đoạn gốc (`grounding`) -> LLM sinh câu trả lời + **Anti-Hallucination Guardrails** (cấm bịa công dụng chữa bệnh, chèn cảnh báo y tế) + đính kèm thẻ sản phẩm mua ngay.
- [ ] **T17.5** Viết `backend/tests/test_ai_chat.py` (kiểm tra câu hỏi nhạy cảm y tế phải có khuyến cáo an toàn & trích dẫn).
- [ ] **T17.6** Tạo `frontend/features/ai-assistant/` (`AiChatWidget.tsx` nổi toàn trang & `ProductAiConsultant.tsx` nhúng trong Chi tiết SP theo Wireframe Sơ đồ 4).
- [ ] **T17.7** Kiểm tra đáp ứng tiêu chí **`[P1-03]`** (AI Chatbot RAG chuẩn khoa học, không ảo giác).

## T18 — Backend & Frontend Tìm kiếm Ngữ nghĩa, Gợi ý Combo & Chống đơn ảo (`FR-EC-19`, `FR-EC-20` · P1/P2)
- [ ] **T18.1** Kích hoạt `pg_trgm` (tìm tiếng Việt không dấu) kết hợp `pgvector` cho endpoint tìm kiếm ngữ nghĩa theo triệu chứng/nhu cầu (`GET /api/v1/ecom/search/semantic`).
- [ ] **T18.2** Implement engine gợi ý Combo Cross-sell / Up-sell dựa trên hành vi & chu kỳ tiêu thụ (`GET /api/v1/ecom/recommendations`).
- [ ] **T18.3** Tạo thanh tìm kiếm thông minh trên `StoreHeader` và khối *"AI Gợi ý Combo Phù hợp"* trên Chi tiết SP / Giỏ hàng.
- [ ] **T18.4** Implement module chấm điểm rủi ro đơn COD mới (`anti_fraud_score`: tần suất đặt, lịch sử hủy/bom hàng, bất thường địa chỉ/IP) -> yêu cầu cọc trước nếu vượt ngưỡng.
- [ ] **T18.5** Tạo bảng `return_requests` & API gửi khiếu nại/đổi trả kèm ảnh hộp & mã QR đồng bộ về Admin.
- [ ] **T18.6** Tạo UI cảnh báo yêu cầu cọc tại Checkout (khi rủi ro cao) & form gửi đổi trả trong `/shop/account`.
- [ ] **T18.7** Thêm tab xử lý khiếu nại/đổi trả vào Admin `/admin/orders`.

## T19 — Backend & Frontend Hệ thống CTV / Affiliate (`FR-EC-14` · P2)
- [ ] **T19.1** Tạo `backend/app/modules/affiliate/{__init__,models,schemas,service,router}.py` với `affiliates`, `affiliate_links`, `commission_ledger`.
- [ ] **T19.2** Implement cấp link giới thiệu & mã coupon cá nhân cho dược sĩ/CTV.
- [ ] **T19.3** Implement tracking middleware/cookie **30 ngày** trên Storefront khi khách truy cập qua link giới thiệu (`?ref=...`).
- [ ] **T19.4** Implement tự động tính hoa hồng `8–15%` theo tỷ lệ từng nhóm sản phẩm khi đơn hàng chuyển trạng thái hoàn tất.
- [ ] **T19.5** Tạo Portal CTV (`/shop/affiliate`) xem link, thống kê đơn, số dư ví hoa hồng & gửi yêu cầu đối soát.
- [ ] **T19.6** Tạo màn hình Admin duyệt đối soát chi trả hoa hồng (`/admin/affiliates`).

## T20 — Tối ưu Hiệu năng (NFR), Bảo mật & Nghiệm thu Go-Live (`[P1-01..04]`)
- [ ] **T20.1** Cấu hình Redis cache cho Trang chủ, Danh mục, Ticker IoT và Cloudflare CDN đảm bảo tốc độ tải `< 1.5s`.
- [ ] **T20.2** Cấu hình Rate Limiting cho các API nhạy cảm (OTP login, AI Chatbot, Checkout, Webhook).
- [ ] **T20.3** Kiểm tra bảo mật toàn bộ webhook thanh toán/3PL (verify signature, chống replay attack) & phân tách quyền Customer vs Admin RBAC.
- [ ] **T20.4** Chạy load test giả lập `200` phiên mua hàng đồng thời/phút kiểm tra DB lock `qty_reserved` & thời gian phản hồi.
- [ ] **T20.5** Chạy toàn bộ test suite (`pytest` backend + `tsc --noEmit` / `next build` frontend).
- [ ] **T20.6** Nghiệm thu ký nhận **4 Tiêu chí Vàng Dự án 1**: `[P1-01]` VietQR `< 30s`, `[P1-02]` Hồ sơ Lô IoT đúng, `[P1-03]` AI RAG không ảo giác, `[P1-04]` Cổng B2B giá sỉ bậc thang & đặt cọc Lô.
