"""Kiểm tra và chuẩn hóa số điện thoại Việt Nam."""

import re

_SEPARATORS = re.compile(r"[\s.\-()]+")
_COUNTRY_CODE = re.compile(r"^(\+84|84(?=[0-9]{9,10}$))")
# Di động: 10 số, đầu 03/05/07/08/09. Cố định: 11 số, đầu 02.
_VN_PHONE = re.compile(r"0(?:[35789][0-9]{8}|2[0-9]{9})")


def normalize_vn_phone(value: str) -> str:
    """Trả về dạng 0xxxxxxxxx. Ném ValueError nếu không phải số Việt Nam."""
    phone = _COUNTRY_CODE.sub("0", _SEPARATORS.sub("", value))
    if not _VN_PHONE.fullmatch(phone):
        raise ValueError("Số điện thoại Việt Nam không hợp lệ")
    return phone
