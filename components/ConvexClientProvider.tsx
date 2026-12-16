"use client";

import { ReactNode } from "react";
import { ConvexProvider, ConvexReactClient } from "convex/react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL || "";
const convex = new ConvexReactClient(convexUrl || "https://placeholder.convex.cloud");

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProvider client={convex}>
      {!convexUrl && (
        <div className="bg-amber-400 text-slate-900 px-4 py-2 text-center text-xs font-extrabold">
          Convex 연결 대기 중: 터미널에서 <code>npx convex dev</code>를 실행해{" "}
          <code>NEXT_PUBLIC_CONVEX_URL</code>을 설정해 주세요.
        </div>
      )}
      {children}
    </ConvexProvider>
  );
}
