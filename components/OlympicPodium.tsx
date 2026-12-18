"use client";

import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { RotateCcw, Trophy } from "lucide-react";
import { AnimalAvatar } from "@/components/AnimalAvatar";
import { StreakFlame } from "@/components/StreakFlame";
import { soundEngine } from "@/lib/soundEngine";

export interface PodiumPlayer {
  _id: string;
  nickname: string;
  avatar?: string;
  score: number;
  streak?: number;
}

export function OlympicPodium({ leaderboard }: { leaderboard: PodiumPlayer[] }) {
  const [step, setStep] = useState(0);
  const [replayKey, setReplayKey] = useState(0);

  const first = leaderboard[0];
  const second = leaderboard[1];
  const third = leaderboard[2];
  const rest = leaderboard.slice(3, 15);

  useEffect(() => {
    setStep(0);
    soundEngine.playSfx("drumroll");

    const t1 = setTimeout(() => {
      setStep(1); // 1.0s: 3rd place
      if (leaderboard.length >= 3) {
        confetti({
          particleCount: 40,
          spread: 50,
          origin: { x: 0.7, y: 0.65 },
          colors: ["#D97706", "#F59E0B", "#FFFFFF"],
        });
      }
    }, 1000);

    const t2 = setTimeout(() => {
      setStep(2); // 2.2s: 2nd place
      if (leaderboard.length >= 2) {
        confetti({
          particleCount: 60,
          spread: 60,
          origin: { x: 0.3, y: 0.6 },
          colors: ["#E2E8F0", "#94A3B8", "#38BDF8"],
        });
      }
    }, 2200);

    const t3 = setTimeout(() => {
      setStep(3); // 3.6s: 1st place + spotlight + fanfare + big confetti
      soundEngine.playSfx("podiumFanfare");
      confetti({
        particleCount: 160,
        spread: 100,
        origin: { y: 0.52 },
        colors: ["#FACC15", "#FDE047", "#E21B3C", "#1368CE", "#26890C"],
      });
      setTimeout(() => {
        confetti({
          particleCount: 80,
          angle: 60,
          spread: 60,
          origin: { x: 0.08, y: 0.6 },
        });
        confetti({
          particleCount: 80,
          angle: 120,
          spread: 60,
          origin: { x: 0.92, y: 0.6 },
        });
      }, 300);
    }, 3600);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [replayKey, leaderboard.length]);

  const handleReplay = () => {
    soundEngine.resume();
    setReplayKey((k) => k + 1);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-6 relative">
      <div className="flex w-full items-center justify-between">
        <div className="w-28" />
        <div className="text-center">
          <Trophy className="h-11 w-11 text-yellow-300 mx-auto mb-1" />
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight">최종 시상식</h2>
        </div>
        <div className="w-28 flex justify-end">
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            연출 다시 보기
          </button>
        </div>
      </div>

      {leaderboard.length === 0 ? (
        <p className="text-white/75 font-bold py-10">참가자가 없습니다.</p>
      ) : (
        <div
          key={replayKey}
          className="relative w-full rounded-3xl bg-black/25 px-4 pt-10 pb-4 flex items-end justify-center gap-3 sm:gap-8 min-h-[360px] overflow-hidden"
        >
          {/* Opening stage suspense spotlight */}
          {step === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 z-20">
              <div className="animate-spotlight h-52 w-52 rounded-full bg-yellow-300/25 blur-3xl" />
              <p className="relative text-xl font-black tracking-wider text-yellow-200 animate-pulse">
                두구두구... 최종 순위 발표!
              </p>
            </div>
          )}

          {/* 2nd Place (Left) */}
          {second && (
            <div className="w-28 sm:w-40 flex flex-col items-center">
              {step >= 2 ? (
                <>
                  <div className="animate-character-pop mb-1">
                    <AnimalAvatar id={second.avatar} size={82} variant="full" rank={2} />
                  </div>
                  <div className="animate-podium-rise w-full h-36 rounded-t-2xl bg-gradient-to-b from-slate-200 to-slate-400 text-slate-900 flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-white">
                    <span className="text-2xl font-black">2</span>
                    <div className="flex items-center gap-1 max-w-full">
                      <span className="text-sm sm:text-base font-extrabold truncate">{second.nickname}</span>
                      <StreakFlame streak={second.streak} />
                    </div>
                    <span className="text-xs sm:text-sm font-black text-slate-700 mt-0.5">
                      {second.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-36 opacity-0" />
              )}
            </div>
          )}

          {/* 1st Place (Center, Tallest + Spotlight) */}
          {first && (
            <div className="relative w-32 sm:w-48 flex flex-col items-center">
              {step >= 3 && (
                <div className="animate-spotlight pointer-events-none absolute -top-12 h-72 w-72 rounded-full bg-yellow-300/35 blur-3xl" />
              )}
              {step >= 3 ? (
                <>
                  <div className="animate-character-pop relative z-10 mb-1">
                    <AnimalAvatar id={first.avatar} size={98} variant="full" rank={1} />
                  </div>
                  <div className="animate-podium-rise relative z-10 w-full h-48 rounded-t-2xl bg-gradient-to-b from-yellow-300 via-yellow-400 to-amber-500 text-slate-900 flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-yellow-100">
                    <span className="text-3xl font-black">1</span>
                    <div className="flex items-center gap-1 max-w-full">
                      <span className="text-base sm:text-lg font-black truncate">{first.nickname}</span>
                      <StreakFlame streak={first.streak} />
                    </div>
                    <span className="text-sm sm:text-base font-black text-amber-950 mt-1">
                      {first.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-48 opacity-0" />
              )}
            </div>
          )}

          {/* 3rd Place (Right) */}
          {third && (
            <div className="w-28 sm:w-40 flex flex-col items-center">
              {step >= 1 ? (
                <>
                  <div className="animate-character-pop mb-1">
                    <AnimalAvatar id={third.avatar} size={76} variant="full" rank={3} />
                  </div>
                  <div className="animate-podium-rise w-full h-28 rounded-t-2xl bg-gradient-to-b from-amber-600 to-amber-800 text-white flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-amber-400">
                    <span className="text-xl font-black">3</span>
                    <div className="flex items-center gap-1 max-w-full">
                      <span className="text-sm sm:text-base font-extrabold truncate">{third.nickname}</span>
                      <StreakFlame streak={third.streak} />
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-amber-100 mt-0.5">
                      {third.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-28 opacity-0" />
              )}
            </div>
          )}
        </div>
      )}

      {/* 4th+ Place List */}
      {rest.length > 0 && (
        <div className="w-full max-w-xl space-y-2.5">
          {rest.map((p, idx) => (
            <div
              key={p._id}
              className="flex items-center justify-between rounded-2xl bg-white/95 text-slate-900 px-5 py-3 shadow-lg"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#46178F] text-xs font-black text-white">
                  {idx + 4}
                </span>
                <AnimalAvatar id={p.avatar} size={32} />
                <span className="font-extrabold text-sm sm:text-base">{p.nickname}</span>
                <StreakFlame streak={p.streak} />
              </div>
              <span className="text-base sm:text-lg font-black text-[#46178F]">
                {p.score.toLocaleString()}점
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
