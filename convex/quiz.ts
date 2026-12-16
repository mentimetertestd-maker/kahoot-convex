import { v } from "convex/values";
import { mutation, query, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";

const quizQuestionInput = v.object({
  prompt: v.string(),
  options: v.array(v.string()),
  questionType: v.optional(v.union(v.literal("single"), v.literal("multi"))),
  correctIndex: v.optional(v.number()),
  correctIndices: v.optional(v.array(v.number())),
  timeLimitSec: v.number(),
});

function normalizeQuestion(q: {
  prompt: string;
  options: string[];
  questionType?: "single" | "multi";
  correctIndex?: number;
  correctIndices?: number[];
  timeLimitSec: number;
}) {
  const questionType = q.questionType ?? "single";
  const rawIndices =
    q.correctIndices && q.correctIndices.length > 0
      ? q.correctIndices
      : [q.correctIndex ?? 0];
  const uniqueSorted = Array.from(new Set(rawIndices)).sort((a, b) => a - b);
  return {
    prompt: q.prompt,
    options: q.options,
    questionType,
    correctIndices: questionType === "single" ? [uniqueSorted[0] ?? 0] : uniqueSorted,
    timeLimitSec: q.timeLimitSec,
  };
}

async function generateUniqueCode(ctx: MutationCtx): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const candidate = Math.floor(100000 + Math.random() * 900000).toString();
    const existing = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", candidate))
      .first();
    if (!existing) return candidate;
  }
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/* =========================
 * Admin Quiz CRUD & Rooms
 * ========================= */

export const listQuizzes = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("quizzes").withIndex("by_createdAt").order("desc").collect();
  },
});

export const createQuiz = mutation({
  args: {
    title: v.string(),
    questions: v.array(quizQuestionInput),
  },
  handler: async (ctx, args) => {
    if (!args.title.trim()) throw new Error("퀴즈 제목을 입력해주세요.");
    if (args.questions.length === 0) throw new Error("최소 1개 이상의 문제가 필요합니다.");

    const now = Date.now();
    const normalized = args.questions.map(normalizeQuestion);
    const quizId = await ctx.db.insert("quizzes", {
      title: args.title.trim(),
      questions: normalized,
      createdAt: now,
      updatedAt: now,
    });
    return quizId;
  },
});

export const updateQuiz = mutation({
  args: {
    quizId: v.id("quizzes"),
    title: v.string(),
    questions: v.array(quizQuestionInput),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.quizId);
    if (!existing) throw new Error("퀴즈를 찾을 수 없습니다.");
    if (!args.title.trim()) throw new Error("퀴즈 제목을 입력해주세요.");
    if (args.questions.length === 0) throw new Error("최소 1개 이상의 문제가 필요합니다.");

    await ctx.db.patch(args.quizId, {
      title: args.title.trim(),
      questions: args.questions.map(normalizeQuestion),
      updatedAt: Date.now(),
    });
  },
});

export const deleteQuiz = mutation({
  args: { quizId: v.id("quizzes") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.quizId);
  },
});

export const seedSampleQuizzes = mutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const samples = [
      {
        title: "상식 & IT 스피드 퀴즈 (샘플 1)",
        questions: [
          {
            prompt: "HTTP 상태 코드 중 'Too Many Requests'를 의미하는 코드는?",
            options: ["401", "403", "429", "502"],
            questionType: "single" as const,
            correctIndices: [2],
            timeLimitSec: 20,
          },
          {
            prompt: "다음 중 JavaScript 런타임/프레임워크에 해당하는 것을 모두 고르세요. (복수 정답)",
            options: ["Next.js", "PostgreSQL", "Node.js", "Docker"],
            questionType: "multi" as const,
            correctIndices: [0, 2],
            timeLimitSec: 30,
          },
        ],
      },
      {
        title: "한국 상식 & 과학 퀴즈 (샘플 2)",
        questions: [
          {
            prompt: "대한민국의 수도는?",
            options: ["부산", "서울", "대구", "인천"],
            questionType: "single" as const,
            correctIndices: [1],
            timeLimitSec: 10,
          },
          {
            prompt: "태양계에서 암석형 행성(지구형 행성)을 모두 고르세요. (복수 정답)",
            options: ["수성", "목성", "화성", "토성"],
            questionType: "multi" as const,
            correctIndices: [0, 2],
            timeLimitSec: 20,
          },
        ],
      },
    ];

    for (const s of samples) {
      await ctx.db.insert("quizzes", {
        title: s.title,
        questions: s.questions,
        createdAt: now,
        updatedAt: now,
      });
    }
    return samples.length;
  },
});

