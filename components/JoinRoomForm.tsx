"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { Gamepad2 } from "lucide-react";
import { getRandomAnimalId } from "@/components/AnimalAvatar";
import { api } from "@/convex/_generated/api";

export function JoinRoomForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const joinRoom = useMutation(api.quiz.joinRoom);

  const [code, setCode] = useState(initialCode);
  const [nickname, setNickname] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanCode = code.trim();
    const cleanNick = nickname.trim();

    if (!/^\d{6}$/.test(cleanCode)) {
      setError("6자리 숫자 방 코드를 입력해주세요.");
      return;
    }
    if (!cleanNick) {
      setError("닉네임을 입력해주세요.");
      return;
    }

    setJoining(true);
    try {
      const avatar = getRandomAnimalId();
      const res = await joinRoom({ code: cleanCode, nickname: cleanNick, avatar });
      const payload = JSON.stringify({
        roomId: res.roomId,
        playerId: res.playerId,
        code: res.code,
        nickname: cleanNick,
        avatar: res.avatar,
      });
      window.localStorage.setItem(`kahoot_convex_player_${res.code}`, payload);
      window.sessionStorage.setItem(`kahoot_convex_player_${res.code}`, payload);
      router.push(`/play/${res.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "입장에 실패했습니다.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="p-5 flex items-center justify-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#46178F] font-black text-lg shadow">
            K!
          </div>
          <span className="text-lg font-extrabold tracking-tight">Kahoot! Convex</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-slate-900 shadow-2xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#46178F] text-white">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-black">퀴즈 입장하기</h1>
            <p className="text-xs text-slate-500 mt-1">진행자 화면의 6자리 방 코드를 입력하세요</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-red-100 px-3 py-2 text-xs font-bold text-red-700 text-center">
                {error}
              </div>
            )}

            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="방 코드 (6자리)"
              className="w-full rounded-xl border-2 border-slate-200 px-4 py-3.5 text-center text-xl font-black tracking-widest focus:border-[#46178F] focus:outline-none"
            />

            <input
              type="text"
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="닉네임"
              className="w-full rounded-xl border-2 border-slate-200 px-4 py-3.5 text-center text-base font-bold focus:border-[#46178F] focus:outline-none"
            />

            <button
              type="submit"
              disabled={joining}
              className="w-full rounded-xl bg-slate-900 py-3.5 text-base font-extrabold text-white shadow-lg hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
            >
              {joining ? "입장 중..." : "입장하기"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
