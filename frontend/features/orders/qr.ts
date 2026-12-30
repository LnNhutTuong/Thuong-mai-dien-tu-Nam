// Ảnh điện thoại rất lớn: thử cỡ vừa trước cho nhanh, không đọc được mới thử cỡ khác
const SIDES = [1000, 1600, 600];

/** Đọc mã QR trong ảnh chụp. Trả về null nếu không thấy mã. */
export async function readQrFromPhoto(file: File): Promise<string | null> {
  // nạp thư viện khi cần, để trang đơn hàng không nặng thêm với người không quét
  const { default: jsQR } = await import("jsqr");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Trình duyệt không xử lý được ảnh");
    const longest = Math.max(bitmap.width, bitmap.height);
    for (const scale of new Set(SIDES.map((side) => Math.min(1, side / longest)))) {
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(image.data, image.width, image.height)?.data.trim();
      if (found) return found;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
