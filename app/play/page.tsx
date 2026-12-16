"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { JoinRoomForm } from "@/components/JoinRoomForm";

function PlayJoinInner() {
  const searchParams = useSearchParams();
  const initialCode = (searchParams.get("code") || "").replace(/\D/g, "").slice(0, 6);
  return <JoinRoomForm initialCode={initialCode} />;
}

export default function PlayJoinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <PlayJoinInner />
    </Suspense>
  );
}
