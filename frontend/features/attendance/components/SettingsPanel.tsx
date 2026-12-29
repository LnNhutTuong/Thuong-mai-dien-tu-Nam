"use client";

import { LocateFixed, Printer, RefreshCw } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { PrintModal } from "@/shared/ui/PrintModal";
import { TextField } from "@/shared/ui/TextField";
import { useCheckInSettings } from "../hooks/useCheckInSettings";
import { SHIFT_CODES, SHIFT_LABELS, type CheckInSettings, type SettingsInput } from "../types";

export function SettingsPanel() {
  const { settings, loading, error, locate, save, rotate } = useCheckInSettings();
  if (loading) return <p className="text-sm text-slate-500">Đang tải...</p>;
  if (!settings) return <Alert message={error ?? "Không tải được cấu hình"} />;
  return <SettingsForm settings={settings} locate={locate} onSave={save} onRotate={rotate} />;
}

function toInput(s: CheckInSettings): SettingsInput {
  return {
    publicUrl: s.publicUrl ?? "",
    latitude: s.latitude?.toString() ?? "",
    longitude: s.longitude?.toString() ?? "",
    radiusM: String(s.radiusM),
    wifiNetworks: s.wifiNetworks,
    shiftTimes: s.shiftTimes,
  };
}

type SettingsActions = ReturnType<typeof useCheckInSettings>;

interface SettingsFormProps {
  settings: CheckInSettings;
  locate: SettingsActions["locate"];
  onSave: SettingsActions["save"];
  onRotate: SettingsActions["rotate"];
}