export const listActiveRooms = query({
  args: {},
  handler: async (ctx) => {
    const rooms = await ctx.db
      .query("rooms")
      .withIndex("by_createdAt")
      .order("desc")
      .take(15);
    return rooms.filter((r) => r.status !== "finished");
  },
});

async function createRoomInternal(
  ctx: MutationCtx,
  title: string,
  questions: ReturnType<typeof normalizeQuestion>[],
  quizId?: Id<"quizzes">
) {
  const code = await generateUniqueCode(ctx);
  const roomId = await ctx.db.insert("rooms", {
    code,
    quizId,
    title,
    status: "lobby",
    currentQuestionIndex: 0,
    createdAt: Date.now(),
  });

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    await ctx.db.insert("questions", {
      roomId,
      orderIndex: i,
      prompt: q.prompt,
      options: q.options,
      questionType: q.questionType,
      correctIndex: q.correctIndices[0] ?? 0,
      correctIndices: q.correctIndices,
      timeLimitSec: q.timeLimitSec,
    });
  }

  return { roomId, code };
}

export const createRoomFromQuiz = mutation({
  args: { quizId: v.id("quizzes") },
  handler: async (ctx, args) => {
    const quiz = await ctx.db.get(args.quizId);
    if (!quiz) throw new Error("퀴즈를 찾을 수 없습니다.");
    return await createRoomInternal(ctx, quiz.title, quiz.questions, quiz._id);
  },
});

/**
 * Direct room creation (backward compatible with /host quick builder).
 */
export const createRoom = mutation({
  args: {
    title: v.string(),
    questions: v.array(quizQuestionInput),
  },
  handler: async (ctx, args) => {
    if (args.questions.length === 0) {
      throw new Error("최소 1개 이상의 문제가 필요합니다.");
    }
    return await createRoomInternal(
      ctx,
      args.title.trim() || "실시간 퀴즈",
      args.questions.map(normalizeQuestion)
    );
  },
});

/* =========================
 * Live Gameplay Functions
 * ========================= */

export const joinRoom = mutation({
  args: {
    code: v.string(),
    nickname: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanCode = args.code.trim();
    const cleanNickname = args.nickname.trim();
    if (!cleanNickname) {
      throw new Error("닉네임을 입력해주세요.");
    }

    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", cleanCode))
      .first();

    if (!room) {
      throw new Error("존재하지 않는 방 코드입니다.");
    }
    if (room.status === "finished") {
      throw new Error("이미 종료된 게임입니다.");
    }

    const playerId = await ctx.db.insert("players", {
      roomId: room._id,
      nickname: cleanNickname,
      score: 0,
      joinedAt: Date.now(),
    });

    return { roomId: room._id, playerId, code: room.code };
  },
});

export const updateRoomState = mutation({
  args: {
    roomId: v.id("rooms"),
    status: v.union(
      v.literal("lobby"),
      v.literal("question"),
      v.literal("revealed"),
      v.literal("leaderboard"),
      v.literal("finished")
    ),
    currentQuestionIndex: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new Error("방을 찾을 수 없습니다.");

    const patch: {
      status: typeof args.status;
      currentQuestionIndex?: number;
      questionStartedAt?: number;
    } = {
      status: args.status,
    };

    if (args.currentQuestionIndex !== undefined) {
      patch.currentQuestionIndex = args.currentQuestionIndex;
    }
    if (args.status === "question") {
      patch.questionStartedAt = Date.now();
    }

    await ctx.db.patch(args.roomId, patch);
  },
});

