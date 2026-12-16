"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Play,
  Plus,
  SkipForward,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

const OPTION_STYLES = [
  { bg: "bg-[#E21B3C]", shape: "▲" },
  { bg: "bg-[#1368CE]", shape: "◆" },
  { bg: "bg-[#D89E00]", shape: "●" },
  { bg: "bg-[#26890C]", shape: "■" },
];

interface DraftQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
}

const createEmptyQuestion = (): DraftQuestion => ({
  prompt: "",
  options: ["", "", "", ""],
  correctIndex: 0,
  timeLimitSec: 20,
});

function HostDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomIdParam = searchParams.get("roomId") as Id<"rooms"> | null;

  // Quiz builder state
  const [title, setTitle] = useState("실시간 상식 퀴즈");
  const [questions, setQuestions] = useState<DraftQuestion[]>([createEmptyQuestion()]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);

  const createRoom = useMutation(api.quiz.createRoom);
  const updateRoomState = useMutation(api.quiz.updateRoomState);

  const hostView = useQuery(
    api.quiz.getHostView,
    roomIdParam ? { roomId: roomIdParam } : "skip"
  );

  // Synced countdown timer for Host
  useEffect(() => {
    if (!hostView || hostView.room.status !== "question" || !hostView.currentQuestion) {
      return;
    }
    const startedAt = hostView.room.questionStartedAt ?? Date.now();
    const limitSec = hostView.currentQuestion.timeLimitSec;

    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setTimeLeft(Math.max(0, Math.ceil(limitSec - elapsed)));
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [hostView]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!title.trim()) {
      setError("퀴즈 제목을 입력해주세요.");
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setError(`${i + 1}번 문제의 질문을 입력해주세요.`);
        return;
      }
      if (q.options.some((opt) => !opt.trim())) {
        setError(`${i + 1}번 문제의 4개 보기를 모두 입력해주세요.`);
        return;
      }
    }

    setCreating(true);
    try {
      const res = await createRoom({ title: title.trim(), questions });
      router.push(`/host?roomId=${res.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "방 생성 중 오류가 발생했습니다.");
    } finally {
      setCreating(false);
    }
  };

  // Builder View when no roomId is active
  if (!roomIdParam) {
    return (
      <div className="min-h-screen bg-slate-100 text-slate-900">
        <header className="bg-[#46178F] text-white shadow">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
            <h1 className="text-lg font-black">Kahoot! Convex 진행자(Host) 대시보드</h1>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
              300~1,000명 대규모 최적화
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 py-8">
          <form onSubmit={handleCreateRoom} className="space-y-6">
            {error && (
              <div className="rounded-xl bg-red-100 border border-red-300 px-4 py-3 text-sm font-bold text-red-700">
                {error}
              </div>
            )}

            <div className="rounded-2xl bg-white p-6 shadow-sm">
              <label className="block text-sm font-bold text-slate-700 mb-2">퀴즈 제목</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base font-semibold focus:border-[#46178F] focus:outline-none"
              />
            </div>

            {questions.map((q, qIdx) => (
              <div key={qIdx} className="rounded-2xl bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[#46178F] px-3 py-1 text-xs font-extrabold text-white">
                    문제 {qIdx + 1}
                  </span>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                      className="inline-flex items-center gap-1 text-xs font-bold text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                      삭제
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={q.prompt}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, i) => (i === qIdx ? { ...item, prompt: e.target.value } : item))
                    )
                  }
                  placeholder="질문을 입력하세요"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 font-semibold focus:border-[#46178F] focus:outline-none"
                />

                <div className="w-44">
                  <label className="block text-xs font-bold text-slate-500 mb-1">제한 시간</label>
                  <select
                    value={q.timeLimitSec}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, timeLimitSec: Number(e.target.value) } : item
                        )
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value={10}>10초</option>
                    <option value={20}>20초</option>
                    <option value={30}>30초</option>
                    <option value={60}>60초</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctIndex === optIdx;
                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center gap-2 rounded-xl border-2 p-2.5 ${
                          isCorrect ? "border-[#26890C] bg-green-50" : "border-slate-200"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, correctIndex: optIdx } : item
                              )
                            )
                          }
                          className={`shrink-0 rounded-lg p-1.5 cursor-pointer ${
                            isCorrect ? "bg-[#26890C] text-white" : "bg-slate-200 text-slate-500"
                          }`}
                          title="정답으로 지정"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((item, i) => {
                                if (i !== qIdx) return item;
                                const nextOpts = [...item.options];
                                nextOpts[optIdx] = e.target.value;
                                return { ...item, options: nextOpts };
                              })
                            )
                          }
                          placeholder={`보기 ${optIdx + 1}`}
                          className="w-full bg-transparent text-sm font-semibold focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion()])}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-[#46178F] px-5 py-3 text-sm font-bold text-[#46178F] hover:bg-purple-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                문제 추가
              </button>

              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-xl bg-[#26890C] px-7 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                {creating ? "방 생성 중..." : "방 생성 및 6자리 코드 발급"}
              </button>
            </div>
          </form>
        </main>
      </div>
    );
  }

  if (hostView === undefined) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
        방 정보를 불러오는 중...
      </div>
    );
  }

  if (hostView === null) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex flex-col items-center justify-center gap-4">
        <p className="text-xl font-black">방을 찾을 수 없습니다.</p>
        <button
          onClick={() => router.push("/host")}
          className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] cursor-pointer"
        >
          새 방 만들기
        </button>
      </div>
    );
  }

  const { room, questions: roomQuestions, currentQuestion, playerCount, leaderboard, answerCount, distribution } =
    hostView;
  const isLastQuestion = room.currentQuestionIndex >= roomQuestions.length - 1;

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="border-b border-white/15 bg-black/20 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-sm font-extrabold">{room.title}</span>
          <div className="text-center">
            <span className="text-xs uppercase tracking-wider text-white/70">방 코드</span>
            <p className="text-xl font-black tracking-widest">{room.code}</p>
          </div>
          <button
            onClick={() => router.push("/host")}
            className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25 cursor-pointer"
          >
            새 방 만들기
          </button>
        </div>
      </header>

      <main className="mx-auto flex-1 w-full max-w-5xl px-4 py-8 flex flex-col">
        {room.status === "lobby" && (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <div className="rounded-3xl bg-white text-slate-900 px-10 py-7 shadow-2xl mb-8">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">참가자 입장 코드</p>
              <p className="text-5xl font-black tracking-widest text-[#46178F] mt-1">{room.code}</p>
              <p className="text-xs text-slate-500 mt-2">참가자는 / 또는 /play 에서 위 코드를 입력하세요</p>
            </div>

            <p className="text-base font-bold text-white/90 mb-4 flex items-center gap-2">
              <Users className="h-5 w-5" />
              실시간 입장 인원: <span className="text-2xl font-black text-yellow-300">{playerCount}명</span>
            </p>

            <div className="flex flex-wrap justify-center gap-2.5 max-w-3xl max-h-60 overflow-y-auto mb-8">
              {leaderboard.map((p) => (
                <span
                  key={p._id}
                  className="rounded-xl bg-white/15 px-4 py-2 text-sm font-extrabold backdrop-blur"
                >
                  {p.nickname}
                </span>
              ))}
            </div>

            <button
              onClick={() =>
                updateRoomState({
                  roomId: room._id,
                  status: "question",
                  currentQuestionIndex: 0,
                })
              }
              className="inline-flex items-center gap-2 rounded-2xl bg-[#26890C] px-10 py-4 text-lg font-black shadow-xl hover:brightness-110 transition cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              게임 시작
            </button>
          </div>
        )}

        {room.status === "question" && currentQuestion && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-black/25 px-4 py-2 text-sm font-bold">
                문제 {room.currentQuestionIndex + 1} / {roomQuestions.length}
              </span>
              <div className="flex items-center gap-2 rounded-full bg-white text-[#46178F] px-5 py-2 font-black text-xl shadow">
                <Clock className="h-5 w-5" />
                {timeLeft}s
              </div>
              <div className="rounded-xl bg-black/25 px-4 py-2 text-sm font-bold">
                응답: {answerCount} / {playerCount}
              </div>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-8 text-center shadow-2xl">
              <h2 className="text-2xl sm:text-3xl font-black">{currentQuestion.prompt}</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {currentQuestion.options.map((opt, idx) => {
                const style = OPTION_STYLES[idx % OPTION_STYLES.length];
                return (
                  <div key={idx} className={`${style.bg} rounded-2xl p-6 flex items-center gap-4 shadow-lg`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 text-xl font-black">
                      {style.shape}
                    </span>
                    <span className="text-lg font-extrabold">{opt}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => updateRoomState({ roomId: room._id, status: "revealed" })}
                className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] shadow hover:bg-white/90 cursor-pointer"
              >
                현재 문제 결과 및 랭킹 보기
              </button>
            </div>
          </div>
        )}

        {room.status === "revealed" && currentQuestion && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black flex items-center gap-2">
                <BarChart3 className="h-6 w-6 text-yellow-300" />
                문제 결과 ({answerCount}명 응답)
              </h2>
              <button
                onClick={() =>
                  updateRoomState({
                    roomId: room._id,
                    status: isLastQuestion ? "finished" : "leaderboard",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-black text-[#46178F] shadow hover:bg-white/90 cursor-pointer"
              >
                {isLastQuestion ? "최종 시상대(Top 3) 보기" : "실시간 랭킹 보기"}
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-6 shadow-xl">
              <p className="text-lg font-extrabold mb-6 text-center">{currentQuestion.prompt}</p>
              <div className="space-y-3">
                {currentQuestion.options.map((opt, idx) => {
                  const count = distribution[idx] ?? 0;
                  const pct = answerCount > 0 ? Math.round((count / answerCount) * 100) : 0;
                  const isCorrect = idx === currentQuestion.correctIndex;
                  const style = OPTION_STYLES[idx % OPTION_STYLES.length];
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-sm font-bold">
                        <span className="flex items-center gap-2">
                          <span className={`inline-block w-6 text-center rounded text-white ${style.bg}`}>
                            {style.shape}
                          </span>
                          {opt}
                          {isCorrect && (
                            <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                              정답
                            </span>
                          )}
                        </span>
                        <span>
                          {count}명 ({pct}%)
                        </span>
                      </div>
                      <div className="h-5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full ${style.bg} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {(room.status === "leaderboard" || room.status === "finished") && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <div className="text-center">
              <Trophy className="h-12 w-12 text-yellow-300 mx-auto mb-2" />
              <h2 className="text-3xl font-black">
                {room.status === "finished" ? "최종 시상대 (Top 3)" : "중간 랭킹"}
              </h2>
            </div>

            {room.status === "finished" && leaderboard.length > 0 && (
              <div className="flex items-end justify-center gap-4 my-2">
                {leaderboard[1] && (
                  <div className="flex flex-col items-center">
                    <span className="text-sm font-extrabold mb-1">{leaderboard[1].nickname}</span>
                    <div className="w-24 h-24 rounded-t-2xl bg-slate-300 text-slate-900 flex flex-col items-center justify-center font-black shadow-lg">
                      <span className="text-xl">🥈 2위</span>
                      <span className="text-xs">{leaderboard[1].score.toLocaleString()}</span>
                    </div>
                  </div>
                )}
                {leaderboard[0] && (
                  <div className="flex flex-col items-center">
                    <span className="text-base font-black text-yellow-300 mb-1">
                      {leaderboard[0].nickname}
                    </span>
                    <div className="w-28 h-32 rounded-t-2xl bg-yellow-400 text-slate-900 flex flex-col items-center justify-center font-black shadow-xl">
                      <span className="text-2xl">🥇 1위</span>
                      <span className="text-sm">{leaderboard[0].score.toLocaleString()}</span>
                    </div>
                  </div>
                )}
                {leaderboard[2] && (
                  <div className="flex flex-col items-center">
                    <span className="text-sm font-extrabold mb-1">{leaderboard[2].nickname}</span>
                    <div className="w-24 h-16 rounded-t-2xl bg-amber-700 text-white flex flex-col items-center justify-center font-black shadow-lg">
                      <span className="text-lg">🥉 3위</span>
                      <span className="text-xs">{leaderboard[2].score.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="w-full max-w-lg space-y-2.5">
              {leaderboard.slice(0, 10).map((p, idx) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between rounded-2xl bg-white text-slate-900 px-5 py-3.5 shadow-lg"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#46178F] text-sm font-black text-white">
                      {idx + 1}
                    </span>
                    <span className="font-extrabold">{p.nickname}</span>
                  </div>
                  <span className="text-lg font-black text-[#46178F]">
                    {p.score.toLocaleString()}점
                  </span>
                </div>
              ))}
            </div>

            {room.status === "leaderboard" && (
              <button
                onClick={() =>
                  updateRoomState({
                    roomId: room._id,
                    status: "question",
                    currentQuestionIndex: room.currentQuestionIndex + 1,
                  })
                }
                className="inline-flex items-center gap-2 rounded-2xl bg-[#26890C] px-8 py-4 text-base font-black shadow-xl hover:brightness-110 transition cursor-pointer"
              >
                다음 문제로 넘어가기
                <SkipForward className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function HostPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <HostDashboardInner />
    </Suspense>
  );
}