function SettingsForm({ settings, locate, onSave, onRotate }: SettingsFormProps) {
  const [form, setForm] = useState<SettingsInput>(() => toInput(settings));
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<{ url: string; image: string } | null>(null);

  useEffect(() => {
    let active = true;
    const url = `${settings.publicUrl ?? window.location.origin}/check-in?t=${settings.qrToken}`;
    QRCode.toDataURL(url, { width: 600, margin: 2 }).then((image) => active && setQr({ url, image }));
    return () => {
      active = false;
    };
  }, [settings.publicUrl, settings.qrToken]);

  const localOnly = qr ? /\/\/(localhost|127\.0\.0\.1)[:/]/.test(qr.url) : false;
  const hasPlace = (settings.latitude !== null && settings.longitude !== null) || Boolean(settings.wifiNetworks);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await onSave(form);
    if (result.ok) setForm(toInput(result.settings));
    else setError(result.error);
    setSaving(false);
  }

  async function fillPosition() {
    setLocating(true);
    setError(null);
    const position = await locate();
    setLocating(false);
    if (!position) {
      setError("Không lấy được vị trí. Trình duyệt chỉ cho lấy vị trí trên https hoặc localhost, và bạn phải cho phép.");
      return;
    }
    setForm((f) => ({ ...f, latitude: position.latitude.toFixed(6), longitude: position.longitude.toFixed(6) }));
    if (position.accuracy > 100) {
      setError(`Vị trí lấy được sai số khoảng ${Math.round(position.accuracy)} m. Nên lấy bằng điện thoại đứng tại cửa.`);
    }
  }

  async function rotate() {
    if (!confirmRotate) {
      setConfirmRotate(true);
      return;
    }
    setConfirmRotate(false);
    await onRotate();
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Mã QR dán ở cửa phòng sơ chế</h2>
        {!hasPlace && <Alert message="Chưa khai vị trí hoặc Wi-Fi của trại nên chưa ai chấm công được." />}
        {qr && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.image} alt="Mã QR chấm công" className="mx-auto w-56" />
            <p className="break-all text-center text-xs text-slate-500">{qr.url}</p>
          </>
        )}
        {localOnly && (
          <Alert message="Địa chỉ đang là localhost nên điện thoại không mở được. Điền địa chỉ máy chủ ở ô bên cạnh rồi lưu." />
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button disabled={!qr} onClick={() => setPrinting(true)}>
            <Printer className="h-4 w-4" />
            In mã QR
          </Button>
          <Button variant={confirmRotate ? "danger" : "neutral"} onClick={() => void rotate()} onBlur={() => setConfirmRotate(false)}>
            <RefreshCw className="h-4 w-4" />
            {confirmRotate ? "Bấm lần nữa để đổi" : "Đổi mã QR"}
          </Button>
        </div>
        <p className="text-xs text-slate-500">Đổi mã khi nghi có người chụp lại mã. Tem cũ sẽ hết dùng được.</p>
      </div>

      <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {error && <Alert message={error} />}
        <TextField
          label="Địa chỉ trang web mở trên điện thoại"
          placeholder="https://erp.tenmien.vn"
          hint="In vào mã QR. Để trống thì dùng địa chỉ bạn đang mở."
          value={form.publicUrl}
          onChange={(e) => setForm({ ...form, publicUrl: e.target.value })}
        />

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-slate-900">Xác thực nơi chấm công (đạt một trong hai)</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField label="Vĩ độ" inputMode="decimal" placeholder="10.380000" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
            <TextField label="Kinh độ" inputMode="decimal" placeholder="105.440000" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            <TextField label="Bán kính (m)" type="number" min={20} max={1000} required value={form.radiusM} onChange={(e) => setForm({ ...form, radiusM: e.target.value })} />
          </div>
          <Button type="button" variant="tonal" size="sm" disabled={locating} onClick={() => void fillPosition()}>
            <LocateFixed className="h-4 w-4" />
            {locating ? "Đang lấy vị trí..." : "Lấy vị trí tôi đang đứng"}
          </Button>
          <TextField
            label="IP của Wi-Fi trại"
            placeholder="113.161.1.2 hoặc 192.168.1.0/24"
            hint={`Máy chủ đang thấy bạn ở IP ${settings.yourIp ?? "không rõ"}. Nhiều địa chỉ cách nhau bằng dấu phẩy.`}
            value={form.wifiNetworks}
            onChange={(e) => setForm({ ...form, wifiNetworks: e.target.value })}
          />
          <Alert
            kind="info"
            message="Trước khi dùng IP, thử bằng điện thoại đang xài 4G: IP hiện ra phải khác. Nếu giống nhau (máy chủ đứng sau proxy/tunnel) thì đừng khai IP đó."
          />
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-slate-900">Giờ ca</legend>
          {SHIFT_CODES.map((code) => (
            <div key={code} className="grid grid-cols-1 items-end gap-2 min-[400px]:grid-cols-2 sm:grid-cols-[6rem_1fr_1fr] sm:gap-3">
              <span className="col-span-full text-sm text-slate-700 sm:col-span-1 sm:pb-2">{SHIFT_LABELS[code]}</span>
              {(["start", "end"] as const).map((key) => (
                <TextField
                  key={key}
                  label={key === "start" ? "Bắt đầu" : "Kết thúc"}
                  aria-label={`${SHIFT_LABELS[code]} ${key === "start" ? "bắt đầu" : "kết thúc"}`}
                  type="time"
                  required
                  value={form.shiftTimes[code][key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      shiftTimes: { ...form.shiftTimes, [code]: { ...form.shiftTimes[code], [key]: e.target.value } },
                    })
                  }
                />
              ))}
            </div>
          ))}
          <p className="text-xs text-slate-500">Đổi giờ chỉ áp dụng cho ca xếp sau này.</p>
        </fieldset>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu cấu hình"}
          </Button>
        </div>
      </form>

      {printing && qr && (
        <PrintModal title="Mã QR chấm công" ready onClose={() => setPrinting(false)}>
          <div style={{ textAlign: "center" }}>
            <h2 style={{ fontSize: "24px", fontWeight: 700 }}>CHẤM CÔNG VÀO / RA CA</h2>
            <p>Quét bằng camera điện thoại, đăng nhập rồi bấm chấm công</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.image} alt="Mã QR chấm công" style={{ width: "110mm", margin: "0 auto" }} />
          </div>
        </PrintModal>
      )}
    </div>
  );
}
