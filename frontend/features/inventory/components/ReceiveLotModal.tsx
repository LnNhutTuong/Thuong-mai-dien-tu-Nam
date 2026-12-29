"use client";

import { useMemo, useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField, type SelectOption } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import type { ActionResult, InventoryFormOptions, ReceiveLotInput } from "../types";

export interface ReceiveLotModalProps {
  options: InventoryFormOptions;
  onSubmit: (input: ReceiveLotInput) => Promise<ActionResult>;
  onClose: () => void;
}

type FieldErrors = Partial<
  Record<
    | "productId"
    | "warehouseId"
    | "productionBatchId"
    | "quantity"
    | "receivedDate"
    | "mfgDate"
    | "expiryDate"
    | "unitCost",
    string
  >
>;

const EXPIRY_REQUIRED_TYPES = new Set(["substrate_material", "finished_good"]);

const PREFERRED_KIND_BY_TYPE: Record<string, string> = {
  substrate_material: "raw_material",
  spawn_supply: "packaging",
  finished_packaging: "packaging",
  finished_good: "finished_goods_cold",
};

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ReceiveLotModal({ options, onSubmit, onClose }: ReceiveLotModalProps) {
  const [sourceType, setSourceType] = useState<"purchase" | "batch">("purchase");
  const [productId, setProductId] = useState(options.products[0] ? String(options.products[0].id) : "");
  const [warehouseId, setWarehouseId] = useState(options.warehouses[0] ? String(options.warehouses[0].id) : "");
  const [binId, setBinId] = useState("");
  const [productionBatchId, setProductionBatchId] = useState(
    options.batches[0] ? String(options.batches[0].id) : "",
  );
  const [lotCode, setLotCode] = useState("");
  const [quantity, setQuantity] = useState("");
  const [receivedDate, setReceivedDate] = useState(todayIso);
  const [mfgDate, setMfgDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [note, setNote] = useState("");
  const [documentNo, setDocumentNo] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const selectedProduct = useMemo(
    () => options.products.find((p) => String(p.id) === productId) ?? null,
    [options.products, productId],
  );
  const expiryRequired = selectedProduct ? EXPIRY_REQUIRED_TYPES.has(selectedProduct.productType) : false;

  const sortedWarehouses = useMemo(() => {
    const preferredKind = selectedProduct ? PREFERRED_KIND_BY_TYPE[selectedProduct.productType] : undefined;
    if (!preferredKind) return options.warehouses;
    return [...options.warehouses].sort((a, b) => {
      if (a.kind === preferredKind && b.kind !== preferredKind) return -1;
      if (a.kind !== preferredKind && b.kind === preferredKind) return 1;
      return a.code.localeCompare(b.code);
    });
  }, [options.warehouses, selectedProduct]);

  const productOptions: SelectOption[] = options.products.map((p) => ({
    value: String(p.id),
    label: `${p.sku} · ${p.name} (${p.unit})`,
  }));

  const warehouseOptions: SelectOption[] = sortedWarehouses.map((w) => ({
    value: String(w.id),
    label: `${w.code} · ${w.name}`,
  }));

  const binOptions: SelectOption[] = [
    { value: "", label: "-- Chưa gán kệ --" },
    ...options.bins
      .filter((b) => warehouseId && String(b.warehouseId) === warehouseId)
      .map((b) => ({ value: String(b.id), label: b.code })),
  ];

  const batchOptions: SelectOption[] =
    options.batches.length > 0
      ? options.batches.map((b) => ({
          value: String(b.id),
          label: `${b.batchCode} · ${b.formulaName}`,
        }))
      : [{ value: "", label: "-- Chưa có lô hoàn thành chặng 6 --" }];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!productId) nextErrors.productId = "Vui lòng chọn hàng hóa";
    if (!warehouseId) nextErrors.warehouseId = "Vui lòng chọn kho nhập";
    if (sourceType === "batch" && !productionBatchId) {
      nextErrors.productionBatchId = "Chưa có lô sản xuất hoàn thành chặng 6";
    }
    const qty = Number(quantity);
    if (!quantity.trim() || !Number.isFinite(qty) || qty <= 0) {
      nextErrors.quantity = "Số lượng nhập phải lớn hơn 0";
    }
    const today = todayIso();
    if (!receivedDate) {
      nextErrors.receivedDate = "Vui lòng chọn ngày nhập kho";
    } else if (receivedDate > today) {
      nextErrors.receivedDate = "Ngày nhập kho không được lớn hơn ngày hôm nay";
    }
    if (mfgDate) {
      if (mfgDate > today) {
        nextErrors.mfgDate = "Ngày sản xuất không được lớn hơn ngày hôm nay";
      } else if (receivedDate && mfgDate > receivedDate) {
        nextErrors.mfgDate = "Ngày sản xuất không được lớn hơn ngày nhập kho";
      }
    }
    if (expiryRequired && !expiryDate) {
      nextErrors.expiryDate = "Nguyên liệu và thành phẩm bắt buộc phải nhập HSD";
    } else if (expiryDate) {
      if (mfgDate && expiryDate <= mfgDate) {
        nextErrors.expiryDate = "Hạn sử dụng phải sau ngày sản xuất";
      } else if (expiryDate <= today) {
        nextErrors.expiryDate = "Không thể nhập hàng đã hết hạn hoặc hết hạn trong hôm nay";
      } else if (receivedDate && expiryDate <= receivedDate) {
        nextErrors.expiryDate = "Hạn sử dụng phải sau ngày nhập kho";
      }
    }

    if (sourceType === "purchase" && unitCost.trim() && !(Number(unitCost) > 0)) {
      nextErrors.unitCost = "Đơn giá nhập phải lớn hơn 0";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      notify.error("Thông tin phiếu nhập chưa hợp lệ", Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    const result = await onSubmit({
      productId: Number(productId),
      warehouseId: Number(warehouseId),
      binId: binId ? Number(binId) : null,
      productionBatchId: sourceType === "batch" && productionBatchId ? Number(productionBatchId) : null,
      lotCode: lotCode.trim() || null,
      quantity: qty,
      receivedDate,
      mfgDate: mfgDate || null,
      expiryDate: expiryDate || null,
      supplierName: sourceType === "purchase" && supplierName.trim() ? supplierName.trim() : null,
      note: note.trim() || null,
      documentNo: sourceType === "purchase" ? documentNo.trim() || null : null,
      unitCost: sourceType === "purchase" && unitCost.trim() ? Number(unitCost) : null,
    });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal title="Nhập kho theo lô" onClose={onClose} className="max-w-2xl">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="admin-tabs grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setSourceType("purchase");
              setFieldErrors((prev) => ({ ...prev, productionBatchId: undefined }));
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              sourceType === "purchase"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Nhập nguyên liệu / vật tư (NCC)
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceType("batch");
              const firstFg = options.products.find((p) => p.productType === "finished_good");
              if (firstFg) setProductId(String(firstFg.id));
              const coldWh = options.warehouses.find((w) => w.kind === "finished_goods_cold");
              if (coldWh) {
                setWarehouseId(String(coldWh.id));
                setBinId("");
              }
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              sourceType === "batch"
                ? "bg-brand text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Nhập thành phẩm từ Lô sản xuất
          </button>
        </div>

        {sourceType === "batch" && (
          <SelectField
            label="Lô sản xuất (đã xong Sấy lạnh & Đóng gói)"
            required
            options={batchOptions}
            value={productionBatchId}
            error={fieldErrors.productionBatchId}
            onChange={(e) => {
              setProductionBatchId(e.target.value);
              setFieldErrors((prev) => ({ ...prev, productionBatchId: undefined }));
            }}
          />
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Hàng hóa"
            required
            options={productOptions}
            value={productId}
            error={fieldErrors.productId}
            onChange={(e) => {
              const nextPid = e.target.value;
              setProductId(nextPid);
              setFieldErrors((prev) => ({ ...prev, productId: undefined, expiryDate: undefined }));
              const prod = options.products.find((p) => String(p.id) === nextPid);
              const preferredKind = prod ? PREFERRED_KIND_BY_TYPE[prod.productType] : undefined;
              const matchedWh = preferredKind
                ? options.warehouses.find((w) => w.kind === preferredKind)
                : undefined;
              if (matchedWh) {
                setWarehouseId(String(matchedWh.id));
                setBinId("");
              }
            }}
          />
          <TextField
            label={`Số lượng nhập (${selectedProduct?.unit ?? "đv"})`}
            type="number"
            min="0.000001"
            step="any"
            required
            value={quantity}
            error={fieldErrors.quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Kho nhập"
            required
            options={warehouseOptions}
            value={warehouseId}
            error={fieldErrors.warehouseId}
            onChange={(e) => {
              setWarehouseId(e.target.value);
              setBinId("");
              setFieldErrors((prev) => ({ ...prev, warehouseId: undefined }));
            }}
          />
          <SelectField
            label="Vị trí kệ"
            options={binOptions}
            value={binId}
            disabled={!warehouseId}
            onChange={(e) => setBinId(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextField
            label="Ngày nhập kho"
            type="date"
            max={todayIso()}
            required
            value={receivedDate}
            error={fieldErrors.receivedDate}
            onChange={(e) => {
              setReceivedDate(e.target.value);
              setFieldErrors((prev) => ({
                ...prev,
                receivedDate: undefined,
                mfgDate: undefined,
                expiryDate: undefined,
              }));
            }}
          />
          <TextField
            label="Ngày sản xuất"
            type="date"
            max={todayIso()}
            value={mfgDate}
            error={fieldErrors.mfgDate}
            onChange={(e) => {
              setMfgDate(e.target.value);
              setFieldErrors((prev) => ({ ...prev, mfgDate: undefined, expiryDate: undefined }));
            }}
          />
          <TextField
            label="Hạn sử dụng (HSD)"
            type="date"
            required={expiryRequired}
            value={expiryDate}
            error={fieldErrors.expiryDate}
            hint={expiryRequired ? "Bắt buộc cho nguyên liệu & thành phẩm" : "Tùy chọn cho vật tư/bao bì"}
            onChange={(e) => {
              setExpiryDate(e.target.value);
              setFieldErrors((prev) => ({ ...prev, expiryDate: undefined }));
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label="Mã lô kho (tùy chọn)"
            placeholder={
              sourceType === "batch"
                ? "Bỏ trống sẽ tự gắn theo mã VCD-YYYY-NNN"
                : "Bỏ trống sẽ tự sinh LOT-YYYYMMDD-NNN"
            }
            value={lotCode}
            onChange={(e) => setLotCode(e.target.value)}
          />
          {sourceType === "purchase" && (
            <TextField
              label="Nhà cung cấp"
              placeholder="Tên NCC / nguồn nhập..."
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
            />
          )}
        </div>

        {sourceType === "purchase" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label="Số chứng từ"
              placeholder="Số hóa đơn / phiếu giao hàng"
              maxLength={100}
              value={documentNo}
              onChange={(e) => setDocumentNo(e.target.value)}
            />
            <TextField
              label={`Đơn giá nhập (đ / ${selectedProduct?.unit ?? "đv"})`}
              type="number"
              min="0"
              step="0.01"
              value={unitCost}
              error={fieldErrors.unitCost}
              hint="Dùng để tính giá vốn bình quân"
              onChange={(e) => {
                setUnitCost(e.target.value);
                setFieldErrors((prev) => ({ ...prev, unitCost: undefined }));
              }}
            />
          </div>
        )}

        <TextField
          label="Ghi chú"
          placeholder="Tình trạng ngoại quan..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Đang nhập kho..." : "Xác nhận nhập kho"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
