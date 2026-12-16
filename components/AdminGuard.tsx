"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Lock } from "lucide-react";

export const ADMIN_KEY = process.env.NEXT_PUBLIC_ADMIN_KEY?.trim() || "admin1234";
const ADMIN_AUTH_KEY = "kahoot_convex_admin_auth_v1";

function AdminGuardInner({ children }: { children: React.ReactNode }) {
  const searchParams = useSearchParams();
  const keyParam = searchParams.get("key");

  const [authorized, setAuthorized] = useState(false);
  const [checked, setChecked] = useState(false);
  const [inputKey, setInputKey] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (keyParam && keyParam === ADMIN_KEY) {
      window.sessionStorage.setItem(ADMIN_AUTH_KEY, "1");
      setAuthorized(true);
      setChecked(true);
      return;
    }

    const stored = window.sessionStorage.getItem(ADMIN_AUTH_KEY);
    if (stored === "1") {
      setAuthorized(true);
    }
    setChecked(true);
  }, [keyParam]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputKey.trim() === ADMIN_KEY) {
      window.sessionStorage.setItem(ADMIN_AUTH_KEY, "1");
      setAuthorized(true);
      setError("");
    } else {
      setError("관리자 키가 올바르지 않습니다.");
    }
  };

  if (!checked) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
        확인 중...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-slate-900 shadow-2xl space-y-5">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#46178F] text-white">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-black">관리자 인증</h1>
            <p className="text-xs text-slate-500 mt-1">
              관리자 콘솔 및 진행자 화면에 접근하려면 관리자 키를 입력하세요.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div className="rounded-xl bg-red-100 px-3 py-2 text-xs font-bold text-red-700 text-center">
                {error}
              </div>
            )}
            <input
              type="password"
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="관리자 키 입력"
              autoFocus
              className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-center font-bold focus:border-[#46178F] focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#46178F] py-3 text-sm font-extrabold text-white hover:bg-[#381272] transition cursor-pointer"
            >
              관리자 입장
            </button>
          </form>

          <div className="text-center">
            <Link href="/play" className="text-xs font-bold text-slate-500 hover:text-slate-700">
              참가자 입장 화면으로 돌아가기 →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AdminGuard({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <AdminGuardInner>{children}</AdminGuardInner>
    </Suspense>
  );
}