/**
 * Player submits an answer (supports both single and multi-select).
 * OCC-safe: NEVER patches `rooms`; only inserts into `answers` and patches the single `player` doc.
 */
export const submitAnswer = mutation({
  args: {
    roomId: v.id("rooms"),
    questionId: v.id("questions"),
    playerId: v.id("players"),
    selectedIndex: v.optional(v.number()),
    selectedIndices: v.optional(v.array(v.number())),
    clientResponseTimeMs: v.number(),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new Error("방을 찾을 수 없습니다.");
    if (room.status !== "question") {
      throw new Error("현재 응답 가능한 시간이 아닙니다.");
    }

    const question = await ctx.db.get(args.questionId);
    if (!question || question.roomId !== args.roomId) {
      throw new Error("유효하지 않은 문제입니다.");
    }

    const player = await ctx.db.get(args.playerId);
    if (!player || player.roomId !== args.roomId) {
      throw new Error("유효하지 않은 참가자입니다.");
    }

    // Prevent duplicate submission for the same question
    const existing = await ctx.db
      .query("answers")
      .withIndex("by_player_question", (q) =>
        q.eq("playerId", args.playerId).eq("questionId", args.questionId)
      )
      .first();

    if (existing) {
      return { alreadySubmitted: true, pointsAwarded: existing.pointsAwarded };
    }

    const submittedRaw =
      args.selectedIndices && args.selectedIndices.length > 0
        ? args.selectedIndices
        : args.selectedIndex !== undefined
        ? [args.selectedIndex]
        : [];
    const submittedSorted = Array.from(new Set(submittedRaw)).sort((a, b) => a - b);

    const expectedRaw =
      question.correctIndices && question.correctIndices.length > 0
        ? question.correctIndices
        : [question.correctIndex ?? 0];
    const expectedSorted = Array.from(new Set(expectedRaw)).sort((a, b) => a - b);

    const timeLimitMs = question.timeLimitSec * 1000;
    const isWithinTime =
      args.clientResponseTimeMs >= 0 && args.clientResponseTimeMs <= timeLimitMs + 5000;

    const isExactMatch =
      submittedSorted.length === expectedSorted.length &&
      submittedSorted.every((val, idx) => val === expectedSorted[idx]);

    const isCorrect = isWithinTime && isExactMatch;
    const clampedMs = Math.max(0, Math.min(args.clientResponseTimeMs, timeLimitMs));

    // Base 1,000 points + up to 500 speed bonus points
    const pointsAwarded = isCorrect
      ? Math.round(1000 + 500 * (1 - clampedMs / timeLimitMs))
      : 0;

    await ctx.db.insert("answers", {
      roomId: args.roomId,
      questionId: args.questionId,
      playerId: args.playerId,
      selectedIndex: submittedSorted[0] ?? -1,
      selectedIndices: submittedSorted,
      responseTimeMs: clampedMs,
      pointsAwarded,
      isCorrect,
      createdAt: Date.now(),
    });

    await ctx.db.patch(args.playerId, {
      score: player.score + pointsAwarded,
      lastCorrect: isCorrect,
      lastPoints: pointsAwarded,
    });

    return { alreadySubmitted: false, pointsAwarded };
  },
});

/**
 * Player-only lightweight subscription:
 * Subscribes ONLY to `rooms` state, current `question` 1 doc (without correct answers until revealed),
 * and the player's own 1 doc.
 */
