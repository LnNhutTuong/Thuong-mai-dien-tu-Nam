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

const wardsCache = new Map<string, string[]>();
let provinceCodeMapPromise: Promise<Map<string, number>> | null = null;

async function getProvinceCodeMap(): Promise<Map<string, number>> {
  if (!provinceCodeMapPromise) {
    provinceCodeMapPromise = fetch("https://provinces.open-api.vn/api/v2/p/")
      .then((res) => (res.ok ? res.json() : []))
      .then((list: Array<{ code: number; name: string }>) => {
        const map = new Map<string, number>();
        for (const item of list) {
          map.set(stripVietnameseAccents(item.name), item.code);
        }
        return map;
      })
      .catch(() => new Map<string, number>());
  }
  return provinceCodeMapPromise;
}

export async function fetchWardsByProvinceName(provinceName: string): Promise<string[]> {
  const key = stripVietnameseAccents(provinceName);
  if (!key) return [];
  const cached = wardsCache.get(key);
  if (cached) return cached;

  try {
    const map = await getProvinceCodeMap();
    let code = map.get(key);
    if (!code) {
      for (const [k, c] of map.entries()) {
        if (k.includes(key) || key.includes(k)) {
          code = c;
          break;
        }
      }
    }
    if (!code) return [];
    const res = await fetch(`https://provinces.open-api.vn/api/v2/p/${code}?depth=2`);
    if (!res.ok) return [];
    const data = (await res.json()) as { wards?: Array<{ name: string }> };
    const wards = (data.wards ?? []).map((w) => w.name);
    wardsCache.set(key, wards);
    return wards;
  } catch {
    return [];
  }
}
