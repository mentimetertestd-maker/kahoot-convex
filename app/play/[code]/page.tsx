"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { CheckCircle2, Clock, Loader2, Trophy, XCircle } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const OPTION_BUTTONS = [
  { bg: "bg-[#E21B3C]", shape: "▲" },
  { bg: "bg-[#1368CE]", shape: "◆" },
  { bg: "bg-[#D89E00]", shape: "●" },
  { bg: "bg-[#26890C]", shape: "■" },
];

interface PlayerSession {
  roomId: Id<"rooms">;
  playerId: Id<"players">;
  code: string;
  nickname: string;
}

function PlayerRoomContent() {
  const params = useParams<{ code: string }>();
  const code = params.code;

  const [session, setSession] = useState<PlayerSession | null>(null);
  const [loadedSession, setLoadedSession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);

  // Measure client elapsed time from the exact moment the question renders
  const questionRenderTimeRef = useRef<number>(0);
  const lastQuestionIdRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(`kahoot_convex_player_${code}`);
      if (raw) {
        setSession(JSON.parse(raw) as PlayerSession);
      }
    } catch {
      // ignore
    } finally {
      setLoadedSession(true);
    }
  }, [code]);

  const playerView = useQuery(
    api.quiz.getPlayerView,
    session ? { roomId: session.roomId, playerId: session.playerId } : "skip"
  );
  const submitAnswer = useMutation(api.quiz.submitAnswer);

  // Reset render timestamp when a new question starts
  useEffect(() => {
    const qId = playerView?.question?._id ?? null;
    if (playerView?.room.status === "question" && qId && lastQuestionIdRef.current !== qId) {
      lastQuestionIdRef.current = qId;
      questionRenderTimeRef.current = performance.now();
    }
  }, [playerView?.room.status, playerView?.question?._id]);

  // Countdown timer synced to questionStartedAt
  useEffect(() => {
    if (!playerView || playerView.room.status !== "question" || !playerView.question) {
      return;
    }
    const startedAt = playerView.room.questionStartedAt ?? Date.now();
    const limitSec = playerView.question.timeLimitSec;

    const tick = () => {
      const elapsedSec = (Date.now() - startedAt) / 1000;
      setTimeLeft(Math.max(0, Math.ceil(limitSec - elapsedSec)));
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [playerView]);

  const handleSelectOption = async (selectedIndex: number) => {
    if (
      !session ||
      !playerView?.question ||
      playerView.room.status !== "question" ||
      playerView.hasAnsweredCurrent ||
      submitting
    ) {
      return;
    }

    const clientResponseTimeMs = Math.max(
      0,
      Math.round(performance.now() - questionRenderTimeRef.current)
    );

    setSubmitting(true);
    try {
      await submitAnswer({
        roomId: session.roomId,
        questionId: playerView.question._id,
        playerId: session.playerId,
        selectedIndex,
        clientResponseTimeMs,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!loadedSession) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
        로딩 중...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex flex-col items-center justify-center p-4 text-center gap-4">
        <h1 className="text-2xl font-black">입장 정보가 없습니다</h1>
        <p className="text-sm text-white/80">닉네임을 입력하고 방에 다시 입장해 주세요.</p>
        <Link
          href={`/play?code=${encodeURIComponent(code)}`}
          className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F]"
        >
          입장 화면으로 이동
        </Link>
      </div>
    );
  }

  if (playerView === undefined) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
        실시간 연결 중...
      </div>
    );
  }

  if (playerView === null) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex flex-col items-center justify-center p-4 text-center gap-4">
        <h1 className="text-2xl font-black">방을 찾을 수 없습니다</h1>
        <Link href="/play" className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F]">
          다른 방 입장하기
        </Link>
      </div>
    );
  }

  const { room, player, question, hasAnsweredCurrent, myRank } = playerView;

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="flex items-center justify-between bg-black/25 px-4 py-3 text-sm font-bold">
        <span>PIN: {room.code}</span>
        <span className="rounded-full bg-white/15 px-3 py-1">{player.nickname}</span>
      </header>

      <main className="flex-1 flex flex-col p-4">
        {room.status === "lobby" && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
            <Loader2 className="h-12 w-12 animate-spin text-yellow-300" />
            <h1 className="text-2xl font-black">입장 완료!</h1>
            <p className="text-sm text-white/80">
              진행자가 퀴즈를 시작할 때까지 잠시 기다려주세요.
            </p>
          </div>
        )}

        {room.status === "question" && question && !hasAnsweredCurrent && (
          <div className="flex-1 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white/80">
                문제 {question.orderIndex + 1}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#46178F] px-4 py-1.5 text-base font-black">
                <Clock className="h-4 w-4" />
                {timeLeft}s
              </span>
            </div>

            <div className="rounded-2xl bg-white text-slate-900 p-4 text-center font-extrabold shadow">
              {question.prompt}
            </div>

            <div className="flex-1 grid grid-cols-2 gap-3">
              {question.options.map((opt, idx) => {
                const btn = OPTION_BUTTONS[idx % OPTION_BUTTONS.length];
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={submitting || timeLeft <= 0}
                    onClick={() => handleSelectOption(idx)}
                    className={`${btn.bg} rounded-2xl p-4 flex flex-col items-center justify-center gap-2 shadow-xl active:scale-95 disabled:opacity-60 transition cursor-pointer`}
                  >
                    <span className="text-4xl font-black">{btn.shape}</span>
                    <span className="text-sm font-bold line-clamp-2">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {room.status === "question" && hasAnsweredCurrent && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
            <Loader2 className="h-12 w-12 animate-spin text-white" />
            <h2 className="text-2xl font-black">제출 완료!</h2>
            <p className="text-sm text-white/80">진행자가 결과를 공개할 때까지 기다려주세요...</p>
          </div>
        )}

        {(room.status === "revealed" ||
          room.status === "leaderboard" ||
          room.status === "finished") && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-5">
            {player.lastCorrect ? (
              <CheckCircle2 className="h-16 w-16 text-green-400" />
            ) : (
              <XCircle className="h-16 w-16 text-red-400" />
            )}

            <div>
              <h2 className="text-3xl font-black">
                {player.lastCorrect ? "정답입니다!" : "아쉽네요!"}
              </h2>
              <p className="text-lg font-extrabold text-yellow-300 mt-1">
                +{player.lastPoints.toLocaleString()}점
              </p>
            </div>

            <div className="rounded-2xl bg-white/15 px-8 py-5 backdrop-blur">
              <div className="flex items-center justify-center gap-2 text-sm text-white/80">
                <Trophy className="h-4 w-4 text-yellow-300" />
                {room.status === "finished" ? "내 최종 순위" : "현재 내 순위"}
              </div>
              <p className="text-3xl font-black mt-1">
                {myRank !== null ? `${myRank}위` : "-"}
              </p>
              <p className="text-sm font-bold text-white/80 mt-1">
                총점: {player.score.toLocaleString()}점
              </p>
            </div>

            {room.status === "finished" && (
              <Link
                href="/play"
                className="mt-4 rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] shadow"
              >
                다른 방 입장하기
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function PlayerRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <PlayerRoomContent />
    </Suspense>
  );
}
