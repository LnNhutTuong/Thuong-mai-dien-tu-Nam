"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
import * as service from "../service";
import type { ActionResult, Product, ProductFilter, ProductInput } from "../types";

export interface UseProducts {
  products: Product[];
  loading: boolean;
  error: string | null;
  create: (input: ProductInput) => Promise<ActionResult>;
  update: (id: number, input: ProductInput) => Promise<ActionResult>;
  remove: (id: number) => Promise<ActionResult>;
}

/** onChanged: gọi sau khi thêm/sửa/xóa để nơi khác (ví dụ số hàng của danh mục) được nạp lại. */
export function useProducts(filter: ProductFilter, onChanged: () => void): UseProducts {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { categoryId, search } = filter;

  const discard = useAutoRefresh(
    () => service.listProducts({ categoryId, search }),
    (next) => {
      setProducts(next);
      setError(null);
    },
  );

  const reload = useCallback(async () => {
    discard();
    setLoading(true);
    setError(null);
    try {
      setProducts(await service.listProducts({ categoryId, search }));
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Tải danh sách hàng hóa thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, [categoryId, search, discard]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      messages: { success: string; error: string },
    ): Promise<ActionResult> => {
      try {
        await action();
        await reload();
        onChanged();
        notify.success(messages.success);
        return { ok: true };
      } catch (err) {
        const msg = errorMessage(err);
        notify.error(messages.error, msg);
        return { ok: false, error: msg };
      }
    },
    [reload, onChanged],
  );

  return {
    products, loading, error,
    create: (input) =>
      run(() => service.createProduct(input), {
        success: "Thêm hàng hóa thành công",
        error: "Thêm hàng hóa thất bại",
      }),
    update: (id, input) =>
      run(() => service.updateProduct(id, input), {
        success: "Sửa hàng hóa thành công",
        error: "Sửa hàng hóa thất bại",
      }),
    remove: (id) =>
      run(() => service.deleteProduct(id), {
        success: "Xóa hàng hóa thành công",
        error: "Xóa hàng hóa thất bại",
      }),
  };
}
