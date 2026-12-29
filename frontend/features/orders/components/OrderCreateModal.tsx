"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { notify } from "@/shared/toast";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { SelectField } from "@/shared/ui/SelectField";
import { TextField } from "@/shared/ui/TextField";
import { normalizeVnPhone } from "../phone";
import type {
  ActionResult,
  OrderCreateInput,
  OrderProductOption,
  OrderProductPrice,
  OrderType,
} from "../types";

export interface OrderCreateModalProps {
  products: readonly OrderProductOption[];
  priceMap: Readonly<Record<number, OrderProductPrice>>;
  onSubmit: (input: OrderCreateInput) => Promise<ActionResult>;
  onClose: () => void;
}

interface DraftItem {
  productId: string;
  quantity: string;
  unitPrice: string;
  manualPrice: boolean;
}

interface ItemError {
  productId?: string;
  quantity?: string;
  unitPrice?: string;
}

function resolveP1Price(
  priceMap: Readonly<Record<number, OrderProductPrice>>,
  productId: string,
  orderType: OrderType,
  quantityStr: string,
): string {
  const info = priceMap[Number(productId)];
  if (!info) return "0";
  if (orderType === "b2b" && info.b2bTiers.length > 0) {
    const qty = Number(quantityStr);
    let matched: number | null = null;
    for (const t of info.b2bTiers) {
      if (Number.isFinite(qty) && qty >= t.minQty) matched = t.tier1;
    }
    if (matched !== null) return String(matched);
  }
  return String(info.retailPrice);
}

const PHONE_ERROR = "Số điện thoại Việt Nam không hợp lệ";

function overStockMessage(p: OrderProductOption): string {
  return p.availableQuantity > 0 ? `Chỉ còn ${p.availableQuantity.toLocaleString("vi-VN")} ${p.unit}` : "Đã hết hàng";
}

