export const CART_SESSION_KEY = "mct_cart_session_v1";
export const CUSTOMER_TOKEN_KEY = "mct_customer_token_v1";

function decodeCustomerSub(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64);
    const payload = JSON.parse(json) as { sub?: string; type?: string };
    if (payload.type === "customer_access" && payload.sub) {
      return String(payload.sub);
    }
  } catch {
    // ignore malformed token
  }
  return null;
}

/**
 * Lấy mã phiên giỏ hàng hiện tại:
 * - Nếu khách hàng đã đăng nhập -> dùng khóa cố định `cust-<id>` để giữ giỏ hàng riêng theo từng tài khoản.
 * - Nếu khách vãng lai -> dùng/tạo mã phiên ngẫu nhiên trong localStorage.
 */
export function getActiveCartSessionId(createIfMissing = true): string {
  if (typeof window === "undefined") return "";
  try {
    const custToken = window.localStorage.getItem(CUSTOMER_TOKEN_KEY);
    if (custToken) {
      const sub = decodeCustomerSub(custToken);
      if (sub) {
        const custSid = `cust-${sub}`;
        window.localStorage.setItem(CART_SESSION_KEY, custSid);
        return custSid;
      }
    }

    let sid = window.localStorage.getItem(CART_SESSION_KEY) ?? "";
    if ((!sid || sid.startsWith("cust-")) && createIfMissing) {
      sid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "")
          : `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(CART_SESSION_KEY, sid);
    }
    return sid.startsWith("cust-") ? "" : sid;
  } catch {
    return "";
  }
}
