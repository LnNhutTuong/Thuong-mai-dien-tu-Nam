"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { useAutoRefresh } from "@/shared/useAutoRefresh";
import * as service from "../service";
import type { ActionResult, Category, CategoryInput } from "../types";

export interface UseCategories {
  categories: Category[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  create: (input: CategoryInput) => Promise<ActionResult>;
  update: (id: number, input: CategoryInput) => Promise<ActionResult>;
  remove: (id: number) => Promise<ActionResult>;
}

export function useCategories(): UseCategories {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const discard = useAutoRefresh(
    service.listCategories,
    (next) => {
      setCategories(next);
      setError(null);
    },
  );

  const reload = useCallback(async () => {
    discard();
    setLoading(true);
    setError(null);
    try {
      setCategories(await service.listCategories());
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Tải danh sách danh mục thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, [discard]);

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
    categories, loading, error, reload,
    create: (input) =>
      run(() => service.createCategory(input), {
        success: "Thêm danh mục thành công",
        error: "Thêm danh mục thất bại",
      }),
    update: (id, input) =>
      run(() => service.updateCategory(id, input), {
        success: "Sửa danh mục thành công",
        error: "Sửa danh mục thất bại",
      }),
    remove: (id) =>
      run(() => service.deleteCategory(id), {
        success: "Xóa danh mục thành công",
        error: "Xóa danh mục thất bại",
      }),
  };
}
