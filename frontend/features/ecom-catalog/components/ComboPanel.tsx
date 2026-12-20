"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import type { ActionResult, ComboItemInput, EcomProduct, ProductVariant } from "../types";

export interface ComboPanelProps {
  combo: EcomProduct;
  allProducts: EcomProduct[];
  canEdit: boolean;
  onAdd: (comboProductId: number, input: ComboItemInput) => Promise<ActionResult>;
  onRemove: (comboProductId: number, itemId: number) => Promise<ActionResult>;
}

export function ComboPanel({ combo, allProducts, canEdit, onAdd, onRemove }: ComboPanelProps) {
  const availableVariants: Array<ProductVariant & { productName: string }> = allProducts
    .filter((p) => p.id !== combo.id && !p.isCombo)
    .flatMap((p) => p.variants.map((v) => ({ ...v, productName: p.name })));

  const [variantId, setVariantId] = useState<number>(availableVariants[0]?.id ?? 0);
  const [quantity, setQuantity] = useState("1");

  async function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!variantId) return;
    await onAdd(combo.id, { componentVariantId: variantId, quantity: Math.max(1, Number(quantity) || 1) });
  }

  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-900">Thành phần Combo</p>
      {combo.comboItems.length === 0 ? (
        <p className="text-xs text-slate-500">Chưa có thành phần nào trong Combo.</p>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {combo.comboItems.map((ci) => (
            <li key={ci.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 ring-1 ring-slate-200">
              <span>
                <span className="font-mono text-slate-600">{ci.componentSku}</span> — {ci.componentName} ({ci.packLabel}){" "}
                <strong className="text-brand">× {ci.quantity}</strong>
              </span>
              {canEdit && (
                <button
                  type="button"
                  aria-label="Xóa thành phần"
                  onClick={() => void onRemove(combo.id, ci.id)}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && availableVariants.length > 0 && (
        <form onSubmit={handleAdd} className="mt-2.5 flex flex-wrap items-center gap-2">
          <select
            value={String(variantId)}
            onChange={(e) => setVariantId(Number(e.target.value))}
            className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2 text-xs"
          >
            {availableVariants.map((v) => (
              <option key={v.id} value={String(v.id)}>
                {v.productName} — {v.packLabel} ({v.sku})
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-xs"
          />
          <Button type="submit" size="sm" variant="secondary">
            <Plus className="h-3.5 w-3.5" /> Thêm vào Combo
          </Button>
        </form>
      )}
    </div>
  );
}
