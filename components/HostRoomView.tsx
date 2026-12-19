"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Play,
  SkipForward,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimalAvatar } from "@/components/AnimalAvatar";
import { OlympicPodium } from "@/components/OlympicPodium";
import { RankDeltaBadge } from "@/components/RankDeltaBadge";
import { StreakFlame } from "@/components/StreakFlame";
import { soundEngine } from "@/lib/soundEngine";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const OPTION_STYLES = [
  { bg: "bg-[#E21B3C]", shape: "▲" },
  { bg: "bg-[#1368CE]", shape: "◆" },
  { bg: "bg-[#D89E00]", shape: "●" },
  { bg: "bg-[#26890C]", shape: "■" },
];

const TF_STYLES = [
  { bg: "bg-[#1368CE]", shape: "O" },
  { bg: "bg-[#E21B3C]", shape: "X" },
];

const ROW_HEIGHT = 72;

export function HostRoomView({ roomId }: { roomId: Id<"rooms"> }) {
  const router = useRouter();
  const [timeLeft, setTimeLeft] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(false);
  const [bgmSuspended, setBgmSuspended] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.75);
  const [animateRankSlide, setAnimateRankSlide] = useState(false);

  const lastAutoRevealedQuestionRef = useRef<string | null>(null);
  const lastCheeredQuestionRef = useRef<string | null>(null);
  const lastBeepRef = useRef<number | null>(null);
  const prevPlayerCountRef = useRef<number>(0);

  const updateRoomState = useMutation(api.quiz.updateRoomState);
  const deleteRoom = useMutation(api.quiz.deleteRoom);
  const hostView = useQuery(api.quiz.getHostView, { roomId });

  const roomStatusRef = useRef<string | null>(null);
  const timeLeftRef = useRef<number>(0);

  // Subscribe to Web Audio state & unlock on user interaction until running
  useEffect(() => {
    const unsub = soundEngine.subscribe((s) => {
      setBgmMuted(s.muted);
      setBgmSuspended(s.suspended);
      setBgmVolume(s.volume);
    });
    const unlock = () => {
      if (soundEngine.isSuspended()) {
        soundEngine.unlockAndSync(
          roomStatusRef.current,
          timeLeftRef.current <= 5 && timeLeftRef.current > 0
        );
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      unsub();
      soundEngine.stopBgm();
    };
  }, []);

  // Countdown timer synced to questionStartedAt + auto-reveal on timeout
  useEffect(() => {
    if (!hostView || hostView.room.status !== "question" || !hostView.currentQuestion) {
      return;
    }
    const qId = hostView.currentQuestion._id;
    const startedAt = hostView.room.questionStartedAt ?? Date.now();
    const limitSec = hostView.currentQuestion.timeLimitSec;
    const limitMs = limitSec * 1000;
    let timeoutRevealTimer: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      const elapsedMs = Date.now() - startedAt;
      const remaining = Math.max(0, Math.ceil((limitMs - elapsedMs) / 1000));
      setTimeLeft(remaining);

      if (elapsedMs >= limitMs && lastAutoRevealedQuestionRef.current !== qId) {
        lastAutoRevealedQuestionRef.current = qId;
        timeoutRevealTimer = setTimeout(() => {
          void updateRoomState({ roomId, status: "revealed" });
        }, 500);
      }
    };

    tick();
    const timer = setInterval(tick, 200);
    return () => {
      clearInterval(timer);
      if (timeoutRevealTimer) clearTimeout(timeoutRevealTimer);
    };
  }, [hostView, roomId, updateRoomState]);

  // BGM lifecycle
  const roomStatus = hostView?.room.status ?? null;
  useEffect(() => {
    roomStatusRef.current = roomStatus;
    timeLeftRef.current = timeLeft;
    if (roomStatus === "lobby") {
      soundEngine.startLobbyBgm();
    } else if (roomStatus === "question") {
      soundEngine.startQuizBgm(timeLeft <= 5 && timeLeft > 0);
    } else {
      soundEngine.stopBgm();
    }
  }, [roomStatus, timeLeft]);

  // Countdown beep at 3, 2, 1
  useEffect(() => {
    if (roomStatus === "question" && timeLeft > 0 && timeLeft <= 3 && lastBeepRef.current !== timeLeft) {
      lastBeepRef.current = timeLeft;
      soundEngine.playSfx("countdownBeep");
    }
  }, [roomStatus, timeLeft]);

  // Player join SFX
  const currentPlayerCount = hostView?.playerCount ?? 0;
  useEffect(() => {
    if (roomStatus === "lobby" && currentPlayerCount > prevPlayerCountRef.current) {
      soundEngine.playSfx("playerJoin");
    }
    prevPlayerCountRef.current = currentPlayerCount;
  }, [roomStatus, currentPlayerCount]);

  // Auto-reveal when all participants have answered (OCC-safe: Host-only effect)
  const currentQuestionId = hostView?.currentQuestion?._id ?? null;
  const currentAnswerCount = hostView?.answerCount ?? 0;
  useEffect(() => {
    if (
      roomStatus === "question" &&
      currentQuestionId &&
      currentPlayerCount > 0 &&
      currentAnswerCount >= currentPlayerCount &&
      lastAutoRevealedQuestionRef.current !== currentQuestionId
    ) {
      lastAutoRevealedQuestionRef.current = currentQuestionId;
      const timer = setTimeout(() => {
        void updateRoomState({ roomId, status: "revealed" });
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [roomStatus, currentQuestionId, currentPlayerCount, currentAnswerCount, roomId, updateRoomState]);

  // Play crowd cheer + applause + fanfare once per question when revealed
  useEffect(() => {
    if (
      roomStatus === "revealed" &&
      currentQuestionId &&
      lastCheeredQuestionRef.current !== currentQuestionId
    ) {
      lastCheeredQuestionRef.current = currentQuestionId;
      soundEngine.playRevealCheer();
    }
  }, [roomStatus, currentQuestionId]);

  // Trigger smooth rank sliding 250ms after entering intermediate leaderboard
  useEffect(() => {
    if (roomStatus !== "leaderboard") {
      setAnimateRankSlide(false);
      return;
    }
    setAnimateRankSlide(false);
    const t = setTimeout(() => setAnimateRankSlide(true), 250);
    return () => clearTimeout(t);
  }, [roomStatus, hostView?.room.currentQuestionIndex]);

  if (hostView === undefined) {
    return (
      <div className="min-h-[100dvh] bg-[#46178F] text-white flex items-center justify-center font-bold">
        방 정보를 불러오는 중...
      </div>
    );
  }

  if (hostView === null) {
    return (
      <div className="min-h-[100dvh] bg-[#46178F] text-white flex flex-col items-center justify-center gap-4">
        <p className="text-xl font-black">방을 찾을 수 없습니다.</p>
        <Link href="/admin" className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F]">
          관리자 콘솔로 돌아가기
        </Link>
      </div>
    );
  }

  const {
    room,
    questions: roomQuestions,
    currentQuestion,
    playerCount,
    leaderboard,
    answerCount,
    correctCount,
    distribution,
    recentTextAnswers,
  } = hostView;
  const isLastQuestion = room.currentQuestionIndex >= roomQuestions.length - 1;
  const qType = currentQuestion?.questionType ?? "single";
  const isPracticeQuestion = (currentQuestion?.points ?? 500) === 0;

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/play?code=${room.code}`
      : `/play?code=${room.code}`;

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const correctIndices =
    currentQuestion?.correctIndices && currentQuestion.correctIndices.length > 0
      ? currentQuestion.correctIndices
      : currentQuestion?.correctIndex !== undefined
      ? [currentQuestion.correctIndex]
      : [];

  const topTen = leaderboard.slice(0, 10);

  return (
    <div className="min-h-[100dvh] bg-[#46178F] text-white flex flex-col">
      <header className="border-b border-white/15 bg-black/25 px-4 py-2.5 shrink-0">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-white/85 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">관리자 콘솔</span>
          </Link>

          <div className="text-center">
            <span className="text-[10px] uppercase tracking-wider text-white/70">방 코드</span>
            <p className="text-xl font-black tracking-widest leading-tight">{room.code}</p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-1">
              <button
                type="button"
                onClick={() => {
                  const active = room.status === "question" ? "quiz" : "lobby";
                  soundEngine.toggleBgm(active, timeLeft <= 5 && timeLeft > 0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                  bgmMuted || bgmSuspended
                    ? "bg-amber-400 text-slate-900 animate-pulse"
                    : "bg-[#26890C] text-white"
                }`}
              >
                {bgmMuted || bgmSuspended ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>BGM 켜기 (클릭)</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>BGM 재생 중</span>
                  </>
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={bgmMuted ? 0 : bgmVolume}
                onChange={(e) => {
                  void soundEngine.resume();
                  const val = Number(e.target.value);
                  soundEngine.setVolume(val);
                  if (val > 0 && bgmMuted) soundEngine.setMuted(false);
                }}
                className="hidden sm:block w-16 accent-white cursor-pointer"
                aria-label="BGM 볼륨"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlockAndSync(room.status, timeLeft <= 5 && timeLeft > 0);
                void soundEngine.resume().then(() => soundEngine.playRevealCheer());
              }}
              className="hidden sm:inline-flex items-center gap-1 rounded-full bg-yellow-400/20 border border-yellow-300/40 px-2.5 py-1.5 text-xs font-black text-yellow-200 hover:bg-yellow-400/30 transition cursor-pointer"
              title="소리 테스트 (환호성/팡파레)"
            >
              소리 테스트
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm("이 방을 종료하고 모든 기록을 삭제할까요?")) return;
                await deleteRoom({ roomId });
                router.push("/admin");
              }}
              className="inline-flex items-center gap-1 rounded-full bg-red-500/85 px-3 py-1.5 text-xs font-black text-white hover:bg-red-500 transition cursor-pointer"
              title="방 종료 & 삭제"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">방 종료 &amp; 삭제</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex-1 w-full max-w-6xl px-4 py-4 sm:py-6 flex flex-col justify-center">
        {room.status === "lobby" && (
          <div className="flex flex-col items-center justify-center text-center gap-6">
            <div className="rounded-3xl bg-white text-slate-900 p-6 sm:px-10 sm:py-7 shadow-2xl flex flex-col sm:flex-row items-center gap-6">
              <div className="text-center sm:text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">참가자 입장 코드</p>
                <p className="text-5xl font-black tracking-widest text-[#46178F] mt-1">{room.code}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-green-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedLink ? "초대 링크 복사됨" : "초대 링크 복사"}
                  </button>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-2 bg-white">
                <QRCodeSVG value={inviteUrl} size={120} />
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-xl font-extrabold">{room.title}</h2>
              <p className="text-base font-bold text-white/90 flex items-center justify-center gap-2">
                <Users className="h-5 w-5" />
                실시간 입장 인원:{" "}
                <span className="text-2xl font-black text-yellow-300">{playerCount}명</span>
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 max-w-4xl max-h-48 overflow-y-auto">
              {leaderboard.map((p) => (
                <span
                  key={p._id}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 pl-2 pr-3 py-1.5 text-sm font-extrabold backdrop-blur"
                >
                  <AnimalAvatar id={p.avatar} size={28} />
                  {p.nickname}
                  <StreakFlame streak={p.streak} />
                  {!p.hasScoredPlay && p.score === 0 && (
                    <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[10px] font-black text-amber-200">
                      연습
                    </span>
                  )}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.unlockAndSync("question", false);
                void updateRoomState({
                  roomId: room._id,
                  status: "question",
                  currentQuestionIndex: 0,
                });
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#26890C] px-10 py-4 text-lg font-black shadow-xl hover:brightness-110 transition cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              게임 시작
            </button>
          </div>
        )}

        {room.status === "question" && currentQuestion && (
          <div className="flex flex-col justify-center gap-5 w-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-xl bg-black/25 px-4 py-2 text-sm font-bold">
                  문제 {room.currentQuestionIndex + 1} / {roomQuestions.length}
                </span>
                {isPracticeQuestion && (
                  <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-slate-900 shadow">
                    연습 문제 (점수 미반영)
                  </span>
                )}
                {qType === "multi" && (
                  <span className="rounded-full bg-yellow-300 px-3 py-1 text-xs font-black text-slate-900">
                    복수 정답
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 rounded-full bg-white text-[#46178F] px-5 py-2 font-black text-2xl shadow">
                <Clock className="h-5 w-5" />
                {timeLeft}s
              </div>
              <div className="rounded-xl bg-black/25 px-4 py-2 text-sm font-bold">
                응답: {answerCount} / {playerCount}
              </div>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-6 sm:p-8 text-center shadow-2xl space-y-4">
              <h2 className="text-2xl sm:text-4xl font-black leading-snug">{currentQuestion.prompt}</h2>
              {currentQuestion.resolvedImageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={currentQuestion.resolvedImageUrl}
                  alt="문제 이미지"
                  className="max-h-[38vh] w-auto object-contain rounded-2xl mx-auto"
                />
              )}
            </div>

            {qType === "short_answer" ? (
              <div className="rounded-2xl bg-black/25 p-8 text-center">
                <p className="text-xl font-extrabold">참가자들이 단답형 정답을 입력하고 있습니다...</p>
              </div>
            ) : qType === "puzzle" ? (
              <div className="rounded-2xl bg-black/25 p-8 text-center space-y-2">
                <p className="text-xl font-extrabold">참가자들이 순서를 맞추고 있습니다...</p>
                <p className="text-sm text-white/75">({currentQuestion.options.length}개 항목 정렬 문제)</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {currentQuestion.options.map((opt, idx) => {
                  const style =
                    qType === "true_false"
                      ? TF_STYLES[idx % TF_STYLES.length]
                      : OPTION_STYLES[idx % OPTION_STYLES.length];
                  return (
                    <div key={idx} className={`${style.bg} rounded-2xl p-6 flex items-center gap-4 shadow-lg`}>
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-black/20 text-2xl font-black">
                        {style.shape}
                      </span>
                      <span className="text-xl font-extrabold">{opt}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => updateRoomState({ roomId: room._id, status: "revealed" })}
                className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] shadow hover:bg-white/90 cursor-pointer"
              >
                현재 문제 결과 및 랭킹 보기
              </button>
            </div>
          </div>
        )}

        {room.status === "revealed" && currentQuestion && (
          <div className="flex flex-col justify-center gap-6 w-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-2xl font-black flex items-center gap-2">
                  <BarChart3 className="h-7 w-7 text-yellow-300" />
                  문제 결과 ({answerCount}명 응답 · 정답 {correctCount}명)
                </h2>
                {isPracticeQuestion && (
                  <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-slate-900">
                    연습 문제 (점수 미반영)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  updateRoomState({
                    roomId: room._id,
                    status: isLastQuestion ? "finished" : "leaderboard",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-black text-[#46178F] shadow hover:bg-white/90 cursor-pointer"
              >
                {isLastQuestion ? "최종 시상대(Top 3) 보기" : "실시간 랭킹 보기"}
                <SkipForward className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-6 sm:p-8 shadow-2xl">
              <p className="text-xl sm:text-2xl font-black mb-6 text-center">{currentQuestion.prompt}</p>

              {qType === "short_answer" ? (
                <div className="space-y-4 text-center">
                  <div className="inline-block rounded-2xl bg-green-100 px-6 py-3 text-lg font-black text-green-800">
                    인정 정답: {(currentQuestion.acceptedAnswers ?? []).join(", ")}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {recentTextAnswers.map((a, idx) => (
                      <span
                        key={idx}
                        className={`rounded-xl px-3.5 py-2 text-sm font-bold ${
                          a.isCorrect ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {a.nickname}: {a.text}
                      </span>
                    ))}
                  </div>
                </div>
              ) : qType === "puzzle" ? (
                <div className="max-w-lg mx-auto space-y-3">
                  <p className="text-sm font-bold text-slate-500 text-center mb-2">정답 순서</p>
                  {currentQuestion.options.map((opt, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3 rounded-xl bg-green-50 border border-green-200 px-5 py-3.5 text-lg font-bold"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#26890C] text-sm font-black text-white">
                        {idx + 1}
                      </span>
                      <span>{opt}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {currentQuestion.options.map((opt, idx) => {
                    const count = distribution[idx] ?? 0;
                    const totalSelections = distribution.reduce((a, b) => a + b, 0);
                    const denom = Math.max(answerCount, totalSelections > 0 ? totalSelections : 0);
                    const pct = denom > 0 ? Math.round((count / denom) * 100) : 0;
                    const isCorrect = correctIndices.includes(idx);
                    const style =
                      qType === "true_false"
                        ? TF_STYLES[idx % TF_STYLES.length]
                        : OPTION_STYLES[idx % OPTION_STYLES.length];
                    return (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex justify-between text-base sm:text-lg font-extrabold">
                          <span className="flex items-center gap-2.5">
                            <span className={`inline-block w-7 text-center rounded text-white ${style.bg}`}>
                              {style.shape}
                            </span>
                            {opt}
                            {isCorrect && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-0.5 text-xs font-black text-green-700">
                                <CheckCircle2 className="h-4 w-4" />
                                정답
                              </span>
                            )}
                          </span>
                          <span>
                            {count}표 ({pct}%)
                          </span>
                        </div>
                        <div className="h-7 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full ${style.bg} transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {room.status === "leaderboard" && (
          <div className="flex flex-col items-center justify-center gap-6 w-full">
            <div className="text-center">
              <Trophy className="h-12 w-12 text-yellow-300 mx-auto mb-1" />
              <h2 className="text-3xl sm:text-4xl font-black">중간 랭킹</h2>
            </div>

            <div
              className="relative w-full max-w-2xl"
              style={{ height: `${Math.max(1, topTen.length) * ROW_HEIGHT}px` }}
            >
              {topTen.map((p, idx) => {
                const startIdx =
                  p.previousRank && p.previousRank <= topTen.length ? p.previousRank - 1 : idx;
                const activeIdx = animateRankSlide ? idx : startIdx;
                return (
                  <div
                    key={p._id}
                    style={{
                      transform: `translateY(${activeIdx * ROW_HEIGHT}px)`,
                      height: `${ROW_HEIGHT - 10}px`,
                    }}
                    className="absolute inset-x-0 top-0 transition-transform duration-700 ease-in-out flex items-center justify-between rounded-2xl bg-white text-slate-900 px-5 shadow-xl"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#46178F] text-base font-black text-white">
                        {idx + 1}
                      </span>
                      <AnimalAvatar id={p.avatar} size={36} />
                      <span className="text-lg font-extrabold">{p.nickname}</span>
                      <StreakFlame streak={p.streak} />
                      <RankDeltaBadge
                        previousRank={p.previousRank}
                        currentRank={p.currentRank ?? idx + 1}
                      />
                      {!p.hasScoredPlay && p.score === 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                          연습
                        </span>
                      )}
                    </div>
                    <span className="text-xl font-black text-[#46178F]">
                      {p.score.toLocaleString()}점
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.unlockAndSync("question", false);
                void updateRoomState({
                  roomId: room._id,
                  status: "question",
                  currentQuestionIndex: room.currentQuestionIndex + 1,
                });
              }}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#26890C] px-8 py-4 text-lg font-black shadow-xl hover:brightness-110 transition cursor-pointer"
            >
              다음 문제로 넘어가기
              <SkipForward className="h-5 w-5" />
            </button>
          </div>
        )}

        {room.status === "finished" && (
          <div className="flex flex-col items-center justify-center gap-6 w-full">
            <OlympicPodium leaderboard={leaderboard} />
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-3.5 text-base font-black text-[#46178F] shadow-xl hover:bg-white/90 transition"
            >
              관리자 콘솔로 돌아가기
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
