"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Dices,
  Loader2,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { AnimalAvatar, getAnimalMeta, getRandomAnimalId } from "@/components/AnimalAvatar";
import { RankDeltaBadge } from "@/components/RankDeltaBadge";
import { StreakFlame } from "@/components/StreakFlame";
import { soundEngine } from "@/lib/soundEngine";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const OPTION_BUTTONS = [
  { bg: "bg-[#E21B3C]", shape: "▲" },
  { bg: "bg-[#1368CE]", shape: "◆" },
  { bg: "bg-[#D89E00]", shape: "●" },
  { bg: "bg-[#26890C]", shape: "■" },
];

const TF_BUTTONS = [
  { bg: "bg-[#1368CE]", shape: "O" },
  { bg: "bg-[#E21B3C]", shape: "X" },
];

function getInitialPuzzleOrder(questionId: string, length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  if (length <= 1) return arr;
  let seed = 0;
  for (let i = 0; i < questionId.length; i++) {
    seed = (seed * 31 + questionId.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (arr.every((v, idx) => v === idx)) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

interface PlayerSession {
  roomId: Id<"rooms">;
  playerId: Id<"players">;
  code: string;
  nickname: string;
  avatar?: string;
}

function PlayerRoomContent() {
  const params = useParams<{ code: string }>();
  const code = params.code;

  const [session, setSession] = useState<PlayerSession | null>(null);
  const [loadedSession, setLoadedSession] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [puzzleOrder, setPuzzleOrder] = useState<number[]>([]);
  const [textAnswer, setTextAnswer] = useState("");
  const [hasSubmittedLocal, setHasSubmittedLocal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [bgmMuted, setBgmMuted] = useState(false);
  const [bgmSuspended, setBgmSuspended] = useState(true);

  const questionRenderedAtRef = useRef<number>(0);
  const lastQuestionIdRef = useRef<string | null>(null);
  const lastRevealedKeyRef = useRef<string | null>(null);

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
  const updatePlayerAvatar = useMutation(api.quiz.updatePlayerAvatar);

  // Subscribe to Web Audio state & unlock on first interaction
  useEffect(() => {
    const unsub = soundEngine.subscribe((s) => {
      setBgmMuted(s.muted);
      setBgmSuspended(s.suspended);
    });
    const unlock = () => {
      void soundEngine.resume();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      unsub();
      soundEngine.stopBgm();
    };
  }, []);

  const currentQId = playerView?.question?._id ?? null;
  const currentStatus = playerView?.room.status ?? null;
  const currentLimitSec = playerView?.question?.timeLimitSec ?? 20;
  const currentQType = playerView?.question?.questionType ?? "single";
  const currentOptionsLen = playerView?.question?.options.length ?? 0;

  useEffect(() => {
    if (currentStatus === "question" && currentQId && lastQuestionIdRef.current !== currentQId) {
      lastQuestionIdRef.current = currentQId;
      questionRenderedAtRef.current = performance.now();
      setSelectedIndices([]);
      setTextAnswer("");
      setPuzzleOrder(
        currentQType === "puzzle" ? getInitialPuzzleOrder(currentQId, currentOptionsLen) : []
      );
      setHasSubmittedLocal(false);
      setSubmitError("");
      setTimeLeft(currentLimitSec);
    }
  }, [currentStatus, currentQId, currentLimitSec, currentQType, currentOptionsLen]);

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

  // Sync BGM & SFX with game status
  useEffect(() => {
    const st = currentStatus ?? "lobby";
    if (st === "lobby") {
      soundEngine.startBgm("lobby");
    } else if (st === "question") {
      soundEngine.startBgm("quiz", (timeLeft ?? 20) <= 5 && (timeLeft ?? 20) > 0);
    } else if (st === "finished") {
      soundEngine.stopBgm();
      soundEngine.playSfx("podiumFanfare");
    } else {
      soundEngine.stopBgm();
    }
  }, [currentStatus, timeLeft]);

  useEffect(() => {
    if (currentStatus === "revealed" && currentQId && lastRevealedKeyRef.current !== currentQId) {
      lastRevealedKeyRef.current = currentQId;
      if ((playerView?.question?.points ?? 500) > 0) {
        if (playerView?.player.lastCorrect) {
          soundEngine.playSfx("correctFanfare");
        } else {
          soundEngine.playSfx("wrongBuzzer");
        }
      }
    }
  }, [currentStatus, currentQId, playerView?.player.lastCorrect, playerView?.question?.points]);

  const submitPayload = async (payload: {
    selectedIndices?: number[];
    textAnswer?: string;
  }) => {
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

    void soundEngine.resume();
    soundEngine.playSfx("optionClick");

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
        selectedIndices: payload.selectedIndices,
        selectedIndex: payload.selectedIndices?.[0],
        textAnswer: payload.textAnswer,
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
    if (qType === "single" || qType === "true_false") {
      setSelectedIndices([idx]);
      void submitPayload({ selectedIndices: [idx] });
    } else {
      void soundEngine.resume();
      soundEngine.playSfx("optionClick");
      setSelectedIndices((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
      );
    }
  };

  const movePuzzleItem = (pos: number, direction: -1 | 1) => {
    const target = pos + direction;
    if (target < 0 || target >= puzzleOrder.length) return;
    setPuzzleOrder((prev) => {
      const next = [...prev];
      [next[pos], next[target]] = [next[target], next[pos]];
      return next;
    });
  };

  const handleRerollAvatar = async () => {
    if (!session || !playerView) return;
    const nextAvatar = getRandomAnimalId(playerView.player.avatar);
    await updatePlayerAvatar({ playerId: session.playerId, avatar: nextAvatar });
  };

  if (!loadedSession) {
    return (
      <div className="min-h-[100dvh] bg-[#46178F] text-white flex items-center justify-center font-bold">
        로딩 중...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-[100dvh] bg-[#46178F] text-white flex flex-col items-center justify-center p-4 text-center gap-4">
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
      <div className="min-h-[100dvh] bg-[#46178F] text-white flex items-center justify-center font-bold">
        실시간 연결 중...
      </div>
    );
  }

  if (playerView === null) {
    return (
      <div className="min-h-[100dvh] bg-[#46178F] text-white flex flex-col items-center justify-center p-4 text-center gap-4">
        <XCircle className="h-14 w-14 text-amber-300" />
        <h1 className="text-2xl font-black">진행자에 의해 방이 종료되었습니다.</h1>
        <p className="text-sm text-white/80">새 방 코드로 다시 입장하실 수 있습니다.</p>
        <Link href="/play" className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] shadow">
          다른 방 입장하기
        </Link>
      </div>
    );
  }

  const { room, player, question, hasAnsweredCurrent, myRank } = playerView;
  const isAnswered = hasAnsweredCurrent || hasSubmittedLocal;
  const isTimeUp = timeLeft === 0 && room.status === "question" && !isAnswered;
  const qType = question?.questionType ?? "single";
  const isMulti = qType === "multi";
  const isPractice = (question?.points ?? 500) === 0;

  const correctAnswerLabel = (() => {
    if (!question) return "";
    if (qType === "short_answer") return (question.acceptedAnswers ?? []).join(", ");
    if (qType === "puzzle") return question.options.join(" → ");
    const indices =
      question.correctIndices && question.correctIndices.length > 0
        ? question.correctIndices
        : question.correctIndex !== undefined
        ? [question.correctIndex]
        : [];
    return indices.map((i) => question.options[i]).filter(Boolean).join(", ");
  })();

  return (
    <div className="min-h-[100dvh] bg-[#46178F] text-white flex flex-col">
      <header className="flex items-center justify-between bg-black/25 px-3 sm:px-4 py-2.5 text-sm font-bold gap-2 shrink-0">
        <span className="text-xs sm:text-sm">PIN: {room.code}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const active = room.status === "question" ? "quiz" : "lobby";
              soundEngine.toggleBgm(active, (timeLeft ?? 20) <= 5 && (timeLeft ?? 20) > 0);
            }}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black transition cursor-pointer ${
              bgmMuted || bgmSuspended
                ? "bg-amber-400 text-slate-900 animate-pulse"
                : "bg-[#26890C] text-white"
            }`}
          >
            {bgmMuted || bgmSuspended ? (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                <span>BGM 켜기</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                <span>BGM 재생 중</span>
              </>
            )}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 pl-1.5 pr-2.5 py-1 text-xs sm:text-sm">
            <AnimalAvatar id={player.avatar} size={22} />
            <span className="truncate max-w-[90px]">{player.nickname}</span>
            {!player.hasScoredPlay && player.score === 0 && (
              <span className="rounded-full bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                연습
              </span>
            )}
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center p-4">
        {room.status === "lobby" && (
          <div className="flex flex-col items-center justify-center text-center gap-4">
            <AnimalAvatar id={player.avatar} size={96} className="ring-4 ring-white/30" />
            <div>
              <p className="text-xs font-bold text-yellow-300">{getAnimalMeta(player.avatar).name}</p>
              <h1 className="text-2xl font-black mt-0.5">입장 완료!</h1>
            </div>
            <p className="text-sm text-white/80">
              진행자가 퀴즈를 시작할 때까지 잠시 기다려주세요.
            </p>
            <button
              type="button"
              onClick={handleRerollAvatar}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold hover:bg-white/25 transition cursor-pointer"
            >
              <Dices className="h-4 w-4" />
              캐릭터 다시 뽑기
            </button>
          </div>
        )}

        {room.status === "question" && question && !isAnswered && (
          <div className="flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white/85">
                  문제 {question.orderIndex + 1}
                </span>
                {isPractice && (
                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-slate-900">
                    연습 문제 (점수 미반영)
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#46178F] px-4 py-1.5 text-base font-black">
                <Clock className="h-4 w-4" />
                {timeLeft ?? question.timeLimitSec}s
              </span>
            </div>

            {submitError && (
              <div className="rounded-xl bg-red-500/90 px-4 py-2 text-center text-xs font-extrabold text-white shadow">
                {submitError}
              </div>
            )}

            {isTimeUp && (
              <div className="rounded-xl bg-amber-400 px-4 py-2.5 text-center text-sm font-black text-slate-900 shadow animate-pulse">
                시간 종료! 결과를 불러오는 중...
              </div>
            )}

            <div className="rounded-2xl bg-white text-slate-900 p-3.5 text-center font-extrabold shadow space-y-2">
              <p className="text-sm sm:text-base">{question.prompt}</p>
              {question.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={question.imageUrl}
                  alt="문제 이미지"
                  className="max-h-[24vh] w-auto object-contain rounded-xl mx-auto"
                />
              )}
              {isMulti && (
                <p className="inline-block rounded-full bg-purple-100 px-3 py-0.5 text-xs font-black text-[#46178F]">
                  복수 정답 가능 — 모두 고른 뒤 제출하세요
                </p>
              )}
              {qType === "puzzle" && (
                <p className="inline-block rounded-full bg-purple-100 px-3 py-0.5 text-xs font-black text-[#46178F]">
                  위/아래 버튼으로 올바른 순서대로 정렬하세요
                </p>
              )}
            </div>

            {qType === "short_answer" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!textAnswer.trim()) return;
                  void submitPayload({ textAnswer: textAnswer.trim() });
                }}
                className="flex-1 flex flex-col justify-center gap-4"
              >
                <input
                  type="text"
                  value={textAnswer}
                  disabled={submitting || isTimeUp}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder="정답을 입력하세요"
                  autoFocus
                  className="w-full rounded-2xl bg-white text-slate-900 px-5 py-4 text-center text-lg font-extrabold shadow-xl focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={submitting || isTimeUp || !textAnswer.trim()}
                  className="w-full rounded-2xl bg-[#26890C] py-4 text-lg font-black text-white shadow-xl active:scale-95 disabled:opacity-50 transition cursor-pointer"
                >
                  {submitting ? "제출 중..." : "정답 제출하기"}
                </button>
              </form>
            ) : qType === "puzzle" ? (
              <div className="flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  {puzzleOrder.map((origIdx, pos) => (
                    <div
                      key={origIdx}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white text-slate-900 px-3.5 py-3 shadow-lg"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#46178F] text-xs font-black text-white">
                          {pos + 1}
                        </span>
                        <span className="font-extrabold text-sm truncate">
                          {question.options[origIdx]}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={pos === 0}
                          onClick={() => movePuzzleItem(pos, -1)}
                          className="rounded-xl bg-slate-100 p-2 text-slate-700 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                          aria-label="위로 이동"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pos === puzzleOrder.length - 1}
                          onClick={() => movePuzzleItem(pos, 1)}
                          className="rounded-xl bg-slate-100 p-2 text-slate-700 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                          aria-label="아래로 이동"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={submitting || isTimeUp}
                  onClick={() => void submitPayload({ selectedIndices: puzzleOrder })}
                  className="w-full rounded-2xl bg-[#26890C] py-3.5 text-base font-black text-white shadow-xl active:scale-95 disabled:opacity-50 transition cursor-pointer"
                >
                  {submitting ? "제출 중..." : "순서 제출하기"}
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 grid grid-cols-2 gap-3">
                  {question.options.map((opt, idx) => {
                    const btn =
                      qType === "true_false"
                        ? TF_BUTTONS[idx % TF_BUTTONS.length]
                        : OPTION_BUTTONS[idx % OPTION_BUTTONS.length];
                    const isSelected = selectedIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={submitting || isTimeUp}
                        onClick={() => handleOptionClick(idx)}
                        className={`relative ${btn.bg} rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-xl active:scale-95 disabled:opacity-60 transition cursor-pointer ${
                          isSelected ? "ring-4 ring-white scale-[0.98]" : ""
                        }`}
                      >
                        {isMulti && isSelected && (
                          <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#46178F] shadow">
                            <Check className="h-4 w-4 stroke-[3]" />
                          </span>
                        )}
                        <span className="text-3xl sm:text-4xl font-black">{btn.shape}</span>
                        <span className="text-xs sm:text-sm font-bold line-clamp-2">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {isMulti && (
                  <button
                    type="button"
                    disabled={submitting || isTimeUp || selectedIndices.length === 0}
                    onClick={() => void submitPayload({ selectedIndices })}
                    className="w-full rounded-2xl bg-white py-3.5 text-base font-black text-[#46178F] shadow-xl hover:bg-white/95 disabled:opacity-40 transition cursor-pointer"
                  >
                    {submitting
                      ? "제출 중..."
                      : `제출하기 (${selectedIndices.length}개 선택됨)`}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {room.status === "question" && isAnswered && (
          <div className="flex flex-col items-center justify-center text-center gap-4">
            <Loader2 className="h-12 w-12 animate-spin text-white" />
            <h2 className="text-2xl font-black">제출 완료!</h2>
            <p className="text-sm text-white/80">진행자가 결과를 공개할 때까지 기다려주세요...</p>
          </div>
        )}

        {(room.status === "revealed" ||
          room.status === "leaderboard" ||
          room.status === "finished") && (
          <div className="flex flex-col items-center justify-center text-center gap-4">
            {isPractice ? (
              <>
                <CheckCircle2 className="h-14 w-14 text-amber-300" />
                <div>
                  <h2 className="text-3xl font-black">연습 완료!</h2>
                  <p className="text-sm font-bold text-amber-200 mt-1">
                    연습 문제 (점수 변동 없음)
                  </p>
                </div>
              </>
            ) : (
              <>
                {player.lastCorrect ? (
                  <CheckCircle2 className="h-14 w-14 text-green-400" />
                ) : (
                  <XCircle className="h-14 w-14 text-red-400" />
                )}

                <div>
                  <h2 className="text-3xl font-black">
                    {!hasAnsweredCurrent
                      ? "시간 초과 (미제출)"
                      : player.lastCorrect
                      ? "정답입니다!"
                      : "아쉽네요!"}
                  </h2>
                  <p className="text-lg font-extrabold text-yellow-300 mt-0.5">
                    +{player.lastPoints.toLocaleString()}점
                  </p>
                  {!hasAnsweredCurrent && correctAnswerLabel && (
                    <p className="mt-2 inline-block rounded-xl bg-black/25 px-4 py-1.5 text-xs font-bold text-white/90">
                      정답: {correctAnswerLabel}
                    </p>
                  )}
                </div>
              </>
            )}

            <div className="rounded-2xl bg-white/15 px-8 py-4 backdrop-blur space-y-1.5 flex flex-col items-center">
              <div className="flex items-center gap-2 mb-1">
                <AnimalAvatar id={player.avatar} size={52} className="ring-2 ring-white/40" />
                <StreakFlame streak={player.streak} />
              </div>
              <div className="flex items-center justify-center gap-1.5 text-xs text-white/80">
                <Trophy className="h-4 w-4 text-yellow-300" />
                {room.status === "finished" ? "내 최종 순위" : "현재 내 순위"}
              </div>
              <div className="flex items-center justify-center gap-2">
                <p className="text-3xl font-black">
                  {myRank !== null ? `${myRank}위` : "-"}
                </p>
                <RankDeltaBadge
                  previousRank={player.previousRank}
                  currentRank={myRank}
                />
              </div>
              <p className="text-sm font-bold text-white/80">
                총점: {player.score.toLocaleString()}점
              </p>
            </div>

            {room.status === "finished" && (
              <Link
                href="/play"
                className="mt-2 rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] shadow"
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
        <div className="min-h-[100dvh] bg-[#46178F] text-white flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <PlayerRoomContent />
    </Suspense>
  );
}
