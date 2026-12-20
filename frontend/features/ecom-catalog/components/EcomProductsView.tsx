"use client";

import { ChevronDown, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Fragment, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useCatalogOptions } from "../hooks/useCatalogOptions";
import { useEcomProducts } from "../hooks/useEcomProducts";
import type { EcomProduct, ProductVariant } from "../types";
import { ComboPanel } from "./ComboPanel";
import { EcomProductForm } from "./EcomProductForm";
import { VariantForm } from "./VariantForm";

export interface EcomProductsViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

export function EcomProductsView({ canCreate, canUpdate, canDelete }: EcomProductsViewProps) {
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [productModal, setProductModal] = useState<{ open: boolean; editing?: EcomProduct }>({ open: false });
  const [variantModal, setVariantModal] = useState<{ open: boolean; ecomProductId: number; editing?: ProductVariant }>({
    open: false,
    ecomProductId: 0,
  });
  const [deletingProduct, setDeletingProduct] = useState<EcomProduct | null>(null);
  const [deletingVariant, setDeletingVariant] = useState<ProductVariant | null>(null);

  const { categories, skus } = useCatalogOptions();
  const {
    products,
    loading,
    error,
    create,
    update,
    remove,
    createVariant,
    updateVariant,
    removeVariant,
    addComboItem,
    removeComboItem,
  } = useEcomProducts({ categoryId, search });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Sản phẩm TMĐT &amp; Biến thể</h1>
          <p className="text-sm text-slate-500">Quản lý hiển thị bán hàng, quy cách đóng gói, giá bán lẻ / B2B và Combo</p>
        </div>
        {canCreate && (
          <Button onClick={() => setProductModal({ open: true })}>
            <Plus className="h-4 w-4" /> Thêm sản phẩm TMĐT
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên hoặc slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
          />
        </div>
        <select
          value={categoryId === null ? "" : String(categoryId)}
          onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
        >
          <option value="">Tất cả danh mục</option>
          {categories.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {error && <Alert message={error} />}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="w-8 px-3 py-3" />
              <th className="px-4 py-3">Sản phẩm TMĐT</th>
              <th className="px-4 py-3">Danh mục</th>
              <th className="px-4 py-3">Chứng nhận / Lô</th>
              <th className="px-4 py-3">Biến thể</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Đang tải danh sách...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Chưa có sản phẩm TMĐT nào.
                </td>
              </tr>
            ) : (
              products.map((p) => {
                const expanded = expandedId === p.id;
                return (
                  <Fragment key={p.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          aria-label="Mở biến thể"
                          onClick={() => setExpandedId(expanded ? null : p.id)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-100"
                        >
                          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {p.name}{" "}
                          {p.isCombo && (
                            <Badge variant="brand" className="ml-1">
                              Combo
                            </Badge>
                          )}
                        </div>
                        <div className="font-mono text-xs text-slate-400">/{p.slug}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{p.categoryName}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {p.certifications.map((c) => (
                            <Badge key={c} variant="success">
                              {c}
                            </Badge>
                          ))}
                        </div>
                        {p.defaultBatchCode && (
                          <div className="mt-1 font-mono text-xs text-slate-500">Lô: {p.defaultBatchCode}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : p.id)}
                          className="text-xs font-medium text-brand hover:underline"
                        >
                          {p.variants.length} quy cách
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.isPublished ? "success" : "muted"}>
                          {p.isPublished ? "Đang mở bán" : "Đang ẩn"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canUpdate && (
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Sửa"
                              onClick={() => setProductModal({ open: true, editing: p })}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Xóa"
                              onClick={() => setDeletingProduct(p)}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-slate-50/60">
                        <td colSpan={7} className="px-6 py-4">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                              Danh sách biến thể quy cách ({p.variants.length})
                            </span>
                            {canCreate && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setVariantModal({ open: true, ecomProductId: p.id })}
                              >
                                <Plus className="h-3.5 w-3.5" /> Thêm quy cách
                              </Button>
                            )}
                          </div>
                          {p.variants.length === 0 ? (
                            <p className="text-xs text-slate-500">Chưa có quy cách đóng gói nào.</p>
                          ) : (
                            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                              <table className="w-full text-left text-xs">
                                <thead className="border-b bg-slate-50 text-slate-500">
                                  <tr>
                                    <th className="px-3 py-2">SKU</th>
                                    <th className="px-3 py-2">Quy cách</th>
                                    <th className="px-3 py-2">Khối lượng</th>
                                    <th className="px-3 py-2">Giá lẻ</th>
                                    <th className="px-3 py-2">Giá gốc</th>
                                    <th className="px-3 py-2">Trạng thái</th>
                                    <th className="px-3 py-2 text-right">Thao tác</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {p.variants.map((v) => (
                                    <tr key={v.id}>
                                      <td className="px-3 py-2 font-mono">{v.sku}</td>
                                      <td className="px-3 py-2 font-medium">{v.packLabel}</td>
                                      <td className="px-3 py-2">{v.weightGrams}g</td>
                                      <td className="px-3 py-2 font-medium text-brand">{formatVnd(v.retailPrice)}</td>
                                      <td className="px-3 py-2 text-slate-400 line-through">
                                        {v.compareAtPrice ? formatVnd(v.compareAtPrice) : "—"}
                                      </td>
                                      <td className="px-3 py-2">
                                        <Badge variant={v.isActive ? "success" : "muted"}>
                                          {v.isActive ? "Bật" : "Tắt"}
                                        </Badge>
                                      </td>
                                      <td className="px-3 py-2 text-right">
                                        {canUpdate && (
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            aria-label="Sửa biến thể"
                                            onClick={() =>
                                              setVariantModal({ open: true, ecomProductId: p.id, editing: v })
                                            }
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </Button>
                                        )}
                                        {canDelete && (
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            aria-label="Xóa biến thể"
                                            onClick={() => setDeletingVariant(v)}
                                          >
                                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                          </Button>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          {p.isCombo && (
                            <ComboPanel
                              combo={p}
                              allProducts={products}
                              canEdit={canUpdate}
                              onAdd={addComboItem}
                              onRemove={removeComboItem}
                            />
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {productModal.open && (
        <EcomProductForm
          initial={productModal.editing}
          categories={categories}
          onSubmit={(input) =>
            productModal.editing ? update(productModal.editing.id, input) : create(input)
          }
          onClose={() => setProductModal({ open: false })}
        />
      )}

      {variantModal.open && (
        <VariantForm
          initial={variantModal.editing}
          skus={skus}
          onSubmit={(input) =>
            variantModal.editing
              ? updateVariant(variantModal.editing.id, input)
              : createVariant(variantModal.ecomProductId, input)
          }
          onClose={() => setVariantModal({ open: false, ecomProductId: 0 })}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        title="Xóa sản phẩm TMĐT"
        description={`Bạn có chắc muốn xóa "${deletingProduct?.name}" và toàn bộ biến thể của nó?`}
        onCancel={() => setDeletingProduct(null)}
        onConfirm={() => {
          if (deletingProduct) void remove(deletingProduct.id);
          setDeletingProduct(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingVariant)}
        title="Xóa biến thể"
        description={`Xóa quy cách "${deletingVariant?.packLabel}" (${deletingVariant?.sku})?`}
        onCancel={() => setDeletingVariant(null)}
        onConfirm={() => {
          if (deletingVariant) void removeVariant(deletingVariant.id);
          setDeletingVariant(null);
        }}
      />
    </div>
  );
}
