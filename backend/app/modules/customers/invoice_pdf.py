"""Sinh file hóa đơn PDF chuẩn Unicode tiếng Việt có dấu, tối giản và thanh lịch (T11.3)."""
from decimal import Decimal
from pathlib import Path
from fpdf import FPDF

ASSETS_DIR = Path(__file__).resolve().parents[2] / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"
LOGO_PATH = ASSETS_DIR / "moc-chi-thao-logo.png"


def _fmt_vnd(amount: Decimal | int | float) -> str:
    val = int(Decimal(str(amount)).quantize(Decimal("1")))
    return f"{val:,} đ".replace(",", ".")


class _InvoicePDF(FPDF):
    def footer(self) -> None:
        self.set_y(-15)
        self.set_font("VN", "I", 8.5)
        self.set_text_color(120, 113, 108)
        self.cell(
            0,
            6,
            "Cảm ơn Quý khách đã tin dùng sản phẩm của Mộc Chi Thảo • mocchithao.com",
            align="C",
        )


def build_invoice_pdf(
    *,
    order_code: str,
    created_at_str: str,
    status_label: str,
    payment_method_label: str,
    payment_status_label: str,
    customer_name: str,
    customer_phone: str | None,
    shipping_address: str | None,
    tracking_no: str | None,
    items: list[dict],
    subtotal_amount: Decimal,
    shipping_fee: Decimal,
    discount_amount: Decimal,
    total_amount: Decimal,
) -> bytes:
    """Trả về bytes của file PDF hóa đơn Unicode tiếng Việt có dấu, thiết kế tối giản sạch sẽ."""
    pdf = _InvoicePDF(orientation="P", unit="mm", format="A4")
    pdf.set_title(f"Hoa don {order_code}")
    pdf.set_author("Moc Chi Thao")
    pdf.set_margins(16, 16, 16)
    pdf.set_auto_page_break(auto=True, margin=20)

    pdf.add_font("VN", "", str(FONTS_DIR / "arial.ttf"))
    pdf.add_font("VN", "B", str(FONTS_DIR / "arialbd.ttf"))
    pdf.add_font("VN", "I", str(FONTS_DIR / "ariali.ttf"))

    pdf.add_page()

    # 1. Header nền trắng tối giản
    if LOGO_PATH.exists():
        pdf.image(str(LOGO_PATH), x=16, y=15, w=15, h=15)

    pdf.set_xy(34, 15.5)
    pdf.set_font("VN", "B", 13)
    pdf.set_text_color(28, 25, 23)
    pdf.cell(85, 6, "MỘC CHI THẢO", new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(34)
    pdf.set_font("VN", "", 8.5)
    pdf.set_text_color(100, 95, 90)
    pdf.cell(85, 4.5, "Nấm Vân Chi Đỏ GACP-WHO • mocchithao.com", new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(34)
    pdf.cell(85, 4.5, "Hotline: 1900 6868")

    # Tiêu đề hóa đơn bên phải
    pdf.set_xy(120, 15.5)
    pdf.set_font("VN", "B", 14)
    pdf.set_text_color(28, 25, 23)
    pdf.cell(74, 6.5, "HÓA ĐƠN BÁN HÀNG", align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(120)
    pdf.set_font("VN", "B", 9)
    pdf.set_text_color(68, 64, 60)
    pdf.cell(74, 5, f"Mã đơn: {order_code}", align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(120)
    pdf.set_font("VN", "", 8.5)
    pdf.set_text_color(100, 95, 90)
    pdf.cell(74, 4.5, f"Ngày lập: {created_at_str}", align="R")

    # Đường kẻ ngang mảnh phân cách header
    pdf.set_draw_color(214, 211, 209)
    pdf.line(16, 35, 194, 35)

    # 2. Thông tin người nhận & đơn hàng (2 cột sạch sẽ)
    info_y = 41
    pdf.set_xy(16, info_y)
    pdf.set_font("VN", "B", 8.5)
    pdf.set_text_color(120, 113, 108)
    pdf.cell(84, 5, "NGƯỜI NHẬN")

    pdf.set_xy(16, info_y + 6)
    pdf.set_font("VN", "B", 9.5)
    pdf.set_text_color(28, 25, 23)
    pdf.cell(84, 5, customer_name or "Khách hàng")

    pdf.set_xy(16, info_y + 11.5)
    pdf.set_font("VN", "", 8.8)
    pdf.set_text_color(68, 64, 60)
    pdf.cell(84, 4.8, f"SĐT: {customer_phone or '-'}")

    pdf.set_xy(16, info_y + 17)
    pdf.multi_cell(84, 4.4, f"Địa chỉ: {shipping_address or '-'}")
    left_end_y = pdf.get_y()

    # Cột phải: Thông tin đơn hàng
    pdf.set_xy(110, info_y)
    pdf.set_font("VN", "B", 8.5)
    pdf.set_text_color(120, 113, 108)
    pdf.cell(84, 5, "THÔNG TIN ĐƠN HÀNG")

    pdf.set_xy(110, info_y + 6)
    pdf.set_font("VN", "", 8.8)
    pdf.set_text_color(68, 64, 60)
    pdf.cell(84, 5, f"Trạng thái: {status_label}")

    pdf.set_xy(110, info_y + 11.5)
    pdf.cell(84, 5, f"Thanh toán: {payment_method_label}")

    pdf.set_xy(110, info_y + 17)
    pdf.cell(84, 5, f"Tình trạng: {payment_status_label}")

    right_end_y = info_y + 22
    if tracking_no:
        pdf.set_xy(110, info_y + 22.5)
        pdf.cell(84, 5, f"Mã vận đơn: {tracking_no}")
        right_end_y = info_y + 28

    # 3. Bảng sản phẩm (tối giản, đường kẻ ngang mảnh)
    table_y = max(left_end_y, right_end_y) + 6
    pdf.set_y(table_y)

    col_w = [10, 72, 28, 18, 24, 26]  # tổng = 178mm (210 - 32)
    headers = ["STT", "Sản phẩm", "Lô SX", "SL", "Đơn giá", "Thành tiền"]
    aligns = ["C", "L", "C", "C", "R", "R"]

    pdf.set_fill_color(245, 245, 244)  # xám rất nhạt
    pdf.set_draw_color(214, 211, 209)
    pdf.set_text_color(28, 25, 23)
    pdf.set_font("VN", "B", 8.8)
    for w, h_txt, al in zip(col_w, headers, aligns):
        pdf.cell(w, 8.5, h_txt, border="TB", align=al, fill=True)
    pdf.ln()

    pdf.set_draw_color(231, 229, 228)
    for idx, it in enumerate(items, start=1):
        name = str(it.get("product_name", ""))
        batch_code = str(it.get("batch_code") or "-")
        qty_val = Decimal(str(it.get("quantity", 1))).normalize()
        unit = str(it.get("unit", ""))
        qty_str = f"{qty_val} {unit}".strip()
        line_total = Decimal(str(it.get("line_total", 0)))
        unit_price = it.get("unit_price")
        if unit_price is None:
            unit_price = (line_total / qty_val) if qty_val > 0 else line_total

        row_vals = [
            str(idx),
            name[:42] + ("..." if len(name) > 42 else ""),
            batch_code,
            qty_str,
            _fmt_vnd(unit_price),
            _fmt_vnd(line_total),
        ]

        pdf.set_text_color(41, 37, 36)
        for i, (w, val, al) in enumerate(zip(col_w, row_vals, aligns)):
            pdf.set_font("VN", "B" if i == 5 else "", 8.8)
            pdf.cell(w, 8.5, val, border="B", align=al)
        pdf.ln()

    # 4. Tổng kết thanh toán (căn phải gọn gàng)
    pdf.ln(5)
    summary_y = pdf.get_y()

    # Ghi chú ngắn bên trái
    pdf.set_xy(16, summary_y + 1)
    pdf.set_font("VN", "", 8.2)
    pdf.set_text_color(120, 113, 108)
    pdf.multi_cell(82, 4.4, "Sản phẩm xuất kho theo nguyên tắc FEFO.\nĐạt chuẩn GACP-WHO, truy xuất nguồn gốc từng lô.")

    sum_x = 116
    label_w = 42
    val_w = 36

    def add_sum_row(label: str, val: str, *, bold: bool = False, top_border: bool = False) -> None:
        pdf.set_x(sum_x)
        border = "T" if top_border else 0
        pdf.set_draw_color(214, 211, 209)
        pdf.set_text_color(28, 25, 23) if bold else pdf.set_text_color(87, 83, 78)
        pdf.set_font("VN", "B" if bold else "", 10 if bold else 9)
        pdf.cell(label_w, 7.5 if bold else 6.5, label, border=border, align="L")
        pdf.set_text_color(28, 25, 23)
        pdf.cell(val_w, 7.5 if bold else 6.5, val, border=border, align="R")
        pdf.ln()

    pdf.set_y(summary_y)
    add_sum_row("Tạm tính:", _fmt_vnd(subtotal_amount))
    add_sum_row("Phí giao hàng:", _fmt_vnd(shipping_fee))
    if discount_amount > 0:
        add_sum_row("Giảm giá:", f"-{_fmt_vnd(discount_amount)}")
    add_sum_row("Tổng thanh toán:", _fmt_vnd(total_amount), bold=True, top_border=True)

    return bytes(pdf.output())
