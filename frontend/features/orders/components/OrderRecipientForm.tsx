"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/Button";
import { TextField } from "@/shared/ui/TextField";
import { normalizeVnPhone } from "../phone";
import type { ActionResult, Order, OrderRecipientInput } from "../types";

export interface OrderRecipientFormProps {
  order: Order;
  onSubmit: (input: OrderRecipientInput) => Promise<ActionResult>;
  onCancel: () => void;
}

export function OrderRecipientForm({ order, onSubmit, onCancel }: OrderRecipientFormProps) {
  const [phone, setPhone] = useState(order.customerPhone ?? "");
  const [address, setAddress] = useState(order.shippingAddress ?? "");
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [addressError, setAddressError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // Số cũ không đổi thì không kiểm tra lại, để vẫn sửa được địa chỉ
    const phoneChanged = phone.trim() !== (order.customerPhone ?? "");
    const normalized = phoneChanged && phone.trim() ? normalizeVnPhone(phone) : "";
    const nextPhoneError = normalized === null ? "Số điện thoại Việt Nam không hợp lệ" : undefined;
    const nextAddressError =
      address.trim() && address.trim().length < 5 ? "Địa chỉ giao hàng quá ngắn" : undefined;
    setPhoneError(nextPhoneError);
    setAddressError(nextAddressError);
    if (nextPhoneError || nextAddressError) return;

    setBusy(true);
    const result = await onSubmit({
      customerPhone: normalized ?? "",
      shippingAddress: address.trim(),
    });
    setBusy(false);
    if (result.ok) onCancel();
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="Số điện thoại"
          type="tel"
          placeholder="VD: 0912 345 678"
          value={phone}
          error={phoneError}
          onChange={(e) => {
            setPhone(e.target.value);
            setPhoneError(undefined);
          }}
        />
        <div className="sm:col-span-2">
          <TextField
            label="Địa chỉ giao hàng"
            placeholder="Số nhà, đường, phường/xã, tỉnh"
            maxLength={500}
            value={address}
            error={addressError}
            onChange={(e) => {
              setAddress(e.target.value);
              setAddressError(undefined);
            }}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || (!phone.trim() && !address.trim())}>
          {busy ? "Đang lưu..." : "Lưu"}
        </Button>
        <Button size="sm" variant="neutral" disabled={busy} onClick={onCancel}>
          Thôi
        </Button>
      </div>
    </form>
  );
}
