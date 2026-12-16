"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Check, CheckCircle2, Clock, Loader2, Trophy, XCircle } from "lucide-react";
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
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [hasSubmittedLocal, setHasSubmittedLocal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  const questionRenderedAtRef = useRef<number>(0);
  const lastQuestionIdRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const raw =
        window.localStorage.getItem(`kahoot_convex_player_${code}`) ||
        window.sessionStorage.getItem(`kahoot_convex_player_${code}`);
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

  // Reset local state & record render timestamp on each new question
  const currentQId = playerView?.question?._id ?? null;
  const currentStatus = playerView?.room.status ?? null;
  const currentLimitSec = playerView?.question?.timeLimitSec ?? 20;

  useEffect(() => {
    if (currentStatus === "question" && currentQId && lastQuestionIdRef.current !== currentQId) {
      lastQuestionIdRef.current = currentQId;
      questionRenderedAtRef.current = performance.now();
      setSelectedIndices([]);
      setHasSubmittedLocal(false);
      setSubmitError("");
      setTimeLeft(currentLimitSec);
    }
  }, [currentStatus, currentQId, currentLimitSec]);

  // Monotonic client countdown based on questionRenderedAtRef (immune to client-server clock skew)
  useEffect(() => {
    if (currentStatus !== "question" || !currentQId) return;

    const tick = () => {
      const elapsedSec = (performance.now() - questionRenderedAtRef.current) / 1000;
      setTimeLeft(Math.max(0, Math.ceil(currentLimitSec - elapsedSec)));
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [currentStatus, currentQId, currentLimitSec]);

  const submitIndices = async (indices: number[]) => {
    if (
      !session ||
      !playerView?.question ||
      playerView.room.status !== "question" ||
      playerView.hasAnsweredCurrent ||
      hasSubmittedLocal ||
      submitting
    ) {
      return;
    }

    const clientResponseTimeMs = Math.max(
      0,
      Math.round(
        questionRenderedAtRef.current > 0
          ? performance.now() - questionRenderedAtRef.current
          : 0
      )
    );

    setSubmitError("");
    setSubmitting(true);
    try {
      await submitAnswer({
        roomId: session.roomId,
        questionId: playerView.question._id,
        playerId: session.playerId,
        selectedIndices: indices,
        selectedIndex: indices[0],
        clientResponseTimeMs,
      });
      setHasSubmittedLocal(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "제출 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOptionClick = (idx: number) => {
    if (
      !playerView?.question ||
      playerView.room.status !== "question" ||
      playerView.hasAnsweredCurrent ||
      hasSubmittedLocal ||
      submitting
    ) {
      return;
    }

    const qType = playerView.question.questionType ?? "single";
    if (qType === "single") {
      setSelectedIndices([idx]);
      void submitIndices([idx]);
    } else {
      setSelectedIndices((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
      );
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
  const isAnswered = hasAnsweredCurrent || hasSubmittedLocal;
  const isMulti = question?.questionType === "multi";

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

        {room.status === "question" && question && !isAnswered && (
          <div className="flex-1 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white/85">
                문제 {question.orderIndex + 1}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#46178F] px-4 py-1.5 text-base font-black">
                <Clock className="h-4 w-4" />
                {timeLeft ?? question.timeLimitSec}s
              </span>
            </div>

            {submitError && (
              <div className="rounded-xl bg-red-500/90 px-4 py-2.5 text-center text-xs font-extrabold text-white shadow">
                {submitError}
              </div>
            )}

            <div className="rounded-2xl bg-white text-slate-900 p-4 text-center font-extrabold shadow space-y-1.5">
              <p>{question.prompt}</p>
              {isMulti && (
                <p className="inline-block rounded-full bg-purple-100 px-3 py-0.5 text-xs font-black text-[#46178F]">
                  복수 정답 가능 — 모두 고른 뒤 제출하세요
                </p>
              )}
            </div>

            <div className="flex-1 grid grid-cols-2 gap-3">
              {question.options.map((opt, idx) => {
                const btn = OPTION_BUTTONS[idx % OPTION_BUTTONS.length];
                const isSelected = selectedIndices.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleOptionClick(idx)}
                    className={`relative ${btn.bg} rounded-2xl p-4 flex flex-col items-center justify-center gap-2 shadow-xl active:scale-95 disabled:opacity-60 transition cursor-pointer ${
                      isSelected ? "ring-4 ring-white scale-[0.98]" : ""
                    }`}
                  >
                    {isMulti && isSelected && (
                      <span className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#46178F] shadow">
                        <Check className="h-4 w-4 stroke-[3]" />
                      </span>
                    )}
                    <span className="text-4xl font-black">{btn.shape}</span>
                    <span className="text-sm font-bold line-clamp-2">{opt}</span>
                  </button>
                );
              })}
            </div>

            {isMulti && (
              <button
                type="button"
                disabled={submitting || selectedIndices.length === 0}
                onClick={() => void submitIndices(selectedIndices)}
                className="w-full rounded-2xl bg-white py-4 text-base font-black text-[#46178F] shadow-xl hover:bg-white/95 disabled:opacity-40 transition cursor-pointer"
              >
                {submitting
                  ? "제출 중..."
                  : `제출하기 (${selectedIndices.length}개 선택됨)`}
              </button>
            )}
          </div>
        )}

        {room.status === "question" && isAnswered && (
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
