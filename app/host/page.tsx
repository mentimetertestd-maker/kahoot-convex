"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useMutation } from "convex/react";
import { ArrowLeft, CheckCircle2, Play, Plus, Trash2 } from "lucide-react";
import { AdminGuard } from "@/components/AdminGuard";
import { HostRoomView } from "@/components/HostRoomView";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

interface DraftQuestion {
  prompt: string;
  options: string[];
  questionType: "single" | "multi";
  correctIndices: number[];
  timeLimitSec: number;
  points: number;
}

const createEmptyQuestion = (): DraftQuestion => ({
  prompt: "",
  options: ["", "", "", ""],
  questionType: "single",
  correctIndices: [0],
  timeLimitSec: 20,
  points: 500,
});

function HostDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomIdParam = searchParams.get("roomId") as Id<"rooms"> | null;

  const [title, setTitle] = useState("실시간 상식 퀴즈");
  const [questions, setQuestions] = useState<DraftQuestion[]>([createEmptyQuestion()]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const createRoom = useMutation(api.quiz.createRoom);

  if (roomIdParam) {
    return <HostRoomView roomId={roomIdParam} />;
  }

  const toggleCorrectIndex = (qIdx: number, optIdx: number) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (q.questionType === "single") {
          return { ...q, correctIndices: [optIdx] };
        }
        const exists = q.correctIndices.includes(optIdx);
        const next = exists
          ? q.correctIndices.filter((idx) => idx !== optIdx)
          : [...q.correctIndices, optIdx].sort((a, b) => a - b);
        return { ...q, correctIndices: next.length > 0 ? next : [optIdx] };
      })
    );
  };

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
      router.push(`/host/${res.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "방 생성 중 오류가 발생했습니다.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-[#46178F] text-white shadow">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-bold hover:opacity-80">
            <ArrowLeft className="h-4 w-4" />
            관리자 콘솔
          </Link>
          <h1 className="text-lg font-black">빠른 방 만들기 (Host)</h1>
          <div className="w-20" />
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

              <div className="grid grid-cols-3 gap-3 max-w-lg">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">선택 방식</label>
                  <select
                    value={q.questionType}
                    onChange={(e) => {
                      const nextType = e.target.value as "single" | "multi";
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx
                            ? {
                                ...item,
                                questionType: nextType,
                                correctIndices:
                                  nextType === "single"
                                    ? [item.correctIndices[0] ?? 0]
                                    : item.correctIndices,
                              }
                            : item
                        )
                      );
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value="single">단일 선택</option>
                    <option value="multi">중복 선택 (복수 정답)</option>
                  </select>
                </div>
                <div>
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
                    <option value={5}>5초</option>
                    <option value={10}>10초</option>
                    <option value={15}>15초</option>
                    <option value={20}>20초</option>
                    <option value={30}>30초</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">배점</label>
                  <select
                    value={q.points}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, points: Number(e.target.value) } : item
                        )
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value={0}>0점 (연습)</option>
                    <option value={100}>100점</option>
                    <option value={200}>200점</option>
                    <option value={300}>300점</option>
                    <option value={400}>400점</option>
                    <option value={500}>500점</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {q.options.map((opt, optIdx) => {
                  const isCorrect = q.correctIndices.includes(optIdx);
                  return (
                    <div
                      key={optIdx}
                      className={`flex items-center gap-2 rounded-xl border-2 p-2.5 ${
                        isCorrect ? "border-[#26890C] bg-green-50" : "border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCorrectIndex(qIdx, optIdx)}
                        className={`shrink-0 rounded-lg p-1.5 cursor-pointer ${
                          isCorrect ? "bg-[#26890C] text-white" : "bg-slate-200 text-slate-500"
                        }`}
                        title="정답 지정"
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

export default function HostPage() {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
            로딩 중...
          </div>
        }
      >
        <HostDashboardInner />
      </Suspense>
    </AdminGuard>
  );
}
