"""Sinh file hóa đơn PDF chuẩn (%PDF-1.4) nhẹ, không phụ thuộc thư viện C ngoài (T11.3)."""
from decimal import Decimal
import unicodedata


def _ascii_safe(text: str) -> str:
    """Chuyển tiếng Việt có dấu sang ASCII chuẩn cho font PDF Helvetica nhúng sẵn."""
    s = unicodedata.normalize("NFD", text)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d").replace("Đ", "D")
    s = "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in s)
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _fmt_vnd(amount: Decimal | int | float) -> str:
    val = int(Decimal(str(amount)).quantize(Decimal("1")))
    return f"{val:,} VND".replace(",", ".")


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
    """Trả về bytes của file PDF hóa đơn hợp lệ mở được trên mọi trình duyệt và PDF reader."""
    lines: list[tuple[int, int, str, bool]] = []  # (x, y, text, bold)
    y = 790

    def add(text: str, *, x: int = 48, bold: bool = False, step: int = 16) -> None:
        nonlocal y
        lines.append((x, y, _ascii_safe(text), bold))
        y -= step

    add("MOC CHI THAO - MEKONG GREEN AI", bold=True, step=20)
    add("HOA DON BAN HANG & TRUY XUAT NGUON GOC DUOC LIEU", bold=True, step=18)
    add("---------------------------------------------------------------------------", step=16)
    add(f"Ma don hang: {order_code}    |    Ngay tao: {created_at_str}", bold=True)
    add(f"Trang thai: {status_label}    |    Thanh toan: {payment_method_label} ({payment_status_label})")
    if tracking_no:
        add(f"Ma van don 3PL: {tracking_no}")
    add("")
    add("THONG TIN NGUOI NHAN", bold=True)
    add(f"Ho ten: {customer_name}    |    SDT: {customer_phone or '-'}")
    add(f"Dia chi: {(shipping_address or '-')[:90]}")
    add("---------------------------------------------------------------------------")
    add("CHI TIET SAN PHAM (GAN LO FEFO)", bold=True)

    for idx, it in enumerate(items, start=1):
        name = str(it.get("product_name", ""))[:52]
        qty = Decimal(str(it.get("quantity", 1))).normalize()
        unit = str(it.get("unit", ""))
        line_total = _fmt_vnd(it.get("line_total", 0))
        batch_code = it.get("batch_code") or "-"
        add(f"{idx}. {name}", bold=True, step=14)
        add(f"   SL: {qty} {unit}  |  Lo SX: {batch_code}  |  Thanh tien: {line_total}", step=16)
        if y < 140:
            break

    add("---------------------------------------------------------------------------")
    add(f"Tam tinh:          {_fmt_vnd(subtotal_amount)}")
    add(f"Phi giao hang:     {_fmt_vnd(shipping_fee)}")
    if discount_amount > 0:
        add(f"Giam gia:         -{_fmt_vnd(discount_amount)}")
    add(f"TONG THANH TOAN:   {_fmt_vnd(total_amount)}", bold=True, step=22)
    add("Cam on Quy khach da tin dung Nam Van Chi Do GACP-WHO - mocchithao.com", step=14)

    stream_cmds = ["BT"]
    for x, pos_y, txt, is_bold in lines:
        font = "/F2" if is_bold else "/F1"
        size = 11 if is_bold else 9.5
        stream_cmds.append(f"{font} {size} Tf 1 0 0 1 {x} {pos_y} Tm ({txt}) Tj")
    stream_cmds.append("ET")
    stream_bytes = "\n".join(stream_cmds).encode("latin-1")

    objects = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        (
            b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            b"/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj\n"
        ),
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n",
        (
            f"6 0 obj << /Length {len(stream_bytes)} >> stream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream endobj\n"
        ),
    ]

    buf = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(len(buf))
        buf.extend(obj)

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.extend(
        (
            f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(buf)
