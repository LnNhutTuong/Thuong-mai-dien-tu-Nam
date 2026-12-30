/**
 * Danh sách 34 Tỉnh / Thành phố trực thuộc Trung ương của Việt Nam (từ 01/07/2025).
 * Đặt trong shared/ vì được dùng chung bởi checkout và customer-account (không chứa nghiệp vụ).
 */
export interface VietnamProvinceOption {
  name: string;
  mergedNote?: string;
}

export const VIETNAM_PROVINCES_34: readonly VietnamProvinceOption[] = [
  { name: "Thành phố Hà Nội" },
  { name: "Thành phố Hồ Chí Minh", mergedNote: "TP.HCM, Bình Dương, Bà Rịa - Vũng Tàu" },
  { name: "Thành phố Cần Thơ", mergedNote: "Cần Thơ, Hậu Giang, Sóc Trăng" },
  { name: "Thành phố Đà Nẵng", mergedNote: "Đà Nẵng, Quảng Nam" },
  { name: "Thành phố Hải Phòng", mergedNote: "Hải Phòng, Hải Dương" },
  { name: "Thành phố Huế" },
  { name: "Tỉnh An Giang", mergedNote: "An Giang, Kiên Giang" },
  { name: "Tỉnh Bắc Ninh", mergedNote: "Bắc Ninh, Bắc Giang" },
  { name: "Tỉnh Cà Mau", mergedNote: "Cà Mau, Bạc Liêu" },
  { name: "Tỉnh Cao Bằng" },
  { name: "Tỉnh Đắk Lắk", mergedNote: "Đắk Lắk, Phú Yên" },
  { name: "Tỉnh Điện Biên" },
  { name: "Tỉnh Đồng Nai", mergedNote: "Đồng Nai, Bình Phước" },
  { name: "Tỉnh Đồng Tháp", mergedNote: "Đồng Tháp, Tiền Giang" },
  { name: "Tỉnh Gia Lai", mergedNote: "Gia Lai, Bình Định" },
  { name: "Tỉnh Hà Tĩnh" },
  { name: "Tỉnh Hưng Yên", mergedNote: "Hưng Yên, Thái Bình" },
  { name: "Tỉnh Khánh Hòa", mergedNote: "Khánh Hòa, Ninh Thuận" },
  { name: "Tỉnh Lai Châu" },
  { name: "Tỉnh Lạng Sơn" },
  { name: "Tỉnh Lào Cai", mergedNote: "Lào Cai, Yên Bái" },
  { name: "Tỉnh Lâm Đồng", mergedNote: "Lâm Đồng, Đắk Nông, Bình Thuận" },
  { name: "Tỉnh Nghệ An" },
  { name: "Tỉnh Ninh Bình", mergedNote: "Ninh Bình, Hà Nam, Nam Định" },
  { name: "Tỉnh Phú Thọ", mergedNote: "Phú Thọ, Vĩnh Phúc, Hòa Bình" },
  { name: "Tỉnh Quảng Ngãi", mergedNote: "Quảng Ngãi, Kon Tum" },
  { name: "Tỉnh Quảng Ninh" },
  { name: "Tỉnh Quảng Trị", mergedNote: "Quảng Trị, Quảng Bình" },
  { name: "Tỉnh Sơn La" },
  { name: "Tỉnh Tây Ninh", mergedNote: "Tây Ninh, Long An" },
  { name: "Tỉnh Thái Nguyên", mergedNote: "Thái Nguyên, Bắc Kạn" },
  { name: "Tỉnh Thanh Hóa" },
  { name: "Tỉnh Tuyên Quang", mergedNote: "Tuyên Quang, Hà Giang" },
  { name: "Tỉnh Vĩnh Long", mergedNote: "Vĩnh Long, Bến Tre, Trà Vinh" },
];

export function stripVietnameseAccents(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}
