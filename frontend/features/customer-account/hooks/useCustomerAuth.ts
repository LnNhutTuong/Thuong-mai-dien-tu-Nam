"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/shared/http";
import { notify } from "@/shared/toast";
import * as service from "../service";

export function useCustomerAuth() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [fullName, setFullName] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const sendOtp = useCallback(async () => {
    const cleaned = phone.replace(/[\s.-]+/g, "");
    if (!/^(03|05|07|08|09)\d{8}$/.test(cleaned)) {
      setError(
        "Số điện thoại phải gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09 (ví dụ: 0909123456)",
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await service.requestOtp(cleaned);
      setPhone(res.phone);
      setDevOtp(res.devOtp);
      setCountdown(res.expiresInSeconds);
      setStep("otp");
      notify.success("Đã gửi mã OTP", res.message);
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Gửi OTP thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, [phone]);

  const confirmOtp = useCallback(async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Vui lòng nhập đủ 6 chữ số mã OTP");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await service.verifyOtp(phone, otp.trim(), fullName);
      service.saveCustomerSession(res.accessToken, res.customer.fullName);
      notify.success(
        res.isNew ? "Chào mừng thành viên mới!" : "Đăng nhập thành công!",
        `Xin chào ${res.customer.fullName}`,
      );
      router.push("/shop/account");
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      notify.error("Xác thực OTP thất bại", msg);
    } finally {
      setLoading(false);
    }
  }, [phone, otp, fullName, router]);

  const loginWithOAuth = useCallback(
    async (provider: "google" | "zalo", demoName: string, demoEmail?: string) => {
      setLoading(true);
      setError(null);
      try {
        const sub = `${provider}-demo-${(demoEmail || demoName).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
        const res = await service.oauthLogin(provider, {
          oauthSub: sub,
          email: demoEmail,
          fullName: demoName,
        });
        service.saveCustomerSession(res.accessToken, res.customer.fullName);
        notify.success(
          `Đăng nhập ${provider === "google" ? "Google" : "Zalo"} thành công!`,
          `Xin chào ${res.customer.fullName}`,
        );
        router.push("/shop/account");
      } catch (err) {
        const msg = errorMessage(err);
        setError(msg);
        notify.error("Đăng nhập OAuth thất bại", msg);
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  return {
    phone,
    setPhone,
    otp,
    setOtp,
    fullName,
    setFullName,
    step,
    setStep,
    devOtp,
    countdown,
    loading,
    error,
    setError,
    sendOtp,
    confirmOtp,
    loginWithOAuth,
  };
}
