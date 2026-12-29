"""Dựng file Excel cho trang Tổng quan. Chỉ gồm các phần người dùng được phép xuất."""
from datetime import date
from decimal import Decimal
from io import BytesIO

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.modules.dashboard.schemas import CleanRateOut, HarvestOut, RevenueOut, StockOut, TopProductOut

HEADER_FONT = Font(bold=True)
HEADER_FILL = PatternFill("solid", fgColor="E8F5E9")
MONEY = "#,##0"
QUANTITY = "#,##0.###"
DATE = "dd/mm/yyyy"
STOCK_STATUS_LABELS = {"ok": "Còn hạn", "near_expiry": "Cận date", "expired": "Hết hạn", "defective": "Kho lỗi/hủy"}


def _number_format(wanted: str, value: object) -> str:
    """Số tròn không dùng định dạng lẻ, nếu không Excel hiện "5." ."""
    if wanted == QUANTITY and isinstance(value, (int, float, Decimal)) and value == int(value):
        return MONEY
    return wanted


def _sheet(book: Workbook, title: str, headers: list[str], rows: list[list], formats: dict[int, str]) -> Worksheet:
    sheet = book.create_sheet(title)
    for r, values in enumerate([headers, *rows], start=1):
        for c, value in enumerate(values, start=1):
            if isinstance(value, str):
                value = ILLEGAL_CHARACTERS_RE.sub("", value)
            cell = sheet.cell(row=r, column=c, value=value)
            if isinstance(value, str):
                cell.data_type = "s"   # tên hàng bắt đầu bằng "=" vẫn là chữ, không chạy thành công thức
            if r == 1:
                cell.font, cell.fill = HEADER_FONT, HEADER_FILL
            elif c in formats:
                cell.number_format = _number_format(formats[c], value)
    for c, header in enumerate(headers, start=1):
        width = max([len(header), *(len(str(row[c - 1] or "")) for row in rows)])
        sheet.column_dimensions[get_column_letter(c)].width = min(60, width + 4)
    sheet.freeze_panes = "A2"
    return sheet


def build_workbook(
    start: date, end: date, *,
    revenue: RevenueOut | None, top_products: list[TopProductOut],
    stock: StockOut | None, harvest: HarvestOut | None, clean: CleanRateOut | None,
) -> bytes:
    book = Workbook()
    book.remove(book.active)

    summary: list[list] = [["Từ ngày", start], ["Đến ngày", end]]
    if revenue:
        summary += [["Doanh thu B2C (đ)", revenue.b2c], ["Doanh thu B2B (đ)", revenue.b2b],
                    ["Tổng doanh thu (đ)", revenue.total], ["Số đơn đã xuất kho", revenue.order_count]]
    if harvest:
        summary += [["Sản lượng tươi (kg)", harvest.fresh_kg], ["Sản lượng khô (kg)", harvest.dry_kg]]
    if clean and clean.clean_percent is not None:
        summary += [["Tỷ lệ sạch mốc (%)", clean.clean_percent], ["Số bịch bị loại", clean.rejected_bag_count]]
    if stock:
        summary += [["Số lô đang còn hàng", stock.lot_count], ["Lô cận date", stock.near_expiry_count],
                    ["Lô hết hạn", stock.expired_count], ["Lô trong kho lỗi/hủy", stock.defective_count]]
    sheet = _sheet(book, "Tổng hợp", ["Chỉ tiêu", "Giá trị"], summary, {})
    for row in sheet.iter_rows(min_row=2, min_col=2, max_col=2):
        value = row[0].value
        if isinstance(value, date):
            row[0].number_format = DATE
        else:
            wanted = MONEY if "(đ)" in str(row[0].offset(0, -1).value) else QUANTITY
            row[0].number_format = _number_format(wanted, value)

    if revenue:
        _sheet(book, "Doanh thu", ["Từ ngày", "B2C (đ)", "B2B (đ)", "Tổng (đ)"],
               [[p.period_start, p.b2c, p.b2b, p.b2c + p.b2b] for p in revenue.series],
               {1: DATE, 2: MONEY, 3: MONEY, 4: MONEY})
        _sheet(book, "Bán chạy", ["SKU", "Tên hàng", "Đơn vị", "Số lượng", "Tiền hàng (đ)"],
               [[p.sku, p.product_name, p.unit, p.quantity, p.amount] for p in top_products],
               {4: QUANTITY, 5: MONEY})
    if stock:
        _sheet(book, "Tồn theo lô",
               ["Mã lô kho", "Lô sản xuất", "SKU", "Tên hàng", "Kho", "Đơn vị", "Tồn thực tế", "Đang giữ chỗ",
                "Hạn sử dụng", "Tình trạng"],
               [[x.lot_code, x.batch_code, x.sku, x.product_name, x.warehouse_name, x.unit, x.quantity_on_hand,
                 x.reserved_quantity, x.expiry_date, STOCK_STATUS_LABELS[x.status]] for x in stock.lots],
               {7: QUANTITY, 8: QUANTITY, 9: DATE})
    if harvest:
        _sheet(book, "Thu hoạch", ["Từ ngày", "Nấm tươi (kg)", "Nấm khô (kg)"],
               [[p.period_start, p.fresh_kg, p.dry_kg] for p in harvest.series],
               {1: DATE, 2: QUANTITY, 3: QUANTITY})
    if clean:
        _sheet(book, "Sạch mốc", ["Lô sản xuất", "Chặng", "Số bịch", "Bịch bị loại", "Tỷ lệ sạch (%)"],
               [[b.batch_code, b.status_label, b.bag_count, b.rejected_bag_count, b.clean_percent]
                for b in clean.batches],
               {5: "0.0"})

    buffer = BytesIO()
    book.save(buffer)
    return buffer.getvalue()
