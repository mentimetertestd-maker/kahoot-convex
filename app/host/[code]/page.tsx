"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "convex/react";
import { AdminGuard } from "@/components/AdminGuard";
import { HostRoomView } from "@/components/HostRoomView";
import { api } from "@/convex/_generated/api";

function HostCodeInner() {
  const params = useParams<{ code: string }>();
  const code = params.code;
  const room = useQuery(api.quiz.getRoomByCode, { code });

  if (room === undefined) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
        방 정보를 불러오는 중...
      </div>
    );
  }

  if (room === null) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-xl font-black">방 코드({code})를 찾을 수 없습니다.</p>
        <Link
          href="/admin"
          className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F]"
        >
          관리자 콘솔로 돌아가기
        </Link>
      </div>
    );
  }

  return <HostRoomView roomId={room._id} />;
}

export default function HostCodePage() {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
            로딩 중...
          </div>
        }
      >
        <HostCodeInner />
      </Suspense>
    </AdminGuard>
  );
}
