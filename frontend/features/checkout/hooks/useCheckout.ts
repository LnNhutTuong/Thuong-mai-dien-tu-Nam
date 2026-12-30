"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";
import type {
  CheckoutAddressErrors,
  CheckoutAddressForm,
  CheckoutCartItem,
  CheckoutOrder,
  PaymentMethod,
  ShippingProviderCode,
  ShippingQuote,
} from "../types";

const SESSION_KEY = "mct_cart_session_v1";
const SELECTED_KEY = "mct_cart_selected_v1";
const RESERVE_KEY = "mct_cart_reservation_v1";
const COUNT_KEY = "mct_cart_count_v1";

function getSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

function getSavedSelectedIds(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SELECTED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === "number") : [];
  } catch {
    return [];
  }
}

function getSavedReservation(): { reservationToken: string; expiresAt: string; lotCodes: string[] } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RESERVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { reservationToken?: string; expiresAt?: string; lotCodes?: string[] };
    if (!parsed.reservationToken || !parsed.expiresAt) return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      window.localStorage.removeItem(RESERVE_KEY);
      return null;
    }
    return {
      reservationToken: parsed.reservationToken,
      expiresAt: parsed.expiresAt,
      lotCodes: parsed.lotCodes ?? [],
    };
  } catch {
    return null;
  }
}

function clearSavedReservation() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RESERVE_KEY);
    window.localStorage.removeItem(SELECTED_KEY);
  } catch {
    // Bỏ qua
  }
}

const INITIAL_ADDRESS: CheckoutAddressForm = {
  channel: "b2c",
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  province: "",
  district: "",
  ward: "",
  streetAddress: "",
  note: "",
};

