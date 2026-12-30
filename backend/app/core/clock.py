from datetime import date, datetime, timedelta, timezone

VN = timezone(timedelta(hours=7))   # Việt Nam không đổi giờ theo mùa


def today_vn() -> date:
    """Ngày theo giờ Việt Nam. date.today() trong container là giờ UTC nên lệch từ 0h đến 7h."""
    return datetime.now(VN).date()
