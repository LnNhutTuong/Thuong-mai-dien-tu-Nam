"use client";

import { LogIn, LogOut, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { useMyAttendance } from "../hooks/useMyAttendance";
import { clock, dayLabel } from "../time";
import { SHIFT_LABELS, type AttendanceRecord } from "../types";
import { RecordBadges } from "./RecordBadges";

export interface CheckInViewProps {
  /** Mã lấy từ QR ở cửa; null = mở trang không qua QR */
  token: string | null;
}

export function CheckInView({ token }: CheckInViewProps) {
  const { me, loading, error: loadError, scan } = useMyAttendance({ live: true });
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date().toISOString());
  const [secure, setSecure] = useState(true);

  useEffect(() => {
    setSecure(window.isSecureContext);
    const timer = window.setInterval(() => setNow(new Date().toISOString()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading && !me) return <p className="text-center text-sm text-slate-500">Đang tải...</p>;
  if (!me) return <Alert message={loadError ?? "Không tải được dữ liệu chấm công"} />;
  if (!me.employee) {
    return <Alert message="Tài khoản của bạn chưa gắn với hồ sơ nhân viên. Hãy báo quản lý." />;
  }
  const open = me.openRecord;

  async function handlePunch() {
    if (!token) return;
    // Chấm ra phải bấm hai lần để khỏi lỡ tay kết thúc ca
    if (open && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setBusy(true);
    setError(null);
    setDone(null);
    const result = await scan(open ? "check-out" : "check-in", token);
    if (result.ok) setDone(result.message ?? null);
    else setError(result.error);
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm">
        <div>
          <p className="text-3xl font-bold tabular-nums text-slate-900">{clock(now)}</p>
          <p className="text-sm text-slate-600">
            {me.employee.fullName} · {me.employee.code}
          </p>
        </div>
        <p className={`text-sm font-medium ${open ? "text-emerald-700" : "text-slate-600"}`}>
          {open ? `Đang trong ca, vào lúc ${clock(open.checkInAt)}` : "Chưa chấm vào ca"}
        </p>
        {done && (
          <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
            {done}
          </p>
        )}
        {error && <Alert message={error} />}
        {token ? (
          <Button
            variant={open ? (confirming ? "danger" : "dangerSoft") : "primary"}
            className="h-14 w-full text-base"
            disabled={busy}
            onClick={() => void handlePunch()}
          >
            {open ? <LogOut className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
            {busy ? "Đang kiểm tra vị trí..." : open ? (confirming ? "Bấm lần nữa để ra ca" : "Chấm ra ca") : "Chấm vào ca"}
          </Button>
        ) : (
          <p className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-600">
            <QrCode className="h-5 w-5 shrink-0" />
            Quét mã QR ở cửa phòng sơ chế để chấm vào hoặc ra ca.
          </p>
        )}
        {token && !secure && (
          <p className="text-xs text-amber-700">
            Trang đang mở bằng http nên điện thoại không cho lấy vị trí. Chỉ chấm được khi dùng Wi-Fi của trại.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Ca sắp tới</h2>
        {me.upcoming.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa được xếp ca.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {me.upcoming.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-1.5">
                <span>
                  {dayLabel(a.workDate)} · {SHIFT_LABELS[a.shiftCode]}
                </span>
                <span className="tabular-nums text-slate-600">
                  {clock(a.startAt)}–{clock(a.endAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-900">Công 14 ngày qua</h2>
        {me.recent.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có lần chấm công nào.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {me.recent.map((r: AttendanceRecord) => (
              <li key={r.id} className="space-y-1 py-2">
                <div className="flex justify-between gap-3">
                  <span>
                    {dayLabel(r.workDate)}
                    {r.shiftCode ? ` · ${SHIFT_LABELS[r.shiftCode]}` : ""}
                  </span>
                  <span className="tabular-nums text-slate-600">
                    {clock(r.checkInAt)} → {r.checkOutAt ? clock(r.checkOutAt) : "—"}
                  </span>
                </div>
                <RecordBadges record={r} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
