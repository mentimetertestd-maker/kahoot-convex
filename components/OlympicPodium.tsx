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
  const [revealStage, setRevealStage] = useState(0);
  const [replayKey, setReplayKey] = useState(0);

  const first = leaderboard[0];
  const second = leaderboard[1];
  const third = leaderboard[2];
  const rest = leaderboard.slice(3, 15);
  const count = leaderboard.length;

  useEffect(() => {
    setRevealStage(0);
    if (count === 0) return;

    soundEngine.playSfx("drumroll");
    const timers: ReturnType<typeof setTimeout>[] = [];

    const fireFirstPlace = () => {
      soundEngine.playSfx("podiumFanfare");
      confetti({
        particleCount: 160,
        spread: 100,
        origin: { y: 0.52 },
        colors: ["#FACC15", "#FDE047", "#E21B3C", "#1368CE", "#26890C"],
      });
      timers.push(
        setTimeout(() => {
          confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0.08, y: 0.6 } });
          confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 0.92, y: 0.6 } });
        }, 300)
      );
    };

    if (count >= 3) {
      // 3rd -> 2nd -> 1st -> 4th+
      timers.push(
        setTimeout(() => {
          setRevealStage(1);
          confetti({
            particleCount: 40,
            spread: 50,
            origin: { x: 0.72, y: 0.65 },
            colors: ["#D97706", "#F59E0B", "#FFFFFF"],
          });
        }, 1000)
      );
      timers.push(
        setTimeout(() => {
          setRevealStage(2);
          confetti({
            particleCount: 60,
            spread: 60,
            origin: { x: 0.28, y: 0.6 },
            colors: ["#E2E8F0", "#94A3B8", "#38BDF8"],
          });
        }, 2800)
      );
      timers.push(
        setTimeout(() => {
          setRevealStage(3);
          fireFirstPlace();
        }, 4800)
      );
      timers.push(setTimeout(() => setRevealStage(4), 6000));
    } else if (count === 2) {
      // 2nd -> 1st
      timers.push(
        setTimeout(() => {
          setRevealStage(2);
          confetti({
            particleCount: 60,
            spread: 60,
            origin: { x: 0.3, y: 0.6 },
            colors: ["#E2E8F0", "#94A3B8", "#38BDF8"],
          });
        }, 1000)
      );
      timers.push(
        setTimeout(() => {
          setRevealStage(3);
          fireFirstPlace();
        }, 2800)
      );
      timers.push(setTimeout(() => setRevealStage(4), 4000));
    } else {
      // 1 player -> 1st
      timers.push(
        setTimeout(() => {
          setRevealStage(3);
          fireFirstPlace();
        }, 1000)
      );
      timers.push(setTimeout(() => setRevealStage(4), 2200));
    }

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [replayKey, count]);

  const handleReplay = () => {
    void soundEngine.resume();
    setRevealStage(0);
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

      {count === 0 ? (
        <p className="text-white/75 font-bold py-10">참가자가 없습니다.</p>
      ) : (
        <div
          key={replayKey}
          className="relative w-full rounded-3xl bg-black/25 px-4 pt-10 pb-4 flex items-end justify-center gap-3 sm:gap-8 min-h-[360px] overflow-hidden"
        >
          {/* Stage 0: Opening suspense drumroll */}
          {revealStage === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 z-20">
              <div className="animate-spotlight h-52 w-52 rounded-full bg-yellow-300/25 blur-3xl" />
              <p className="relative text-xl font-black tracking-wider text-yellow-200 animate-pulse">
                두구두구... 최종 순위 발표!
              </p>
            </div>
          )}

          {/* 2nd Place (Left) */}
          {second && (
            <div
              className={`w-28 sm:w-40 flex flex-col items-center transition-all duration-700 ${
                revealStage >= 2
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-24 pointer-events-none"
              }`}
            >
              {revealStage >= 2 && (
                <>
                  <div className="animate-character-pop mb-1">
                    <AnimalAvatar id={second.avatar} size={82} variant="full" rank={2} />
                  </div>
                  <div className="animate-podium-rise w-full h-36 rounded-t-2xl bg-gradient-to-b from-slate-200 to-slate-400 text-slate-900 flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-white">
                    <span className="text-2xl font-black">2</span>
                    <div className="flex items-center gap-1 max-w-full">
                      <span className="text-sm sm:text-base font-extrabold truncate">
                        {second.nickname}
                      </span>
                      <StreakFlame streak={second.streak} />
                    </div>
                    <span className="text-xs sm:text-sm font-black text-slate-700 mt-0.5">
                      {second.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 1st Place (Center, Tallest + Spotlight) */}
          {first && (
            <div
              className={`relative w-32 sm:w-48 flex flex-col items-center transition-all duration-700 ${
                revealStage >= 3
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-24 pointer-events-none"
              }`}
            >
              {revealStage >= 3 && (
                <>
                  <div className="animate-spotlight pointer-events-none absolute -top-12 h-72 w-72 rounded-full bg-yellow-300/40 blur-3xl" />
                  <div className="animate-character-pop relative z-10 mb-1">
                    <AnimalAvatar id={first.avatar} size={98} variant="full" rank={1} />
                  </div>
                  <div className="animate-podium-rise relative z-10 w-full h-48 rounded-t-2xl bg-gradient-to-b from-yellow-300 via-yellow-400 to-amber-500 text-slate-900 flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-yellow-100">
                    <span className="text-3xl font-black">1</span>
                    <div className="flex items-center gap-1 max-w-full">
                      <span className="text-base sm:text-lg font-black truncate">
                        {first.nickname}
                      </span>
                      <StreakFlame streak={first.streak} />
                    </div>
                    <span className="text-sm sm:text-base font-black text-amber-950 mt-1">
                      {first.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 3rd Place (Right) */}
          {third && (
            <div
              className={`w-28 sm:w-40 flex flex-col items-center transition-all duration-700 ${
                revealStage >= 1
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-24 pointer-events-none"
              }`}
            >
              {revealStage >= 1 && (
                <>
                  <div className="animate-character-pop mb-1">
                    <AnimalAvatar id={third.avatar} size={76} variant="full" rank={3} />
                  </div>
                  <div className="animate-podium-rise w-full h-28 rounded-t-2xl bg-gradient-to-b from-amber-600 to-amber-800 text-white flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-amber-400">
                    <span className="text-xl font-black">3</span>
                    <div className="flex items-center gap-1 max-w-full">
                      <span className="text-sm sm:text-base font-extrabold truncate">
                        {third.nickname}
                      </span>
                      <StreakFlame streak={third.streak} />
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-amber-100 mt-0.5">
                      {third.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Stage 4: 4th+ Place List */}
      {rest.length > 0 && (
        <div
          className={`w-full max-w-xl space-y-2.5 transition-all duration-700 ${
            revealStage >= 4 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"
          }`}
        >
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
