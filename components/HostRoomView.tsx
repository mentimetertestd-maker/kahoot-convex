"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
  Trophy,
  Users,
} from "lucide-react";
import { RankDeltaBadge } from "@/components/RankDeltaBadge";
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

export function HostRoomView({ roomId }: { roomId: Id<"rooms"> }) {
  const [timeLeft, setTimeLeft] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const updateRoomState = useMutation(api.quiz.updateRoomState);
  const hostView = useQuery(api.quiz.getHostView, { roomId });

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

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="border-b border-white/15 bg-black/20 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-white/85 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            관리자 콘솔
          </Link>
          <div className="text-center">
            <span className="text-xs uppercase tracking-wider text-white/70">방 코드</span>
            <p className="text-xl font-black tracking-widest">{room.code}</p>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold truncate max-w-[160px]">
            {room.title}
          </span>
        </div>
      </header>

      <main className="mx-auto flex-1 w-full max-w-5xl px-4 py-8 flex flex-col">
        {room.status === "lobby" && (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <div className="rounded-3xl bg-white text-slate-900 p-6 sm:px-10 sm:py-7 shadow-2xl mb-8 flex flex-col sm:flex-row items-center gap-6">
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
                <QRCodeSVG value={inviteUrl} size={116} />
              </div>
            </div>

            <p className="text-base font-bold text-white/90 mb-4 flex items-center gap-2">
              <Users className="h-5 w-5" />
              실시간 입장 인원:{" "}
              <span className="text-2xl font-black text-yellow-300">{playerCount}명</span>
            </p>

            <div className="flex flex-wrap justify-center gap-2.5 max-w-3xl max-h-60 overflow-y-auto mb-8">
              {leaderboard.map((p) => (
                <span
                  key={p._id}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-extrabold backdrop-blur"
                >
                  {p.nickname}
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

            {qType === "short_answer" ? (
              <div className="rounded-2xl bg-black/25 p-8 text-center">
                <p className="text-lg font-extrabold">참가자들이 단답형 정답을 입력하고 있습니다...</p>
              </div>
            ) : qType === "puzzle" ? (
              <div className="rounded-2xl bg-black/25 p-8 text-center space-y-2">
                <p className="text-lg font-extrabold">참가자들이 순서를 맞추고 있습니다...</p>
                <p className="text-sm text-white/75">
                  ({currentQuestion.options.length}개 항목 정렬 문제)
                </p>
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
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 text-xl font-black">
                        {style.shape}
                      </span>
                      <span className="text-lg font-extrabold">{opt}</span>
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
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black flex items-center gap-2">
                  <BarChart3 className="h-6 w-6 text-yellow-300" />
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
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-black text-[#46178F] shadow hover:bg-white/90 cursor-pointer"
              >
                {isLastQuestion ? "최종 시상대(Top 3) 보기" : "실시간 랭킹 보기"}
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-6 shadow-xl">
              <p className="text-lg font-extrabold mb-6 text-center">{currentQuestion.prompt}</p>

              {qType === "short_answer" ? (
                <div className="space-y-4 text-center">
                  <div className="inline-block rounded-2xl bg-green-100 px-6 py-3 text-base font-black text-green-800">
                    인정 정답: {(currentQuestion.acceptedAnswers ?? []).join(", ")}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {recentTextAnswers.map((a, idx) => (
                      <span
                        key={idx}
                        className={`rounded-xl px-3 py-1.5 text-sm font-bold ${
                          a.isCorrect ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {a.nickname}: {a.text}
                      </span>
                    ))}
                  </div>
                </div>
              ) : qType === "puzzle" ? (
                <div className="max-w-md mx-auto space-y-2.5">
                  <p className="text-xs font-bold text-slate-500 text-center mb-2">정답 순서</p>
                  {currentQuestion.options.map((opt, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3 rounded-xl bg-green-50 border border-green-200 px-4 py-3 font-bold"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#26890C] text-xs font-black text-white">
                        {idx + 1}
                      </span>
                      <span>{opt}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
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
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-sm font-bold">
                          <span className="flex items-center gap-2">
                            <span className={`inline-block w-6 text-center rounded text-white ${style.bg}`}>
                              {style.shape}
                            </span>
                            {opt}
                            {isCorrect && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-black text-green-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                정답
                              </span>
                            )}
                          </span>
                          <span>
                            {count}표 ({pct}%)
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
              )}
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
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#46178F] text-sm font-black text-white">
                      {idx + 1}
                    </span>
                    <span className="font-extrabold">{p.nickname}</span>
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
                  <span className="text-lg font-black text-[#46178F]">
                    {p.score.toLocaleString()}점
                  </span>
                </div>
              ))}
            </div>

            {room.status === "leaderboard" ? (
              <button
                type="button"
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
            ) : (
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-4 text-base font-black text-[#46178F] shadow-xl hover:bg-white/90 transition"
              >
                관리자 콘솔로 돌아가기
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
