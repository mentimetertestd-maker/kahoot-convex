"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import {
  Check,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  KeyRound,
  Pencil,
  Play,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AdminGuard, ADMIN_KEY } from "@/components/AdminGuard";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

type QuestionType = "single" | "multi" | "true_false" | "short_answer" | "puzzle";

interface DraftQuestion {
  prompt: string;
  options: string[];
  questionType: QuestionType;
  correctIndices: number[];
  acceptedAnswersText: string;
  imageStorageId?: Id<"_storage">;
  imageUrl?: string;
  previewUrl?: string;
  timeLimitSec: number;
  points: number;
}

const createEmptyQuestion = (): DraftQuestion => ({
  prompt: "",
  options: ["", "", "", ""],
  questionType: "single",
  correctIndices: [0],
  acceptedAnswersText: "",
  imageUrl: "",
  previewUrl: "",
  timeLimitSec: 20,
  points: 500,
});

const TIME_OPTIONS = [5, 10, 15, 20, 30];
const POINT_OPTIONS = [0, 100, 200, 300, 400, 500];

function AdminConsoleContent() {
  const router = useRouter();
  const quizzes = useQuery(api.quiz.listQuizzes, {});
  const activeRooms = useQuery(api.quiz.listActiveRooms, {});

  const createQuiz = useMutation(api.quiz.createQuiz);
  const updateQuiz = useMutation(api.quiz.updateQuiz);
  const deleteQuiz = useMutation(api.quiz.deleteQuiz);
  const seedSamples = useMutation(api.quiz.seedSampleQuizzes);
  const createRoomFromQuiz = useMutation(api.quiz.createRoomFromQuiz);
  const closeRoom = useMutation(api.quiz.closeRoom);
  const deleteRoom = useMutation(api.quiz.deleteRoom);
  const deleteAllClosedRooms = useMutation(api.quiz.deleteAllClosedOrOldRooms);
  const generateUploadUrl = useMutation(api.quiz.generateUploadUrl);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [roomFilter, setRoomFilter] = useState<"all" | "active" | "finished">("all");

  const [copiedLink, setCopiedLink] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<Id<"quizzes"> | null>(null);
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>([createEmptyQuestion()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCopyAdminLink = async () => {
    const url = `${window.location.origin}/admin?key=${encodeURIComponent(ADMIN_KEY)}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const openNewQuizEditor = () => {
    setEditingQuizId(null);
    setTitle("");
    setQuestions([createEmptyQuestion()]);
    setError("");
    setEditorOpen(true);
  };

  const openEditQuizEditor = (quiz: NonNullable<typeof quizzes>[number]) => {
    setEditingQuizId(quiz._id);
    setTitle(quiz.title);
    setQuestions(
      quiz.questions.map((q) => ({
        prompt: q.prompt,
        options:
          q.questionType === "true_false"
            ? ["O / 참", "X / 거짓"]
            : q.questionType === "short_answer"
            ? []
            : [...q.options],
        questionType: q.questionType,
        correctIndices: [...q.correctIndices],
        acceptedAnswersText: (q.acceptedAnswers ?? []).join(", "),
        imageStorageId: q.imageStorageId,
        imageUrl: q.imageUrl || "",
        previewUrl: q.resolvedImageUrl || q.imageUrl || "",
        timeLimitSec: q.timeLimitSec,
        points: q.points ?? 500,
      }))
    );
    setError("");
    setEditorOpen(true);
  };

  const changeQuestionType = (qIdx: number, nextType: QuestionType) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (nextType === "true_false") {
          return {
            ...q,
            questionType: nextType,
            options: ["O / 참", "X / 거짓"],
            correctIndices: [0],
          };
        }
        if (nextType === "short_answer") {
          return {
            ...q,
            questionType: nextType,
            options: [],
            correctIndices: [],
          };
        }
        if (nextType === "puzzle") {
          const base = q.options.length >= 3 ? q.options.slice(0, 4) : ["", "", ""];
          return {
            ...q,
            questionType: nextType,
            options: base,
            correctIndices: base.map((_, idx) => idx),
          };
        }
        const four =
          q.options.length === 4
            ? q.options
            : [q.options[0] || "", q.options[1] || "", q.options[2] || "", q.options[3] || ""];
        return {
          ...q,
          questionType: nextType,
          options: four,
          correctIndices:
            nextType === "single" ? [q.correctIndices[0] ?? 0] : q.correctIndices.length > 0 ? q.correctIndices : [0],
        };
      })
    );
  };

  const toggleCorrectIndex = (qIdx: number, optIdx: number) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (q.questionType === "single" || q.questionType === "true_false") {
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

  const handleFileUpload = async (qIdx: number, file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploadingIdx(qIdx);
    try {
      const uploadUrl = await generateUploadUrl({});
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) throw new Error("이미지 업로드에 실패했습니다.");
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      const localPreview = URL.createObjectURL(file);
      setQuestions((prev) =>
        prev.map((item, i) =>
          i === qIdx
            ? { ...item, imageStorageId: storageId, imageUrl: "", previewUrl: localPreview }
            : item
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "이미지 업로드 중 오류가 발생했습니다.");
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!title.trim()) {
      setError("퀴즈 제목을 입력해주세요.");
      return;
    }

    const formatted = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setError(`${i + 1}번 문제의 질문을 입력해주세요.`);
        return;
      }

      if (q.questionType === "short_answer") {
        const accepted = q.acceptedAnswersText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (accepted.length === 0) {
          setError(`${i + 1}번 단답형 문제의 허용 정답을 최소 1개 이상 입력해주세요.`);
          return;
        }
        formatted.push({
          prompt: q.prompt.trim(),
          options: [],
          questionType: q.questionType,
          correctIndices: [],
          acceptedAnswers: accepted,
          imageStorageId: q.imageStorageId,
          imageUrl: q.imageUrl?.trim() || undefined,
          timeLimitSec: q.timeLimitSec,
          points: q.points,
        });
      } else if (q.questionType === "puzzle") {
        const cleanOpts = q.options.map((o) => o.trim()).filter(Boolean);
        if (cleanOpts.length < 3 || cleanOpts.length > 4) {
          setError(`${i + 1}번 순서 맞추기 문제는 3~4개 보기를 모두 입력해주세요.`);
          return;
        }
        formatted.push({
          prompt: q.prompt.trim(),
          options: cleanOpts,
          questionType: q.questionType,
          correctIndices: cleanOpts.map((_, idx) => idx),
          acceptedAnswers: [],
          imageStorageId: q.imageStorageId,
          imageUrl: q.imageUrl?.trim() || undefined,
          timeLimitSec: q.timeLimitSec,
          points: q.points,
        });
      } else {
        if (q.options.some((o) => !o.trim())) {
          setError(`${i + 1}번 문제의 모든 보기를 입력해주세요.`);
          return;
        }
        if (q.correctIndices.length === 0) {
          setError(`${i + 1}번 문제의 정답을 최소 1개 이상 선택해주세요.`);
          return;
        }
        formatted.push({
          prompt: q.prompt.trim(),
          options: q.options,
          questionType: q.questionType,
          correctIndices: q.correctIndices,
          acceptedAnswers: [],
          imageStorageId: q.imageStorageId,
          imageUrl: q.imageUrl?.trim() || undefined,
          timeLimitSec: q.timeLimitSec,
          points: q.points,
        });
      }
    }

    setSaving(true);
    try {
      if (editingQuizId) {
        await updateQuiz({ quizId: editingQuizId, title: title.trim(), questions: formatted });
      } else {
        await createQuiz({ title: title.trim(), questions: formatted });
      }
      setEditorOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenRoom = async (quizId: Id<"quizzes">) => {
    const res = await createRoomFromQuiz({ quizId });
    router.push(`/host/${res.code}`);
  };

  const handleExportJson = (quiz: NonNullable<typeof quizzes>[number]) => {
    const payload = {
      title: quiz.title,
      questions: quiz.questions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${quiz.title.replace(/\s+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        title?: string;
        questions?: Array<{
          prompt: string;
          options?: string[];
          questionType?: QuestionType;
          correctIndex?: number;
          correctIndices?: number[];
          acceptedAnswers?: string[];
          timeLimitSec?: number;
          points?: number;
        }>;
      };
      if (!parsed.title || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        alert("올바른 퀴즈 JSON 형식이 아닙니다.");
        return;
      }
      await createQuiz({
        title: parsed.title,
        questions: parsed.questions.map((q) => ({
          prompt: q.prompt,
          options: q.options ?? [],
          questionType: q.questionType ?? "single",
          correctIndices:
            q.correctIndices && q.correctIndices.length > 0
              ? q.correctIndices
              : [q.correctIndex ?? 0],
          acceptedAnswers: q.acceptedAnswers ?? [],
          timeLimitSec: q.timeLimitSec ?? 20,
          points: q.points ?? 500,
        })),
      });
    } catch {
      alert("JSON 파일을 읽는 중 오류가 발생했습니다.");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-[#46178F] text-white">
      <header className="border-b border-white/15 bg-black/20">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#46178F] font-black text-xl shadow">
              K!
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">Kahoot! Convex 관리자 콘솔</h1>
              <p className="text-xs text-white/75">5종 문제 유형 · 카훗 공식 점수 · 대규모 동시 접속</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyAdminLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/30 cursor-pointer"
            >
              {copiedLink ? <Check className="h-4 w-4 text-green-300" /> : <KeyRound className="h-4 w-4" />}
              {copiedLink ? "링크 복사됨" : "관리자 전용 링크 복사"}
            </button>
            <button
              type="button"
              onClick={() => seedSamples({})}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-yellow-300" />
              샘플 퀴즈 불러오기
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              JSON 가져오기
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={openNewQuizEditor}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#26890C] px-4 py-2 text-sm font-bold shadow-lg hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              새 퀴즈 만들기
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 space-y-10">
        {activeRooms && activeRooms.length > 0 && (() => {
          const activeCount = activeRooms.filter((r) => r.status !== "finished").length;
          const finishedCount = activeRooms.filter((r) => r.status === "finished").length;
          const filteredRooms = activeRooms.filter((r) => {
            if (roomFilter === "active") return r.status !== "finished";
            if (roomFilter === "finished") return r.status === "finished";
            return true;
          });

          const getStatusBadge = (st: string) => {
            if (st === "lobby") {
              return (
                <span className="rounded-full bg-sky-400/25 px-2.5 py-0.5 text-[11px] font-black text-sky-200">
                  대기 중
                </span>
              );
            }
            if (st === "finished") {
              return (
                <span className="rounded-full bg-slate-400/25 px-2.5 py-0.5 text-[11px] font-black text-slate-200">
                  종료됨
                </span>
              );
            }
            return (
              <span className="rounded-full bg-green-400/25 px-2.5 py-0.5 text-[11px] font-black text-green-200">
                진행 중
              </span>
            );
          };

          return (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-extrabold flex items-center gap-2">
                    <Radio className="h-5 w-5 text-green-400 animate-pulse" />
                    방 관리 ({activeCount}개 진행 중 / {finishedCount}개 종료됨)
                  </h2>
                  <div className="flex items-center gap-1 rounded-xl bg-black/25 p-1 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setRoomFilter("all")}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                        roomFilter === "all" ? "bg-white text-[#46178F]" : "text-white/75"
                      }`}
                    >
                      전체
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomFilter("active")}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                        roomFilter === "active" ? "bg-white text-[#46178F]" : "text-white/75"
                      }`}
                    >
                      진행 중
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomFilter("finished")}
                      className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                        roomFilter === "finished" ? "bg-white text-[#46178F]" : "text-white/75"
                      }`}
                    >
                      종료됨
                    </button>
                  </div>
                </div>

                {finishedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`종료된 방 ${finishedCount}개를 모두 완전 삭제할까요?`)) {
                        void deleteAllClosedRooms({});
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/85 px-3.5 py-2 text-xs font-black text-white hover:bg-red-500 shadow cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    종료된 방 모두 삭제 ({finishedCount})
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRooms.map((r) => {
                  const createdLabel = new Date(r.createdAt).toLocaleString("ko-KR", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  return (
                    <div
                      key={r._id}
                      className="rounded-2xl bg-white/15 p-4 backdrop-blur flex flex-col justify-between gap-3 border border-white/10"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-yellow-300 tracking-wider">
                            PIN: {r.code}
                          </span>
                          {getStatusBadge(r.status)}
                        </div>
                        <p className="text-sm font-extrabold truncate">{r.title}</p>
                        <p className="text-xs text-white/75">
                          인원 {r.playerCount}명 · {createdLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => router.push(`/host/${r.code}`)}
                          className="flex-1 rounded-xl bg-white px-2.5 py-2 text-xs font-black text-[#46178F] hover:bg-white/90 cursor-pointer"
                        >
                          진행자 화면 열기
                        </button>
                        {r.status !== "finished" && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`방(${r.code})을 종료할까요?`)) {
                                void closeRoom({ roomId: r._id });
                              }
                            }}
                            className="rounded-xl bg-amber-400 px-2.5 py-2 text-xs font-black text-slate-900 hover:bg-amber-300 cursor-pointer"
                          >
                            방 종료
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`방(${r.code})과 모든 응답 기록을 완전 삭제할까요?`)) {
                              void deleteRoom({ roomId: r._id });
                            }
                          }}
                          className="rounded-xl bg-red-500/90 px-2.5 py-2 text-xs font-black text-white hover:bg-red-500 cursor-pointer"
                          title="방 삭제"
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}

        <section className="space-y-4">
          <h2 className="text-2xl font-extrabold flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-yellow-300" />
            저장된 퀴즈 목록
          </h2>

          {quizzes === undefined ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-40 animate-pulse rounded-2xl bg-white/10" />
              ))}
            </div>
          ) : quizzes.length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-white/10 p-10 text-center space-y-4">
              <p className="text-lg font-bold">아직 저장된 퀴즈가 없습니다.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => seedSamples({})}
                  className="rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-[#46178F] cursor-pointer"
                >
                  샘플 퀴즈 2종 불러오기
                </button>
                <button
                  type="button"
                  onClick={openNewQuizEditor}
                  className="rounded-xl bg-[#26890C] px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer"
                >
                  + 새 퀴즈 만들기
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {quizzes.map((quiz) => (
                <div
                  key={quiz._id}
                  className="flex flex-col justify-between rounded-2xl bg-white text-slate-900 p-5 shadow-xl"
                >
                  <div>
                    <span className="inline-block rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-[#46178F]">
                      {quiz.questions.length}문제
                    </span>
                    <h3 className="mt-3 text-lg font-extrabold line-clamp-2">{quiz.title}</h3>
                  </div>

                  <div className="mt-6 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenRoom(quiz._id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#46178F] px-3 py-2.5 text-sm font-bold text-white hover:bg-[#381272] transition cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      방 열기
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditQuizEditor(quiz)}
                      className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      title="수정"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportJson(quiz)}
                      className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      title="JSON 내보내기"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`"${quiz.title}" 퀴즈를 삭제하시겠습니까?`)) {
                          deleteQuiz({ quizId: quiz._id });
                        }
                      }}
                      className="rounded-xl border border-red-200 p-2.5 text-red-600 hover:bg-red-50 cursor-pointer"
                      title="삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {editorOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4 flex items-start justify-center">
          <div className="my-8 w-full max-w-3xl rounded-3xl bg-slate-100 text-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black">
                {editingQuizId ? "퀴즈 수정하기" : "새 퀴즈 만들기"}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuiz} className="space-y-5">
              {error && (
                <div className="rounded-xl bg-red-100 border border-red-300 px-4 py-3 text-sm font-bold text-red-700">
                  {error}
                </div>
              )}

              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <label className="block text-xs font-bold text-slate-500 mb-1.5">퀴즈 제목</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="퀴즈 제목을 입력하세요"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 font-bold focus:border-[#46178F] focus:outline-none"
                />
              </div>

              {questions.map((q, qIdx) => (
                <div key={qIdx} className="rounded-2xl bg-white p-4 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#46178F] px-3 py-1 text-xs font-extrabold text-white">
                        문제 {qIdx + 1}
                      </span>
                      {q.points === 0 && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-black text-amber-800">
                          연습 문제
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={qIdx === 0}
                        onClick={() =>
                          setQuestions((prev) => {
                            if (qIdx === 0) return prev;
                            const next = [...prev];
                            [next[qIdx - 1], next[qIdx]] = [next[qIdx], next[qIdx - 1]];
                            return next;
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-black text-slate-700 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                        title="위로 이동"
                        aria-label="위로 이동"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={qIdx === questions.length - 1}
                        onClick={() =>
                          setQuestions((prev) => {
                            if (qIdx >= prev.length - 1) return prev;
                            const next = [...prev];
                            [next[qIdx], next[qIdx + 1]] = [next[qIdx + 1], next[qIdx]];
                            return next;
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-black text-slate-700 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                        title="아래로 이동"
                        aria-label="아래로 이동"
                      >
                        ↓
                      </button>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                          }
                          className="ml-1 text-xs font-bold text-red-600 cursor-pointer"
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={q.prompt}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === qIdx ? { ...item, prompt: e.target.value } : item
                        )
                      )
                    }
                    placeholder="질문을 입력하세요"
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 font-semibold"
                  />

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-500">
                      사진 / GIF 첨부 (선택 · Convex Storage 업로드 또는 URL)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={q.imageUrl || ""}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item, i) =>
                              i === qIdx
                                ? {
                                    ...item,
                                    imageUrl: e.target.value,
                                    imageStorageId: undefined,
                                    previewUrl: e.target.value,
                                  }
                                : item
                            )
                          )
                        }
                        placeholder="이미지 또는 GIF URL 붙여넣기 (https://...)"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                        <ImageIcon className="h-4 w-4" />
                        {uploadingIdx === qIdx ? "업로드 중..." : "파일 업로드 (사진/GIF)"}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingIdx === qIdx}
                          onChange={(e) => {
                            void handleFileUpload(qIdx, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {(q.previewUrl || q.imageUrl) && (
                      <div className="relative inline-block mt-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={q.previewUrl || q.imageUrl}
                          alt="미리보기"
                          className="max-h-36 rounded-xl border border-slate-200 object-contain"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx
                                  ? {
                                      ...item,
                                      imageStorageId: undefined,
                                      imageUrl: "",
                                      previewUrl: "",
                                    }
                                  : item
                              )
                            )
                          }
                          className="absolute -top-2 -right-2 rounded-full bg-red-600 p-1 text-white shadow cursor-pointer"
                          title="이미지 삭제"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">문제 유형</label>
                      <select
                        value={q.questionType}
                        onChange={(e) => changeQuestionType(qIdx, e.target.value as QuestionType)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                      >
                        <option value="single">단일 선택 (4지선다)</option>
                        <option value="multi">중복 선택 (복수 정답)</option>
                        <option value="true_false">OX 퀴즈</option>
                        <option value="short_answer">단답형 (직접 입력)</option>
                        <option value="puzzle">순서 맞추기 (3~4개)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">제한 시간</label>
                      <select
                        value={q.timeLimitSec}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item, i) =>
                              i === qIdx
                                ? { ...item, timeLimitSec: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                      >
                        {TIME_OPTIONS.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}초
                          </option>
                        ))}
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
                        {POINT_OPTIONS.map((pt) => (
                          <option key={pt} value={pt}>
                            {pt === 0 ? "0점 (연습 문제)" : `${pt}점`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {q.questionType === "short_answer" ? (
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">
                        허용 정답 (쉼표 , 또는 줄바꿈으로 복수 정답 등록 · 대소문자 무시)
                      </label>
                      <textarea
                        rows={2}
                        value={q.acceptedAnswersText}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item, i) =>
                              i === qIdx
                                ? { ...item, acceptedAnswersText: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="예: 서울, Seoul, seoul"
                        className="w-full rounded-xl border-2 border-[#26890C] bg-green-50 px-3 py-2 text-sm font-bold focus:outline-none"
                      />
                    </div>
                  ) : q.questionType === "puzzle" ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-500">
                          정답 순서대로 입력하세요 (1번 → 마지막 순으로 정렬 시 정답)
                        </label>
                        {q.options.length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx ? { ...item, options: [...item.options, ""] } : item
                                )
                              )
                            }
                            className="text-xs font-bold text-[#46178F] cursor-pointer"
                          >
                            + 항목 추가
                          </button>
                        )}
                      </div>
                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#46178F] text-xs font-black text-white">
                              {optIdx + 1}
                            </span>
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
                              placeholder={`${optIdx + 1}번째 순서 항목`}
                              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                            />
                            {q.options.length > 3 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuestions((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx
                                        ? {
                                            ...item,
                                            options: item.options.filter((_, k) => k !== optIdx),
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="text-xs font-bold text-red-500 cursor-pointer"
                              >
                                삭제
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = q.correctIndices.includes(optIdx);
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2 rounded-xl border-2 p-2 ${
                              isCorrect ? "border-[#26890C] bg-green-50" : "border-slate-200"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleCorrectIndex(qIdx, optIdx)}
                              className={`shrink-0 rounded-lg p-1.5 cursor-pointer ${
                                isCorrect ? "bg-[#26890C] text-white" : "bg-slate-200 text-slate-500"
                              }`}
                              title="정답 선택"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                            {q.questionType === "true_false" ? (
                              <span className="text-sm font-black px-2">{opt}</span>
                            ) : (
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
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion()])}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-dashed border-[#46178F] px-4 py-2.5 text-sm font-bold text-[#46178F] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  문제 추가
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#26890C] px-6 py-2.5 text-sm font-extrabold text-white shadow cursor-pointer disabled:opacity-50"
                >
                  {saving ? "저장 중..." : editingQuizId ? "수정 저장" : "퀴즈 저장"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <AdminGuard>
      <AdminConsoleContent />
    </AdminGuard>
  );
}
