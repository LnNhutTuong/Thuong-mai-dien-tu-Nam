"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, EcomCategoryOption, EcomProduct, EcomProductInput } from "../types";

const PRESET_CERTS = ["GACP-WHO", "Pasteur", "AI Sạch mốc"] as const;

function toSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface EcomProductFormProps {
  initial?: EcomProduct;
  categories: EcomCategoryOption[];
  onSubmit: (input: EcomProductInput) => Promise<ActionResult>;
  onClose: () => void;
}

export function EcomProductForm({ initial, categories, onSubmit, onClose }: EcomProductFormProps) {
  const [categoryId, setCategoryId] = useState<number>(initial?.categoryId ?? categories[0]?.id ?? 0);
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [shortDesc, setShortDesc] = useState(initial?.shortDesc ?? "");
  const [uses, setUses] = useState(initial?.uses ?? "");
  const [usageGuide, setUsageGuide] = useState(initial?.usageGuide ?? "");
  const [certifications, setCertifications] = useState<string[]>(initial?.certifications ?? ["GACP-WHO"]);
  const [defaultBatchCode, setDefaultBatchCode] = useState(initial?.defaultBatchCode ?? "");
  const [seoTitle, setSeoTitle] = useState(initial?.seoTitle ?? "");
  const [seoDesc, setSeoDesc] = useState(initial?.seoDesc ?? "");
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? 0));
  const [isCombo, setIsCombo] = useState(initial?.isCombo ?? false);
  const [isPublished, setIsPublished] = useState(initial?.isPublished ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleCert(cert: string) {
    setCertifications((prev) => (prev.includes(cert) ? prev.filter((c) => c !== cert) : [...prev, cert]));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await onSubmit({
      categoryId,
      name: name.trim(),
      slug: slug.trim(),
      shortDesc: shortDesc.trim(),
      description: initial?.description ?? "",
      uses: uses.trim(),
      usageGuide: usageGuide.trim(),
      certifications,
      images: initial?.images ?? [],
      isCombo,
      defaultBatchCode: defaultBatchCode.trim(),
      seoTitle: seoTitle.trim(),
      seoDesc: seoDesc.trim(),
      sortOrder: Number(sortOrder) || 0,
      isPublished,
    });
    setSubmitting(false);
    if (res.ok) onClose();
    else setError(res.error);
  }

  return (
    <Modal
      title={initial ? "Sửa sản phẩm TMĐT" : "Thêm sản phẩm TMĐT"}
      description="Chọn danh mục dùng chung và cấu hình thông tin hiển thị bán hàng"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <SelectField
          label="Danh mục"
          value={String(categoryId)}
          onChange={(e) => setCategoryId(Number(e.target.value))}
          options={categories.map((c) => ({ value: String(c.id), label: `${c.name} (${c.code})` }))}
        />
        <TextField
          label="Tên sản phẩm TMĐT"
          required
          value={name}
          onChange={(e) => {
            const val = e.target.value;
            setName(val);
            if (!slugTouched) setSlug(toSlug(val));
          }}
        />
        <TextField
          label="Slug (URL)"
          required
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
        />
        <TextField label="Mô tả ngắn" value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} />
        <TextField label="Công dụng chính (để lọc)" value={uses} onChange={(e) => setUses(e.target.value)} />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-slate-700">Hướng dẫn sử dụng / pha trà</span>
          <textarea
            rows={2}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            value={usageGuide}
            onChange={(e) => setUsageGuide(e.target.value)}
          />
        </label>
        <div className="text-sm">
          <span className="mb-1.5 block font-medium text-slate-700">Chứng nhận</span>
          <div className="flex flex-wrap gap-2">
            {PRESET_CERTS.map((cert) => (
              <label key={cert} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs">
                <input
                  type="checkbox"
                  checked={certifications.includes(cert)}
                  onChange={() => toggleCert(cert)}
                />
                <span>{cert}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextField
            label="Mã lô mặc định"
            placeholder="VCD-2026-012"
            value={defaultBatchCode}
            onChange={(e) => setDefaultBatchCode(e.target.value)}
          />
          <TextField
            label="Thứ tự hiển thị"
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </div>
        <TextField label="SEO Title" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} />
        <TextField label="SEO Description" value={seoDesc} onChange={(e) => setSeoDesc(e.target.value)} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={isCombo} onChange={(e) => setIsCombo(e.target.checked)} />
            <span>Là gói Combo</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
            <span>Đang mở bán</span>
          </label>
        </div>
        {error && <Alert message={error} />}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" disabled={submitting || categoryId === 0}>
            {submitting ? "Đang lưu..." : "Lưu sản phẩm"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