export function OrderCreateModal({ products, priceMap, onSubmit, onClose }: OrderCreateModalProps) {
  const firstInStock = products.find((p) => p.availableQuantity > 0);
  const initialProductId = firstInStock ? String(firstInStock.id) : "";
  const [orderType, setOrderType] = useState<OrderType>("b2c");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<DraftItem[]>([
    {
      productId: initialProductId,
      quantity: "1",
      unitPrice: resolveP1Price(priceMap, initialProductId, "b2c", "1"),
      manualPrice: false,
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [customerError, setCustomerError] = useState<string | undefined>();
  const [itemErrors, setItemErrors] = useState<ItemError[]>([]);
  const [phoneError, setPhoneError] = useState<string | undefined>();

  const totalAmount = useMemo(() => {
    return items.reduce((sum, it) => {
      const q = Number(it.quantity);
      const p = Number(it.unitPrice);
      if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p < 0) return sum;
      return sum + q * p;
    }, 0);
  }, [items]);

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems((curr) =>
      curr.map((it, i) => {
        if (i !== index) return it;
        const next = { ...it, ...patch };
        if (patch.unitPrice !== undefined) {
          next.manualPrice = true;
        } else if (patch.productId !== undefined) {
          next.manualPrice = false;
          next.unitPrice = resolveP1Price(priceMap, next.productId, orderType, next.quantity);
        } else if (patch.quantity !== undefined && !next.manualPrice) {
          next.unitPrice = resolveP1Price(priceMap, next.productId, orderType, next.quantity);
        }
        return next;
      }),
    );
    setItemErrors((curr) =>
      curr.map((err, i) =>
        i === index
          ? {
              productId: patch.productId !== undefined ? undefined : err.productId,
              quantity: patch.quantity !== undefined ? undefined : err.quantity,
              unitPrice: patch.unitPrice !== undefined ? undefined : err.unitPrice,
            }
          : err,
      ),
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    let firstError: string | undefined;
    let nextCustomerErr: string | undefined;
    if (!customerName.trim()) {
      nextCustomerErr = "Vui lòng nhập tên khách hàng";
      firstError = nextCustomerErr;
    }

    const phone = normalizeVnPhone(customerPhone);
    const nextPhoneErr = customerPhone.trim() && !phone ? PHONE_ERROR : undefined;
    firstError = firstError ?? nextPhoneErr;

    const seen = new Set<number>();
    const nextItemErrors: ItemError[] = items.map((it) => {
      const err: ItemError = {};
      const pid = Number(it.productId);
      const qty = Number(it.quantity);
      const price = Number(it.unitPrice === "" ? "0" : it.unitPrice);

      if (!it.productId || pid < 1) {
        err.productId = "Chọn sản phẩm";
        firstError = firstError ?? err.productId;
      } else if (seen.has(pid)) {
        err.productId = "Sản phẩm bị trùng";
        firstError = firstError ?? err.productId;
      } else {
        seen.add(pid);
      }

      if (!it.quantity.trim() || !Number.isFinite(qty) || qty <= 0) {
        err.quantity = "Số lượng > 0";
        firstError = firstError ?? err.quantity;
      }
      const stock = products.find((p) => p.id === pid);
      if (!err.quantity && stock && qty > stock.availableQuantity) {
        err.quantity = overStockMessage(stock);
        firstError = firstError ?? `${stock.sku}: ${err.quantity}`;
      }
      if (!Number.isFinite(price) || price < 0) {
        err.unitPrice = "Đơn giá >= 0";
        firstError = firstError ?? err.unitPrice;
      }
      return err;
    });

    setCustomerError(nextCustomerErr);
    setItemErrors(nextItemErrors);
    setPhoneError(nextPhoneErr);
    if (firstError) {
      notify.error("Thông tin đơn hàng chưa hợp lệ", firstError);
      return;
    }

    setSaving(true);
    const result = await onSubmit({
      orderType,
      customerName: customerName.trim(),
      customerPhone: phone,
      shippingAddress: shippingAddress.trim() || null,
      note: note.trim() || null,
      items: items.map((it) => ({
        productId: Number(it.productId),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice === "" ? "0" : it.unitPrice),
      })),
    });
    setSaving(false);
    if (result.ok) onClose();
  }

  return (
    <Modal title="Tạo đơn hàng mới" onClose={onClose} className="max-w-2xl">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectField
            label="Loại đơn"
            value={orderType}
            options={[
              { value: "b2c", label: "B2C (Khách lẻ)" },
              { value: "b2b", label: "B2B (Khách sỉ)" },
            ]}
            onChange={(e) => {
              const nextType = e.target.value as OrderType;
              setOrderType(nextType);
              setItems((curr) =>
                curr.map((it) =>
                  it.manualPrice
                    ? it
                    : { ...it, unitPrice: resolveP1Price(priceMap, it.productId, nextType, it.quantity) },
                ),
              );
            }}
          />
          <TextField
            label="Tên khách hàng / Đối tác"
            required
            value={customerName}
            error={customerError}
            onChange={(e) => {
              setCustomerName(e.target.value);
              setCustomerError(undefined);
            }}
          />
          <TextField
            label="Số điện thoại"
            type="tel"
            placeholder="VD: 0912 345 678"
            value={customerPhone}
            error={phoneError}
            onChange={(e) => {
              setCustomerPhone(e.target.value);
              setPhoneError(undefined);
            }}
            onBlur={() =>
              setPhoneError(customerPhone.trim() && !normalizeVnPhone(customerPhone) ? PHONE_ERROR : undefined)
            }
          />
        </div>

        <TextField
          label="Địa chỉ giao hàng"
          value={shippingAddress}
          onChange={(e) => setShippingAddress(e.target.value)}
        />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700">Sản phẩm thành phẩm</span>
            <Button
              type="button"
              size="sm"
              variant="tonal"
              onClick={() =>
                setItems((curr) => [
                  ...curr,
                  { productId: "", quantity: "1", unitPrice: "0", manualPrice: false },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm dòng
            </Button>
          </div>

          {products.length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Chưa có SKU thành phẩm (finished_good) đang sử dụng.
            </p>
          ) : (
            items.map((item, idx) => {
              const selectedIds = new Set(items.filter((_, i) => i !== idx).map((r) => r.productId));
              const prod = products.find((p) => String(p.id) === item.productId);
              const err = itemErrors[idx];
              const quantityError =
                err?.quantity ??
                (prod && Number(item.quantity) > prod.availableQuantity ? overStockMessage(prod) : undefined);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_6.5rem_8rem_2rem]"
                >
                  <label className="col-span-full block text-xs font-medium text-slate-600 sm:col-span-1">
                    Thành phẩm
                    <select
                      value={item.productId}
                      onChange={(e) => updateItem(idx, { productId: e.target.value })}
                      className={`mt-1 h-9 w-full rounded-lg border bg-white px-2 text-sm text-slate-900 focus:outline-none ${
                        err?.productId ? "border-red-500" : "border-slate-200 focus:border-brand"
                      }`}
                    >
                      <option value="">Chọn thành phẩm</option>
                      {products.map((p) => (
                        <option
                          key={p.id}
                          value={p.id}
                          disabled={selectedIds.has(String(p.id)) || p.availableQuantity <= 0}
                        >
                          {p.sku} · {p.name}{" "}
                          {p.availableQuantity > 0
                            ? `(tồn ${p.availableQuantity.toLocaleString("vi-VN")} ${p.unit})`
                            : "(hết hàng)"}
                        </option>
                      ))}
                    </select>
                    {err?.productId && (
                      <span className="mt-1 block text-xs font-normal text-red-600">{err.productId}</span>
                    )}
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    SL ({prod?.unit ?? "đv"})
                    <input
                      type="number"
                      min="0.000001"
                      step="any"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                      className={`mt-1 h-9 w-full rounded-lg border px-2 text-sm focus:outline-none ${
                        quantityError ? "border-red-500" : "border-slate-200 focus:border-brand"
                      }`}
                    />
                    {quantityError && (
                      <span className="mt-1 block text-xs font-normal text-red-600">{quantityError}</span>
                    )}
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    Đơn giá (đ)
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(idx, { unitPrice: e.target.value })}
                      className={`mt-1 h-9 w-full rounded-lg border px-2 text-sm focus:outline-none ${
                        err?.unitPrice ? "border-red-500" : "border-slate-200 focus:border-brand"
                      }`}
                    />
                    {err?.unitPrice && (
                      <span className="mt-1 block text-xs font-normal text-red-600">{err.unitPrice}</span>
                    )}
                  </label>
                  <Button
                    type="button"
                    variant="dangerSoft"
                    size="icon"
                    aria-label="Xóa dòng"
                    className="mt-5"
                    disabled={items.length <= 1}
                    onClick={() => setItems((curr) => curr.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
          <span className="text-slate-600">Tổng tiền dự kiến</span>
          <strong className="text-base tabular-nums text-slate-900">
            {totalAmount.toLocaleString("vi-VN")} đ
          </strong>
        </div>

        <TextField
          label="Ghi chú"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="neutral" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving || products.length === 0}>
            {saving ? "Đang tạo..." : "Tạo đơn hàng"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
