"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";
import type {
  ActionResult,
  ComboItemInput,
  EcomProduct,
  EcomProductFilter,
  EcomProductInput,
  VariantInput,
} from "../types";

export interface UseEcomProducts {
  products: EcomProduct[];
  loading: boolean;
  error: string | null;
  create: (input: EcomProductInput) => Promise<ActionResult>;
  update: (id: number, input: EcomProductInput) => Promise<ActionResult>;
  remove: (id: number) => Promise<ActionResult>;
  createVariant: (ecomProductId: number, input: VariantInput) => Promise<ActionResult>;
  updateVariant: (variantId: number, input: VariantInput) => Promise<ActionResult>;
  removeVariant: (variantId: number) => Promise<ActionResult>;
  addComboItem: (comboProductId: number, input: ComboItemInput) => Promise<ActionResult>;
  removeComboItem: (comboProductId: number, itemId: number) => Promise<ActionResult>;
}

export function useEcomProducts(filter: EcomProductFilter): UseEcomProducts {
  const [products, setProducts] = useState<EcomProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { categoryId, search } = filter;

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProducts(await service.listAdminEcomProducts({ categoryId, search }));
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Tải danh sách sản phẩm TMĐT thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, [categoryId, search]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (action: () => Promise<unknown>, messages: { success: string; error: string }): Promise<ActionResult> => {
      try {
        await action();
        await reload();
        notify.success(messages.success);
        return { ok: true };
      } catch (err) {
        const msg = errorMessage(err);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload],
  );

  return {
    products,
    loading,
    error,
    create: (input) =>
      run(() => service.createEcomProduct(input), {
        success: "Thêm sản phẩm TMĐT thành công",
        error: "Thêm sản phẩm TMĐT thất bại",
      }),
    update: (id, input) =>
      run(() => service.updateEcomProduct(id, input), {
        success: "Cập nhật sản phẩm TMĐT thành công",
        error: "Cập nhật sản phẩm TMĐT thất bại",
      }),
    remove: (id) =>
      run(() => service.deleteEcomProduct(id), {
        success: "Xóa sản phẩm TMĐT thành công",
        error: "Xóa sản phẩm TMĐT thất bại",
      }),
    createVariant: (ecomProductId, input) =>
      run(() => service.createVariant(ecomProductId, input), {
        success: "Thêm biến thể đóng gói thành công",
        error: "Thêm biến thể đóng gói thất bại",
      }),
    updateVariant: (variantId, input) =>
      run(() => service.updateVariant(variantId, input), {
        success: "Cập nhật biến thể thành công",
        error: "Cập nhật biến thể thất bại",
      }),
    removeVariant: (variantId) =>
      run(() => service.deleteVariant(variantId), {
        success: "Xóa biến thể thành công",
        error: "Xóa biến thể thất bại",
      }),
    addComboItem: (comboProductId, input) =>
      run(() => service.addComboItem(comboProductId, input), {
        success: "Thêm thành phần Combo thành công",
        error: "Thêm thành phần Combo thất bại",
      }),
    removeComboItem: (comboProductId, itemId) =>
      run(() => service.removeComboItem(comboProductId, itemId), {
        success: "Xóa thành phần Combo thành công",
        error: "Xóa thành phần Combo thất bại",
      }),
  };
}
