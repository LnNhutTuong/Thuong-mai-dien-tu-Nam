"use client";

import { CheckCircle2, FolderTree, Layers, Package, Plus, Tag } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { Skeleton } from "@/shared/ui/Skeleton";
import { useCategories } from "../hooks/useCategories";
import { usePackagingBoms } from "../hooks/usePackagingBoms";
import { useProducts } from "../hooks/useProducts";
import { CategoriesPanel } from "./CategoriesPanel";
import { PackagingBomPanel } from "./PackagingBomPanel";
import { ProductsPanel } from "./ProductsPanel";

type Tab = "products" | "categories" | "packaging";

export interface ProductsViewProps {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export function ProductsView({ canCreate, canUpdate, canDelete }: ProductsViewProps) {
  const [tab, setTab] = useState<Tab>("products");
  const {
    categories,
    loading: categoriesLoading,
    error: categoriesError,
    reload: reloadCategories,
    create: createCategory,
    update: updateCategory,
    remove: removeCategory,
  } = useCategories();

  const handleProductsChanged = useCallback(() => void reloadCategories(), [reloadCategories]);
  const {
    products,
    loading: productsLoading,
    error: productsError,
    create: createProduct,
    update: updateProduct,
    remove: removeProduct,
  } = useProducts({ categoryId: null, search: "" }, handleProductsChanged);

  const [openCreateProductSignal, setOpenCreateProductSignal] = useState(0);
  const [openCreateCategorySignal, setOpenCreateCategorySignal] = useState(0);
  const [openCreateBomSignal, setOpenCreateBomSignal] = useState(0);
  const packagingBoms = usePackagingBoms();

  const stats = useMemo(() => {
    const activeProducts = products.filter((p) => p.isActive).length;
    const activeCategories = categories.filter((c) => c.isActive).length;
    return {
      totalProducts: products.length,
      activeProducts,
      totalCategories: categories.length,
      activeCategories,
    };
  }, [products, categories]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Hàng hóa & danh mục</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý mã SKU, quy cách đóng gói và phân nhóm danh mục vật tư
          </p>
        </div>
        {canCreate && (
          <Button
            onClick={() => {
              if (tab === "products") {
                setOpenCreateProductSignal((n) => n + 1);
              } else if (tab === "packaging") {
                setOpenCreateBomSignal((n) => n + 1);
              } else {
                setOpenCreateCategorySignal((n) => n + 1);
              }
            }}
          >
            <Plus className="h-4 w-4" />
            {tab === "products" ? "Thêm hàng hóa" : tab === "packaging" ? "Thêm BOM đóng gói" : "Thêm danh mục"}
          </Button>
        )}
      </div>

      {/* 4 KPI Cards */}
      <div className="admin-metrics grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Tổng số hàng hóa</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          {productsLoading && products.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-36" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.totalProducts}</span>
                <span className="text-xs text-slate-500">SKU</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Mã định danh trên hệ thống</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Hàng hóa đang hoạt động</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          {productsLoading && products.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.activeProducts}</span>
                <span className="text-xs text-slate-500">SKU</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Sẵn sàng nhập / xuất kho</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Tổng số danh mục</span>
            <FolderTree className="h-4 w-4 text-slate-400" />
          </div>
          {categoriesLoading && categories.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.totalCategories}</span>
                <span className="text-xs text-slate-500">danh mục</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Nhóm phân loại vật tư</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Danh mục đang hoạt động</span>
            <Layers className="h-4 w-4 text-emerald-500" />
          </div>
          {categoriesLoading && categories.length === 0 ? (
            <div className="mt-2 space-y-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900">{stats.activeCategories}</span>
                <span className="text-xs text-slate-500">danh mục</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Đang được áp dụng</p>
            </>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="admin-tabs grid w-full grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto">
        <button
          type="button"
          onClick={() => setTab("products")}
          className={`inline-flex min-w-0 flex-col items-center gap-2 rounded-lg sm:flex-row px-3 py-1.5 text-sm font-medium transition-colors ${
            tab === "products"
              ? "bg-white text-brand shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Package className="h-4 w-4" />
          <span>Hàng hóa</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs ${
              tab === "products" ? "bg-emerald-50 text-brand" : "bg-slate-200/70 text-slate-600"
            }`}
          >
            {stats.totalProducts}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`inline-flex min-w-0 flex-col items-center gap-2 rounded-lg sm:flex-row px-3 py-1.5 text-sm font-medium transition-colors ${
            tab === "categories"
              ? "bg-white text-brand shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Tag className="h-4 w-4" />
          <span>Danh mục</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs ${
              tab === "categories" ? "bg-emerald-50 text-brand" : "bg-slate-200/70 text-slate-600"
            }`}
          >
            {stats.totalCategories}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("packaging")}
          className={`inline-flex min-w-0 flex-col items-center gap-2 rounded-lg sm:flex-row px-3 py-1.5 text-sm font-medium transition-colors ${
            tab === "packaging" ? "bg-white text-brand shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>BOM đóng gói</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs ${
              tab === "packaging" ? "bg-emerald-50 text-brand" : "bg-slate-200/70 text-slate-600"
            }`}
          >
            {packagingBoms.boms.length}
          </span>
        </button>
      </div>

      {tab === "products" ? (
        <ProductsPanel
          products={products}
          loading={productsLoading}
          error={productsError}
          categories={categories}
          canUpdate={canUpdate}
          canDelete={canDelete}
          openCreateSignal={openCreateProductSignal}
          onCreateHandled={() => setOpenCreateProductSignal(0)}
          onCreate={createProduct}
          onUpdate={updateProduct}
          onRemove={removeProduct}
        />
      ) : tab === "packaging" ? (
        <PackagingBomPanel
          state={packagingBoms}
          products={products}
          canUpdate={canUpdate}
          canDelete={canDelete}
          openCreateSignal={openCreateBomSignal}
          onCreateHandled={() => setOpenCreateBomSignal(0)}
        />
      ) : (
        <CategoriesPanel
          categories={categories}
          loading={categoriesLoading}
          error={categoriesError}
          canUpdate={canUpdate}
          canDelete={canDelete}
          openCreateSignal={openCreateCategorySignal}
          onCreateHandled={() => setOpenCreateCategorySignal(0)}
          onCreate={createCategory}
          onUpdate={updateCategory}
          onRemove={removeCategory}
        />
      )}
    </div>
  );
}
