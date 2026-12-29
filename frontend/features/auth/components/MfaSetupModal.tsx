"use client";

import { Check, Copy, ShieldCheck, ShieldOff } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { TextField } from "@/shared/ui/TextField";
import { disableMfa, enableMfa, setupMfa } from "../service";
import type { MfaSetupInfo } from "../types";

export interface MfaSetupModalProps {
  mfaEnabled: boolean;
  onUpdated: () => Promise<void>;
  onClose: () => void;
  /** Bắt buộc bật 2FA: hiện nguyên trang, không đóng được, chỉ có thể đăng xuất (onClose). */
  required?: boolean;
}

export function MfaSetupModal({ mfaEnabled, onUpdated, onClose, required = false }: MfaSetupModalProps) {
  const [setupInfo, setSetupInfo] = useState<MfaSetupInfo | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loadingSetup, setLoadingSetup] = useState(false);
  const [copied, setCopied] = useState(false);

  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codeError, setCodeError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mfaEnabled) return;
    let cancelled = false;
    setLoadingSetup(true);
    setupMfa()
      .then(async (info) => {
        if (cancelled) return;
        setSetupInfo(info);
        const url = await QRCode.toDataURL(info.otpauthUri, { width: 200, margin: 1 });
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((e) => {
        if (!cancelled) notify.error("Không khởi tạo được mã 2FA", errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoadingSetup(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mfaEnabled]);

  async function handleCopy() {
    if (!setupInfo) return;
    await navigator.clipboard.writeText(setupInfo.secret);
    setCopied(true);
    notify.success("Đã sao chép Secret Key");
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function handleEnable(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = code.trim().replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      const msg = "Vui lòng nhập đủ 6 chữ số OTP";
      setCodeError(msg);
      notify.error("Mã OTP chưa hợp lệ", msg);
      return;
    }
    setCodeError(undefined);
    setSaving(true);
    try {
      await enableMfa(cleaned);
      await onUpdated();
      notify.success("Đã bật bảo mật 2FA TOTP");
      if (!required) onClose();
    } catch (err) {
      const msg = errorMessage(err);
      setCodeError(msg);
      notify.error("Bật 2FA thất bại", msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleDisable(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = code.trim().replace(/\s+/g, "");
    let hasErr = false;
    if (!password) {
      setPasswordError("Vui lòng nhập mật khẩu hiện tại");
      hasErr = true;
    }
    if (!/^\d{6}$/.test(cleaned)) {
      setCodeError("Vui lòng nhập đủ 6 chữ số OTP");
      hasErr = true;
    }
    if (hasErr) {
      notify.error("Thông tin chưa hợp lệ");
      return;
    }

    setPasswordError(undefined);
    setCodeError(undefined);
    setSaving(true);
    try {
      await disableMfa(password, cleaned);
      await onUpdated();
      notify.success("Đã tắt bảo mật 2FA");
      onClose();
    } catch (err) {
      const msg = errorMessage(err);
      setCodeError(msg);
      notify.error("Tắt 2FA thất bại", msg);
    } finally {
      setSaving(false);
    }
  }

  const content = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
          <span className="font-medium text-slate-700">Trạng thái hiện tại</span>
          {mfaEnabled ? (
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" /> Đã bật 2FA
            </Badge>
          ) : (
            <Badge variant="muted">Chưa bật</Badge>
          )}
        </div>

        {mfaEnabled ? (
          <form noValidate onSubmit={handleDisable} className="space-y-3">
            <p className="text-xs text-slate-600">
              Để tắt 2FA, vui lòng xác nhận mật khẩu hiện tại và mã OTP 6 số đang hiển thị trên ứng dụng Authenticator.
            </p>
            <TextField
              label="Mật khẩu hiện tại"
              type="password"
              required
              value={password}
              error={passwordError}
              onChange={(e) => {
                setPassword(e.target.value);
                setPasswordError(undefined);
              }}
            />
            <TextField
              label="Mã OTP 6 số"
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
              required
              value={code}
              error={codeError}
              onChange={(e) => {
                setCode(e.target.value);
                setCodeError(undefined);
              }}
            />
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button type="button" variant="neutral" onClick={onClose}>
                Đóng
              </Button>
              <Button type="submit" variant="danger" disabled={saving}>
                <ShieldOff className="h-4 w-4" />
                {saving ? "Đang tắt..." : "Tắt 2FA"}
              </Button>
            </div>
          </form>
        ) : (
          <form noValidate onSubmit={handleEnable} className="space-y-4">
            <p className="text-xs text-slate-600">
              Quét mã QR dưới đây bằng <strong>Google Authenticator</strong> hoặc <strong>Authy</strong>, sau đó nhập mã 6 số để kích hoạt.
            </p>

            {loadingSetup ? (
              <div className="py-8 text-center text-xs text-slate-500">Đang tạo mã QR...</div>
            ) : (
              setupInfo && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="Mã QR 2FA"
                      className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-2"
                    />
                  )}
                  <div className="w-full">
                    <div className="mb-1 text-[11px] font-medium text-slate-500">
                      Hoặc nhập Secret Key thủ công:
                    </div>
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                      <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-800">
                        {setupInfo.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        aria-label="Sao chép"
                      >
                        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}

            <TextField
              label="Mã OTP xác nhận (6 số)"
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
              required
              value={code}
              error={codeError}
              onChange={(e) => {
                setCode(e.target.value);
                setCodeError(undefined);
              }}
            />

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button type="button" variant="neutral" onClick={onClose}>
                {required ? "Đăng xuất" : "Hủy"}
              </Button>
              <Button type="submit" disabled={saving || loadingSetup || !setupInfo}>
                <ShieldCheck className="h-4 w-4" />
                {saving ? "Đang kích hoạt..." : "Kích hoạt 2FA"}
              </Button>
            </div>
          </form>
        )}
      </div>
  );

  if (required) {
    return (
      <div className="admin-surface flex min-h-dvh items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h1 className="text-base font-semibold text-slate-900">Bắt buộc bật bảo mật 2 lớp</h1>
          <p className="mb-4 mt-1 text-xs text-slate-500">
            Tài khoản Super Admin và Kế toán phải bật 2FA trước khi sử dụng hệ thống.
          </p>
          {content}
        </div>
      </div>
    );
  }

  return (
    <Modal title="Bảo mật 2 lớp (2FA TOTP)" onClose={onClose} className="max-w-md">
      {content}
    </Modal>
  );
}