export function useCheckout() {
  const router = useRouter();
  const [items, setItems] = useState<CheckoutCartItem[]>([]);
  const [loadingCart, setLoadingCart] = useState(true);
  const [cartError, setCartError] = useState<string | null>(null);

  const [address, setAddress] = useState<CheckoutAddressForm>(INITIAL_ADDRESS);
  const [fieldErrors, setFieldErrors] = useState<CheckoutAddressErrors>({});

  const [quotes, setQuotes] = useState<ShippingQuote[]>([]);
  const [totalWeightGrams, setTotalWeightGrams] = useState(0);
  const [selectedProvider, setSelectedProvider] = useState<ShippingProviderCode>("ghtk");
  const [loadingShipping, setLoadingShipping] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("vietqr");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [reservation, setReservation] = useState<{
    reservationToken: string;
    expiresAt: string;
    lotCodes: string[];
  } | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // Đơn hàng VietQR đang chờ đối soát trong modal (< 30s)
  const [pendingVietqrOrder, setPendingVietqrOrder] = useState<CheckoutOrder | null>(null);
  const [vietqrPaid, setVietqrPaid] = useState(false);

  // 1. Tải đúng danh sách món được chọn (ưu tiên ?item=ID khi bấm Mua ngay, sau đó tới mct_cart_selected_v1)
  const loadCheckoutItems = useCallback(async () => {
    setLoadingCart(true);
    setCartError(null);
    try {
      const sid = getSessionId();
      const [cart, autofill] = await Promise.all([
        service.fetchCheckoutCart(sid),
        service.fetchCustomerAutofill(),
      ]);

      let targetIds: number[] = [];
      if (typeof window !== "undefined") {
        const param = new URLSearchParams(window.location.search).get("item");
        const singleId = param ? Number.parseInt(param, 10) : NaN;
        if (Number.isFinite(singleId) && singleId > 0) {
          targetIds = [singleId];
        }
      }
      if (targetIds.length === 0) {
        targetIds = getSavedSelectedIds();
      }

      const filtered =
        targetIds.length > 0
          ? cart.items.filter((it) => targetIds.includes(it.id))
          : cart.items;
      setItems(filtered);
      setReservation(getSavedReservation());

      if (autofill) {
        setAddress((prev) => ({
          ...prev,
          customerName: prev.customerName || autofill.customerName || "",
          customerPhone: prev.customerPhone || autofill.customerPhone || "",
          customerEmail: prev.customerEmail || autofill.customerEmail || "",
          province: prev.province || autofill.province || "",
          ward: prev.ward || autofill.ward || "",
          streetAddress: prev.streetAddress || autofill.streetAddress || "",
        }));
      }
    } catch (err) {
      setCartError(errorMessage(err));
    } finally {
      setLoadingCart(false);
    }
  }, []);

  useEffect(() => {
    void loadCheckoutItems();
    const onReload = () => {
      if (typeof window !== "undefined" && window.location.search.includes("item=")) {
        window.history.replaceState(null, "", "/shop/checkout");
      }
      void loadCheckoutItems();
    };
    window.addEventListener("mct-checkout-reload", onReload);
    return () => window.removeEventListener("mct-checkout-reload", onReload);
  }, [loadCheckoutItems]);

  const updateItemQty = useCallback(
    async (itemId: number, nextQty: number) => {
      if (nextQty < 1) return;
      try {
        const sid = getSessionId();
        const nextCart = await service.updateCheckoutCartQty(sid, itemId, Math.min(999, nextQty));
        const currentIds = new Set(items.map((it) => it.id));
        setItems(nextCart.items.filter((it) => currentIds.has(it.id)));
        setReservation(null);
        setRemainingSeconds(0);
        window.localStorage.setItem(COUNT_KEY, String(nextCart.totalItems));
        window.dispatchEvent(new CustomEvent<number>("mct-cart-updated", { detail: nextCart.totalItems }));
        window.dispatchEvent(new Event("mct-cart-reload"));
      } catch (err) {
        notify.error("Không cập nhật được số lượng", errorMessage(err));
      }
    },
    [items],
  );

  const removeItem = useCallback(
    async (itemId: number) => {
      try {
        const sid = getSessionId();
        const nextCart = await service.removeCheckoutCartItem(sid, itemId);
        const remainingIds = items.filter((it) => it.id !== itemId).map((it) => it.id);
        setItems(nextCart.items.filter((it) => remainingIds.includes(it.id)));
        window.localStorage.setItem(SELECTED_KEY, JSON.stringify(remainingIds));
        setReservation(null);
        setRemainingSeconds(0);
        window.localStorage.setItem(COUNT_KEY, String(nextCart.totalItems));
        window.dispatchEvent(new CustomEvent<number>("mct-cart-updated", { detail: nextCart.totalItems }));
        window.dispatchEvent(new Event("mct-cart-reload"));
      } catch (err) {
        notify.error("Không xóa được sản phẩm", errorMessage(err));
      }
    },
    [items],
  );

  // 2. Đồng hồ đếm ngược giữ chỗ 15 phút
  useEffect(() => {
    if (!reservation) {
      setRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(reservation.expiresAt).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(diff);
      if (diff === 0) {
        setReservation(null);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [reservation]);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.lineTotal, 0),
    [items],
  );

  // 3. Tự động tính phí giao hàng GHTK / GHN / Viettel Post ngay khi khách chọn Tỉnh/Thành phố
  useEffect(() => {
    if (items.length === 0 || address.province.trim().length < 2) {
      setQuotes([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingShipping(true);
      setShippingError(null);
      try {
        const sid = getSessionId();
        const res = await service.calculateShippingQuotes(sid, {
          province: address.province.trim(),
          district: address.ward.trim() || address.province.trim(),
          ward: address.ward.trim() || undefined,
          address: address.streetAddress.trim() || undefined,
          items: items.map((it) => ({ variantId: it.variantId, quantity: it.quantity })),
          orderValue: subtotal,
        });
        if (cancelled) return;
        setQuotes(res.quotes);
        setTotalWeightGrams(res.totalWeightGrams);
        if (res.quotes.length > 0 && !res.quotes.some((q) => q.provider === selectedProvider)) {
          setSelectedProvider(res.quotes[0].provider);
        }
      } catch (err) {
        if (!cancelled) {
          setShippingError(errorMessage(err));
        }
      } finally {
        if (!cancelled) setLoadingShipping(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [items, address.province, address.ward, address.streetAddress, subtotal, selectedProvider]);

  // 4. Polling đối soát VietQR mỗi 2.5 giây -> tự động chuyển trang thành công < 30s ([P1-01])
  useEffect(() => {
    if (!pendingVietqrOrder || vietqrPaid) return;
    let active = true;
    const sid = getSessionId();
    const orderCode = pendingVietqrOrder.orderCode;

    const check = async () => {
      try {
        const st = await service.pollPaymentStatus(sid, orderCode);
        if (!active) return;
        if (st.paymentStatus === "paid" || st.orderStatus === "paid") {
          setVietqrPaid(true);
          notify.success("Thanh toán VietQR thành công!", `Đơn hàng ${orderCode} đã được xác nhận`);
          setTimeout(() => {
            router.push(`/shop/orders/${encodeURIComponent(orderCode)}?paid=1`);
          }, 1200);
        }
      } catch {
        // Giữ polling tiếp nếu mất mạng tạm thời
      }
    };

    const interval = setInterval(() => void check(), 2500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [pendingVietqrOrder, vietqrPaid, router]);

  const selectedQuote = useMemo(
    () => quotes.find((q) => q.provider === selectedProvider) ?? quotes[0] ?? null,
    [quotes, selectedProvider],
  );
  const shippingFee = selectedQuote?.totalFee ?? 0;
  const grandTotal = subtotal + shippingFee;

  const updateField = useCallback(
    <K extends keyof CheckoutAddressForm>(key: K, value: CheckoutAddressForm[K]) => {
      setAddress((prev) => ({ ...prev, [key]: value }));
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    },
    [],
  );

  const validate = useCallback((): boolean => {
    const errs: CheckoutAddressErrors = {};
    if (!address.customerName.trim()) {
      errs.customerName = "Vui lòng nhập họ tên người nhận";
    }
    const phone = address.customerPhone.replace(/\s+/g, "");
    if (!/^0\d{8,10}$/.test(phone)) {
      errs.customerPhone = "Số điện thoại không hợp lệ (ví dụ: 0909123456)";
    }
    if (address.customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.customerEmail.trim())) {
      errs.customerEmail = "Email không đúng định dạng";
    }
    if (!address.province.trim()) {
      errs.province = "Vui lòng chọn Tỉnh / Thành phố";
    }
    if (address.ward.trim().length < 2) {
      errs.ward = "Vui lòng nhập tên Phường / Xã / Đặc khu";
    }
    if (address.streetAddress.trim().length < 4) {
      errs.streetAddress = "Vui lòng nhập số nhà, tên đường cụ thể";
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }, [address]);

  const submitOrder = useCallback(async () => {
    if (items.length === 0) {
      notify.error("Giỏ hàng trống", "Vui lòng thêm sản phẩm trước khi đặt hàng");
      return;
    }
    if (!validate()) {
      notify.error("Thông tin chưa đầy đủ", "Vui lòng kiểm tra lại các ô báo đỏ");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const sid = getSessionId();
      const itemIds = items.map((it) => it.id);

      // Nếu chưa có giữ chỗ hoặc giữ chỗ vừa hết hạn -> tự giữ chỗ 15p trước khi tạo đơn
      let activeToken = reservation?.reservationToken;
      if (!activeToken || remainingSeconds <= 0) {
        const res = await service.reserveSelectedCart(sid, itemIds);
        activeToken = res.reservationToken;
        setReservation(res);
      }

      const fullAddress = [
        address.streetAddress.trim(),
        address.ward.trim(),
        address.district.trim(),
        address.province.trim(),
      ]
        .filter(Boolean)
        .join(", ");

      const order = await service.createCheckoutOrder(sid, {
        channel: address.channel,
        customerName: address.customerName.trim(),
        customerPhone: address.customerPhone.trim(),
        customerEmail: address.customerEmail.trim() || undefined,
        shippingAddress: fullAddress,
        paymentMethod,
        shippingFee,
        reservationToken: activeToken,
        itemIds,
        note: [
          selectedQuote ? `[Vận chuyển dự kiến: ${selectedQuote.providerName}]` : "",
          address.note.trim(),
        ]
          .filter(Boolean)
          .join(" "),
      });

      // Cập nhật lại badge & làm mới danh sách trong CartDrawer ngay lập tức
      clearSavedReservation();
      try {
        const nextCart = await service.fetchCheckoutCart(sid);
        window.localStorage.setItem(COUNT_KEY, String(nextCart.totalItems));
        window.dispatchEvent(new CustomEvent<number>("mct-cart-updated", { detail: nextCart.totalItems }));
        window.dispatchEvent(new Event("mct-cart-reload"));
      } catch {
        // Bỏ qua
      }

      if (paymentMethod === "vietqr") {
        setPendingVietqrOrder(order);
        notify.success("Đã tạo đơn hàng!", "Quét mã VietQR để đối soát tự động trong < 30 giây");
      } else {
        notify.success("Đặt hàng thành công!", `Mã đơn: ${order.orderCode}`);
        router.push(`/shop/orders/${encodeURIComponent(order.orderCode)}`);
      }
    } catch (err) {
      const msg = errorMessage(err);
      setSubmitError(msg);
      notify.error("Không thể tạo đơn hàng", msg);
    } finally {
      setSubmitting(false);
    }
  }, [
    items,
    validate,
    reservation,
    remainingSeconds,
    address,
    paymentMethod,
    shippingFee,
    selectedQuote,
    router,
  ]);

  return {
    items,
    loadingCart,
    cartError,
    updateItemQty,
    removeItem,
    address,
    fieldErrors,
    updateField,
    quotes,
    totalWeightGrams,
    selectedProvider,
    setSelectedProvider,
    loadingShipping,
    shippingError,
    paymentMethod,
    setPaymentMethod,
    subtotal,
    shippingFee,
    grandTotal,
    reservation,
    remainingSeconds,
    submitting,
    submitError,
    submitOrder,
    pendingVietqrOrder,
    vietqrPaid,
    closeVietqrModal: () => {
      if (pendingVietqrOrder) {
        router.push(`/shop/orders/${encodeURIComponent(pendingVietqrOrder.orderCode)}`);
      }
      setPendingVietqrOrder(null);
    },
  };
}