export const getPlayerView = query({
  args: {
    roomId: v.id("rooms"),
    playerId: v.id("players"),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) return null;

    const player = await ctx.db.get(args.playerId);
    if (!player || player.roomId !== args.roomId) return null;

    const currentQuestion = await ctx.db
      .query("questions")
      .withIndex("by_roomId", (q) =>
        q.eq("roomId", args.roomId).eq("orderIndex", room.currentQuestionIndex)
      )
      .first();

    const myAnswer = currentQuestion
      ? await ctx.db
          .query("answers")
          .withIndex("by_player_question", (q) =>
            q.eq("playerId", args.playerId).eq("questionId", currentQuestion._id)
          )
          .first()
      : null;

    const canRevealAnswer =
      room.status === "revealed" || room.status === "leaderboard" || room.status === "finished";

    let myRank: number | null = null;
    if (canRevealAnswer) {
      const higherScorers = await ctx.db
        .query("players")
        .withIndex("by_roomId_score", (q) =>
          q.eq("roomId", args.roomId).gt("score", player.score)
        )
        .collect();
      myRank = higherScorers.length + 1;
    }

    const resolvedCorrectIndices =
      currentQuestion?.correctIndices && currentQuestion.correctIndices.length > 0
        ? currentQuestion.correctIndices
        : currentQuestion?.correctIndex !== undefined
        ? [currentQuestion.correctIndex]
        : [];

    return {
      room: {
        _id: room._id,
        code: room.code,
        title: room.title,
        status: room.status,
        currentQuestionIndex: room.currentQuestionIndex,
        questionStartedAt: room.questionStartedAt ?? null,
      },
      player: {
        _id: player._id,
        nickname: player.nickname,
        score: player.score,
        lastCorrect: player.lastCorrect ?? false,
        lastPoints: player.lastPoints ?? 0,
      },
      question: currentQuestion
        ? {
            _id: currentQuestion._id,
            orderIndex: currentQuestion.orderIndex,
            prompt: currentQuestion.prompt,
            options: currentQuestion.options,
            questionType: currentQuestion.questionType ?? "single",
            timeLimitSec: currentQuestion.timeLimitSec,
            // Anti-cheat: hide correctIndex/correctIndices until revealed
            correctIndex: canRevealAnswer ? resolvedCorrectIndices[0] : undefined,
            correctIndices: canRevealAnswer ? resolvedCorrectIndices : undefined,
          }
        : null,
      hasAnsweredCurrent: Boolean(myAnswer),
      mySelectedIndices:
        myAnswer?.selectedIndices ??
        (myAnswer?.selectedIndex !== undefined ? [myAnswer.selectedIndex] : []),
      myRank,
    };
  },
});

export const getRoomByCode = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", args.code.trim()))
      .first();
  },
});

/**
 * Host-only full dashboard subscription.
 */
export const getHostView = query({
  args: {
    roomId: v.id("rooms"),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) return null;

    const questions = await ctx.db
      .query("questions")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();

    const players = await ctx.db
      .query("players")
      .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
      .collect();

    const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
    const currentQuestion = questions[room.currentQuestionIndex] ?? null;

    let answerCount = 0;
    const distribution = [0, 0, 0, 0];

    if (currentQuestion) {
      const currentAnswers = await ctx.db
        .query("answers")
        .withIndex("by_roomId_questionId", (q) =>
          q.eq("roomId", args.roomId).eq("questionId", currentQuestion._id)
        )
        .collect();

      answerCount = currentAnswers.length;
      for (const ans of currentAnswers) {
        const indices =
          ans.selectedIndices && ans.selectedIndices.length > 0
            ? ans.selectedIndices
            : ans.selectedIndex !== undefined && ans.selectedIndex >= 0
            ? [ans.selectedIndex]
            : [];
        for (const idx of indices) {
          if (idx >= 0 && idx < distribution.length) {
            distribution[idx] += 1;
          }
        }
      }
    }

    return {
      room,
      questions,
      currentQuestion,
      playerCount: players.length,
      leaderboard: sortedPlayers,
      answerCount,
      distribution,
    };
  },
});
