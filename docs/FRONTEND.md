# Quy ước Frontend (Next.js 15 + TypeScript strict)

## Luồng phụ thuộc (một chiều, không import ngược)
    app  →  components  →  hooks  →  service  →  types

## Cấu trúc
    frontend/
      app/                         # CHỈ routing của Next.js: page.tsx, layout.tsx
      features/<ten-feature>/      # auth, admin-shell, warehouses, ...
        types.ts                   # DTO (đúng JSON backend) + type dùng trong UI
        service.ts                 # gọi API, map DTO -> type UI
        hooks/                     # use<Ten>.ts: state + gọi service
        components/                # UI của feature
      shared/                      # tối thiểu, không chứa nghiệp vụ
        http.ts                    # apiRequest, ApiError, refresh token
        ui/                        # Button, TextField, SelectField, Modal, Alert, DataTable

## Trách nhiệm từng lớp
- types.ts: DTO (snake_case, giống API) tách riêng với type UI (camelCase). Không `any`.
- service.ts: hàm async thuần, không import React. Nhận/trả type rõ ràng.
- hooks/: giữ state (data, loading, error), gọi service, và gọi `notify.success` / `notify.error` (`@/shared/toast`) cho mọi thao tác tải/thêm/sửa/xóa. Không trả JSX, không gọi fetch trực tiếp.
- components/: chỉ render, lấy dữ liệu qua hook CỦA CHÍNH feature. Không gọi service trực tiếp. Form dùng `noValidate`, kiểm tra dữ liệu bằng tiếng Việt và truyền prop `error` vào `TextField`/`SelectField` để tô đỏ ô lỗi và hiển thị thông báo ngay dưới ô (không dùng popup mặc định của trình duyệt).
- app/: page.tsx ghép component vào route. Được phép "nối dây" giữa các feature bằng props
  (ví dụ: lấy quyền từ auth rồi truyền canCreate... vào WarehousesView).

## Quy tắc cấm
- Feature A không import từ feature B (app/ là nơi duy nhất được import nhiều feature).
- Lớp trên mới được import lớp dưới.
- shared/ chỉ thêm khi >= 2 feature cần VÀ không chứa nghiệp vụ. DataTable đã gom vào shared/ khi
  feature thứ 2 (products) cần bảng; warehouses và products đều dùng nó.

## Thêm một feature mới (ví dụ batches)
1. features/batches/types.ts   (DTO + type UI + type form + ActionResult)
2. features/batches/service.ts (map DTO <-> UI)
3. features/batches/hooks/useBatches.ts
4. features/batches/components/BatchesView.tsx (+ form)
5. app/admin/batches/page.tsx (lấy quyền, render view)
6. features/admin-shell/navigation.ts: đổi href của mục tương ứng từ null sang "/admin/batches"
Mẫu để sao chép: features/warehouses.
