"use client";

import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/shared/http";
import * as service from "../service";
import type { StoreProduct, StoreVariant } from "../types";

export interface UseProductDetail {
  product: StoreProduct | null;
  selectedVariant: StoreVariant | null;
  selectedVariantId: number | null;
  setSelectedVariantId: (id: number) => void;
  loading: boolean;
  error: string | null;
}

export function useProductDetail(slug: string): UseProductDetail {
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    service
      .getPublicProductBySlug(slug)
      .then((item) => {
        if (!active) return;
        setProduct(item);
        setSelectedVariantId(item.variants[0]?.id ?? null);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const selectedVariant = useMemo(
    () => product?.variants.find((v) => v.id === selectedVariantId) ?? product?.variants[0] ?? null,
    [product, selectedVariantId],
  );

  return { product, selectedVariant, selectedVariantId, setSelectedVariantId, loading, error };
}
