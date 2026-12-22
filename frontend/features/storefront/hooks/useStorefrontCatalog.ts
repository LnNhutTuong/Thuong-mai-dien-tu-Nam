"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import * as service from "../service";
import type { StoreCatalogFilter, StoreCategory, StoreProduct } from "../types";

export interface UseStorefrontCatalog {
  categories: StoreCategory[];
  products: StoreProduct[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useStorefrontCatalog(filter: StoreCatalogFilter): UseStorefrontCatalog {
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { categoryCode, uses, certification, weightGrams, minPrice, maxPrice, inStockOnly, search } = filter;

  useEffect(() => {
    let active = true;
    service
      .listPublicCategories()
      .then((cats) => {
        if (active) setCategories(cats);
      })
      .catch(() => {
        // Danh mục lỗi vẫn cho phép tải danh sách sản phẩm
      });
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await service.listPublicProducts({
        categoryCode,
        uses,
        certification,
        weightGrams,
        minPrice,
        maxPrice,
        inStockOnly,
        search,
      });
      setProducts(list);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [categoryCode, uses, certification, weightGrams, minPrice, maxPrice, inStockOnly, search]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { categories, products, loading, error, reload };
}
