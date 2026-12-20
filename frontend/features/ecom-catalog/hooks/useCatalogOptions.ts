"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";
import type { EcomCategoryOption, SkuOption } from "../types";

export interface UseCatalogOptions {
  categories: EcomCategoryOption[];
  skus: SkuOption[];
  loading: boolean;
}

export function useCatalogOptions(): UseCatalogOptions {
  const [categories, setCategories] = useState<EcomCategoryOption[]>([]);
  const [skus, setSkus] = useState<SkuOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([service.listCategoryOptions(), service.listSkuOptions()])
      .then(([cats, skuList]) => {
        if (!active) return;
        setCategories(cats);
        setSkus(skuList);
      })
      .catch((err) => {
        if (active) notify.error("Tải danh mục / SKU thất bại", errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { categories, skus, loading };
}
