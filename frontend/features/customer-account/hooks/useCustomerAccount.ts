"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";
import type {
  CustomerAddress,
  CustomerAddressFormInput,
  CustomerOrder,
  CustomerProfile,
  LoyaltyTransaction,
} from "../types";

export function useCustomerAccount() {
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loyaltyTxs, setLoyaltyTxs] = useState<LoyaltyTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const token = service.getCustomerToken();
    if (!token) {
      setLoading(false);
      router.replace("/shop/login");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [me, addrs, ords, loy] = await Promise.all([
        service.fetchProfile(),
        service.listAddresses(),
        service.listOrders(),
        service.fetchLoyalty(),
      ]);
      setProfile(me);
      service.saveCustomerSession(token, me.fullName);
      setAddresses(addrs);
      setOrders(ords);
      setLoyaltyTxs(loy.transactions);
    } catch (err) {
      const msg = errorMessage(err);
      if (msg.includes("đăng nhập") || msg.includes("401")) {
        service.clearCustomerSession();
        router.replace("/shop/login");
        return;
      }
      setError(msg);
      notify.error("Không tải được thông tin tài khoản", msg);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveProfile = useCallback(
    async (input: { fullName?: string; email?: string; phone?: string }) => {
      setBusy(true);
      try {
        const updated = await service.updateProfile(input);
        setProfile(updated);
        service.saveCustomerSession(service.getCustomerToken(), updated.fullName);
        notify.success("Đã cập nhật hồ sơ thành công");
        return true;
      } catch (err) {
        notify.error("Cập nhật hồ sơ thất bại", errorMessage(err));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const addAddress = useCallback(
    async (input: CustomerAddressFormInput) => {
      setBusy(true);
      try {
        await service.createAddress(input);
        await reload();
        notify.success("Đã lưu địa chỉ mới");
        return true;
      } catch (err) {
        notify.error("Lưu địa chỉ thất bại", errorMessage(err));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const setDefaultAddress = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        await service.updateAddress(id, { isDefault: true });
        await reload();
        notify.success("Đã đặt làm địa chỉ mặc định");
      } catch (err) {
        notify.error("Không thể cập nhật địa chỉ mặc định", errorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const removeAddress = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        await service.deleteAddress(id);
        await reload();
        notify.success("Đã xóa địa chỉ");
      } catch (err) {
        notify.error("Xóa địa chỉ thất bại", errorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const downloadInvoice = useCallback(async (orderCode: string) => {
    try {
      await service.downloadInvoicePdf(orderCode);
      notify.success("Đang tải hóa đơn PDF", `HoaDon-${orderCode}.pdf`);
    } catch (err) {
      notify.error("Tải hóa đơn thất bại", errorMessage(err));
    }
  }, []);

  const claimQrPoints = useCallback(
    async (qrSerial: string, batchCode?: string) => {
      setBusy(true);
      try {
        const res = await service.claimQrScan(qrSerial, batchCode);
        if (res.awarded) {
          notify.success("Tích điểm thành công!", res.message);
        } else {
          notify.error("Tem QR đã được tích điểm", res.message);
        }
        await reload();
        return res.awarded;
      } catch (err) {
        notify.error("Không thể tích điểm tem QR", errorMessage(err));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const cancelOrder = useCallback(
    async (orderCode: string) => {
      setBusy(true);
      try {
        await service.cancelCustomerOrder(orderCode);
        await reload();
        notify.success("Đã hủy đơn hàng", `Đơn ${orderCode} đã được hủy và hoàn tồn kho`);
        return true;
      } catch (err) {
        notify.error("Không thể hủy đơn hàng", errorMessage(err));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const logout = useCallback(() => {
    service.clearCustomerSession();
    notify.success("Đã đăng xuất tài khoản");
    router.push("/shop");
  }, [router]);

  return {
    profile,
    addresses,
    orders,
    loyaltyTxs,
    loading,
    busy,
    error,
    reload,
    saveProfile,
    addAddress,
    setDefaultAddress,
    removeAddress,
    downloadInvoice,
    cancelOrder,
    claimQrPoints,
    logout,
  };
}
