import { v } from "convex/values";
import { mutation, query, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";

const questionTypeValidator = v.union(
  v.literal("single"),
  v.literal("multi"),
  v.literal("true_false"),
  v.literal("short_answer"),
  v.literal("puzzle")
);

export type QuestionType = "single" | "multi" | "true_false" | "short_answer" | "puzzle";

const ANIMAL_IDS = [
  "rabbit",
  "cat",
  "dog",
  "panda",
  "fox",
  "bear",
  "chick",
  "penguin",
  "frog",
  "koala",
  "otter",
  "squirrel",
];

interface NormalizedQuestion {
  prompt: string;
  options: string[];
  questionType: QuestionType;
  correctIndices: number[];
  acceptedAnswers: string[];
  imageStorageId?: Id<"_storage">;
  imageUrl?: string;
  timeLimitSec: number;
  points: number;
}

const quizQuestionInput = v.object({
  prompt: v.string(),
  options: v.array(v.string()),
  questionType: v.optional(questionTypeValidator),
  correctIndex: v.optional(v.number()),
  correctIndices: v.optional(v.array(v.number())),
  acceptedAnswers: v.optional(v.array(v.string())),
  imageStorageId: v.optional(v.id("_storage")),
  imageUrl: v.optional(v.string()),
  timeLimitSec: v.number(),
  points: v.optional(v.number()),
});

function normalizeQuestion(q: {
  prompt: string;
  options: string[];
  questionType?: QuestionType;
  correctIndex?: number;
  correctIndices?: number[];
  acceptedAnswers?: string[];
  imageStorageId?: Id<"_storage">;
  imageUrl?: string;
  timeLimitSec: number;
  points?: number;
}): NormalizedQuestion {
  const questionType: QuestionType = q.questionType ?? "single";
  const points = q.points ?? 500;
  const cleanUrl = q.imageUrl?.trim() || undefined;

  if (questionType === "true_false") {
    const idx = q.correctIndices?.[0] ?? q.correctIndex ?? 0;
    return {
      prompt: q.prompt,
      options: ["O / 참", "X / 거짓"],
      questionType,
      correctIndices: [idx === 1 ? 1 : 0],
      acceptedAnswers: [],
      imageStorageId: q.imageStorageId,
      imageUrl: cleanUrl,
      timeLimitSec: q.timeLimitSec,
      points,
    };
  }

  if (questionType === "short_answer") {
    const accepted = (q.acceptedAnswers ?? [])
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      prompt: q.prompt,
      options: [],
      questionType,
      correctIndices: [],
      acceptedAnswers: accepted,
      imageStorageId: q.imageStorageId,
      imageUrl: cleanUrl,
      timeLimitSec: q.timeLimitSec,
      points,
    };
  }

  if (questionType === "puzzle") {
    const cleanOpts = q.options.map((o) => o.trim()).filter(Boolean);
    return {
      prompt: q.prompt,
      options: cleanOpts,
      questionType,
      correctIndices: cleanOpts.map((_, idx) => idx),
      acceptedAnswers: [],
      imageStorageId: q.imageStorageId,
      imageUrl: cleanUrl,
      timeLimitSec: q.timeLimitSec,
      points,
    };
  }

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
    acceptedAnswers: [],
    imageStorageId: q.imageStorageId,
    imageUrl: cleanUrl,
    timeLimitSec: q.timeLimitSec,
    points,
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
 * File Storage (Images/GIFs)
 * ========================= */

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const getStorageUrl = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});

/* =========================
 * Admin Quiz CRUD & Rooms
 * ========================= */

export const listQuizzes = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("quizzes").withIndex("by_createdAt").order("desc").collect();
    return await Promise.all(
      rows.map(async (quiz) => ({
        ...quiz,
        questions: await Promise.all(
          quiz.questions.map(async (q) => ({
            ...q,
            resolvedImageUrl: q.imageStorageId
              ? (await ctx.storage.getUrl(q.imageStorageId)) ?? q.imageUrl
              : q.imageUrl,
          }))
        ),
      }))
    );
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
    return await ctx.db.insert("quizzes", {
      title: args.title.trim(),
      questions: normalized,
      createdAt: now,
      updatedAt: now,
    });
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
        title: "올인원 5종 유형 체험 퀴즈 (샘플 1)",
        questions: [
          {
            prompt: "[연습] 오늘 기분은 어떠신가요? (0점 연습 문제)",
            options: ["최고예요!", "좋아요", "보통이에요", "화이팅!"],
            questionType: "single" as const,
            correctIndices: [0],
            acceptedAnswers: [],
            timeLimitSec: 10,
            points: 0,
          },
          {
            prompt: "대한민국의 수도는 '서울'이다.",
            options: ["O / 참", "X / 거짓"],
            questionType: "true_false" as const,
            correctIndices: [0],
            acceptedAnswers: [],
            timeLimitSec: 10,
            points: 300,
          },
          {
            prompt: "HTTP 'Too Many Requests' 상태 코드를 직접 입력하세요.",
            options: [],
            questionType: "short_answer" as const,
            correctIndices: [],
            acceptedAnswers: ["429"],
            timeLimitSec: 15,
            points: 400,
          },
          {
            prompt: "웹 요청 처리 순서를 올바르게 나열하세요. (위→아래)",
            options: ["DNS 조회", "TCP 연결", "HTTP 요청 전송", "응답 수신"],
            questionType: "puzzle" as const,
            correctIndices: [0, 1, 2, 3],
            acceptedAnswers: [],
            timeLimitSec: 30,
            points: 500,
          },
        ],
      },
      {
        title: "IT & 상식 스피드 퀴즈 (샘플 2)",
        questions: [
          {
            prompt: "다음 중 JavaScript 생태계 기술을 모두 고르세요.",
            options: ["Next.js", "PostgreSQL", "Node.js", "Docker"],
            questionType: "multi" as const,
            correctIndices: [0, 2],
            acceptedAnswers: [],
            timeLimitSec: 20,
            points: 500,
          },
          {
            prompt: "TypeScript는 실행 시점에 브라우저가 직접 해석한다.",
            options: ["O / 참", "X / 거짓"],
            questionType: "true_false" as const,
            correctIndices: [1],
            acceptedAnswers: [],
            timeLimitSec: 10,
            points: 300,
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
      .take(30);

    return await Promise.all(
      rooms.map(async (room) => {
        const players = await ctx.db
          .query("players")
          .withIndex("by_roomId", (q) => q.eq("roomId", room._id))
          .collect();
        return {
          _id: room._id,
          code: room.code,
          title: room.title,
          status: room.status,
          playerCount: players.length,
          createdAt: room.createdAt,
        };
      })
    );
  },
});

async function deleteRoomCascade(ctx: MutationCtx, roomId: Id<"rooms">) {
  const answers = await ctx.db
    .query("answers")
    .withIndex("by_roomId_questionId", (q) => q.eq("roomId", roomId))
    .collect();
  for (const a of answers) {
    await ctx.db.delete(a._id);
  }

  const questions = await ctx.db
    .query("questions")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .collect();
  for (const q of questions) {
    await ctx.db.delete(q._id);
  }

  const players = await ctx.db
    .query("players")
    .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
    .collect();
  for (const p of players) {
    await ctx.db.delete(p._id);
  }

  const existingRoom = await ctx.db.get(roomId);
  if (existingRoom) {
    await ctx.db.delete(roomId);
  }
}

export const closeRoom = mutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room) return;
    await ctx.db.patch(args.roomId, { status: "finished" });
  },
});

export const deleteRoom = mutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    await deleteRoomCascade(ctx, args.roomId);
  },
});

export const deleteAllClosedOrOldRooms = mutation({
  args: {},
  handler: async (ctx) => {
    const rooms = await ctx.db
      .query("rooms")
      .withIndex("by_createdAt")
      .order("desc")
      .collect();
    let deletedCount = 0;
    for (const room of rooms) {
      if (room.status === "finished") {
        await deleteRoomCascade(ctx, room._id);
        deletedCount += 1;
      }
    }
    return deletedCount;
  },
});

async function createRoomInternal(
  ctx: MutationCtx,
  title: string,
  questions: NormalizedQuestion[],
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
      acceptedAnswers: q.acceptedAnswers,
      imageStorageId: q.imageStorageId,
      imageUrl: q.imageUrl,
      timeLimitSec: q.timeLimitSec,
      points: q.points,
    });
  }

  return { roomId, code };
}

export const createRoomFromQuiz = mutation({
  args: { quizId: v.id("quizzes") },
  handler: async (ctx, args) => {
    const quiz = await ctx.db.get(args.quizId);
    if (!quiz) throw new Error("퀴즈를 찾을 수 없습니다.");
    return await createRoomInternal(
      ctx,
      quiz.title,
      quiz.questions.map(normalizeQuestion),
      quiz._id
    );
  },
});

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
    avatar: v.optional(v.string()),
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

    const pickedAvatar =
      args.avatar && ANIMAL_IDS.includes(args.avatar)
        ? args.avatar
        : ANIMAL_IDS[Math.floor(Math.random() * ANIMAL_IDS.length)];

    const playerId = await ctx.db.insert("players", {
      roomId: room._id,
      nickname: cleanNickname,
      avatar: pickedAvatar,
      score: 0,
      streak: 0,
      hasScoredPlay: false,
      joinedAt: Date.now(),
    });

    return { roomId: room._id, playerId, code: room.code, avatar: pickedAvatar };
  },
});

export const updatePlayerAvatar = mutation({
  args: {
    playerId: v.id("players"),
    avatar: v.string(),
  },
  handler: async (ctx, args) => {
    if (!ANIMAL_IDS.includes(args.avatar)) return;
    await ctx.db.patch(args.playerId, { avatar: args.avatar });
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

    const nextQuestionIndex = args.currentQuestionIndex ?? room.currentQuestionIndex;
    const patch: {
      status: typeof args.status;
      currentQuestionIndex?: number;
      questionStartedAt?: number;
      lastRankedQuestionIndex?: number;
    } = {
      status: args.status,
    };

    if (args.currentQuestionIndex !== undefined) {
      patch.currentQuestionIndex = args.currentQuestionIndex;
    }
    if (args.status === "question") {
      patch.questionStartedAt = Date.now();
    }

    const shouldComputeRanks =
      (args.status === "revealed" || args.status === "leaderboard" || args.status === "finished") &&
      room.lastRankedQuestionIndex !== nextQuestionIndex;

    if (shouldComputeRanks) {
      const players = await ctx.db
        .query("players")
        .withIndex("by_roomId", (q) => q.eq("roomId", args.roomId))
        .collect();

      // Check unanswered players on scored questions to reset their streak to 0
      const currentQ = await ctx.db
        .query("questions")
        .withIndex("by_roomId", (q) =>
          q.eq("roomId", args.roomId).eq("orderIndex", nextQuestionIndex)
        )
        .first();

      let answeredPlayerIds = new Set<Id<"players">>();
      const isScoredQuestion = (currentQ?.points ?? 500) > 0;
      if (currentQ && isScoredQuestion) {
        const answers = await ctx.db
          .query("answers")
          .withIndex("by_roomId_questionId", (q) =>
            q.eq("roomId", args.roomId).eq("questionId", currentQ._id)
          )
          .collect();
        answeredPlayerIds = new Set(answers.map((a) => a.playerId));
      }

      const sorted = [...players].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.joinedAt - b.joinedAt;
      });

      for (let idx = 0; idx < sorted.length; idx++) {
        const p = sorted[idx];
        const newRank = idx + 1;
        const playerPatch: {
          previousRank?: number;
          currentRank: number;
          streak?: number;
          lastCorrect?: boolean;
          lastPoints?: number;
        } = {
          previousRank: p.currentRank,
          currentRank: newRank,
        };
        if (!answeredPlayerIds.has(p._id)) {
          playerPatch.lastCorrect = false;
          playerPatch.lastPoints = 0;
          if (isScoredQuestion) {
            playerPatch.streak = 0;
          }
        }
        await ctx.db.patch(p._id, playerPatch);
      }
      patch.lastRankedQuestionIndex = nextQuestionIndex;
    }

    await ctx.db.patch(args.roomId, patch);
  },
});

/**
 * Player submits an answer (supports single, multi, true_false, short_answer, puzzle).
 * OCC-safe: NEVER patches `rooms` or reads all `answers`; only inserts into `answers` and patches own `player`.
 */
export const submitAnswer = mutation({
  args: {
    roomId: v.id("rooms"),
    questionId: v.id("questions"),
    playerId: v.id("players"),
    selectedIndex: v.optional(v.number()),
    selectedIndices: v.optional(v.array(v.number())),
    textAnswer: v.optional(v.string()),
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

    const existing = await ctx.db
      .query("answers")
      .withIndex("by_player_question", (q) =>
        q.eq("playerId", args.playerId).eq("questionId", args.questionId)
      )
      .first();

    if (existing) {
      return { alreadySubmitted: true, pointsAwarded: existing.pointsAwarded };
    }

    const qType: QuestionType = question.questionType ?? "single";
    const maxPoints = question.points ?? 500;
    const timeLimitMs = question.timeLimitSec * 1000;
    if (args.clientResponseTimeMs < 0 || args.clientResponseTimeMs > timeLimitMs + 1500) {
      throw new Error("제한 시간이 초과되었습니다.");
    }
    const isWithinTime = true;

    let isCorrect = false;
    let storedIndices: number[] = [];

    if (qType === "short_answer") {
      const submittedText = (args.textAnswer ?? "").trim().toLowerCase();
      const accepted = (question.acceptedAnswers ?? []).map((s) => s.trim().toLowerCase());
      isCorrect = isWithinTime && submittedText.length > 0 && accepted.includes(submittedText);
    } else if (qType === "puzzle") {
      const submittedOrder = args.selectedIndices ?? [];
      storedIndices = submittedOrder;
      const expectedLength = question.options.length;
      const orderMatches =
        submittedOrder.length === expectedLength &&
        submittedOrder.every((val, idx) => val === idx);
      isCorrect = isWithinTime && orderMatches;
    } else {
      const submittedRaw =
        args.selectedIndices && args.selectedIndices.length > 0
          ? args.selectedIndices
          : args.selectedIndex !== undefined
          ? [args.selectedIndex]
          : [];
      storedIndices = Array.from(new Set(submittedRaw)).sort((a, b) => a - b);

      const expectedRaw =
        question.correctIndices && question.correctIndices.length > 0
          ? question.correctIndices
          : [question.correctIndex ?? 0];
      const expectedSorted = Array.from(new Set(expectedRaw)).sort((a, b) => a - b);

      const exactMatch =
        storedIndices.length === expectedSorted.length &&
        storedIndices.every((val, idx) => val === expectedSorted[idx]);
      isCorrect = isWithinTime && exactMatch;
    }

    const clampedMs = Math.min(Math.max(args.clientResponseTimeMs, 0), timeLimitMs);

    let pointsAwarded = 0;
    if (isCorrect && maxPoints > 0) {
      pointsAwarded =
        clampedMs <= 500
          ? maxPoints
          : Math.round((1 - clampedMs / timeLimitMs / 2) * maxPoints);
    }

    await ctx.db.insert("answers", {
      roomId: args.roomId,
      questionId: args.questionId,
      playerId: args.playerId,
      selectedIndex: storedIndices[0] ?? -1,
      selectedIndices: storedIndices,
      textAnswer: args.textAnswer?.trim(),
      responseTimeMs: clampedMs,
      pointsAwarded,
      isCorrect,
      createdAt: Date.now(),
    });

    const nextStreak =
      maxPoints === 0
        ? player.streak ?? 0
        : isCorrect
        ? (player.streak ?? 0) + 1
        : 0;

    await ctx.db.patch(args.playerId, {
      score: player.score + pointsAwarded,
      streak: nextStreak,
      lastCorrect: isCorrect,
      lastPoints: pointsAwarded,
      hasScoredPlay: Boolean(player.hasScoredPlay || maxPoints > 0),
    });

    return { alreadySubmitted: false, pointsAwarded };
  },
});

/**
 * Player-only lightweight subscription.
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

    let myRank: number | null = player.currentRank ?? null;
    if (canRevealAnswer && myRank === null) {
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

    const resolvedImageUrl = currentQuestion?.imageStorageId
      ? (await ctx.storage.getUrl(currentQuestion.imageStorageId)) ?? currentQuestion.imageUrl
      : currentQuestion?.imageUrl;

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
        avatar: player.avatar ?? "rabbit",
        score: player.score,
        streak: player.streak ?? 0,
        lastCorrect: player.lastCorrect ?? false,
        lastPoints: player.lastPoints ?? 0,
        previousRank: player.previousRank ?? null,
        currentRank: myRank,
        hasScoredPlay: Boolean(player.hasScoredPlay),
      },
      question: currentQuestion
        ? {
            _id: currentQuestion._id,
            orderIndex: currentQuestion.orderIndex,
            prompt: currentQuestion.prompt,
            options: currentQuestion.options,
            questionType: currentQuestion.questionType ?? "single",
            imageUrl: resolvedImageUrl ?? null,
            timeLimitSec: currentQuestion.timeLimitSec,
            points: currentQuestion.points ?? 500,
            correctIndex: canRevealAnswer ? resolvedCorrectIndices[0] : undefined,
            correctIndices: canRevealAnswer ? resolvedCorrectIndices : undefined,
            acceptedAnswers: canRevealAnswer ? currentQuestion.acceptedAnswers : undefined,
          }
        : null,
      hasAnsweredCurrent: Boolean(myAnswer),
      mySelectedIndices:
        myAnswer?.selectedIndices ??
        (myAnswer?.selectedIndex !== undefined ? [myAnswer.selectedIndex] : []),
      myTextAnswer: myAnswer?.textAnswer ?? null,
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

    const sortedPlayers = [...players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.joinedAt - b.joinedAt;
    });
    const rawCurrentQuestion = questions[room.currentQuestionIndex] ?? null;
    const resolvedImageUrl = rawCurrentQuestion?.imageStorageId
      ? (await ctx.storage.getUrl(rawCurrentQuestion.imageStorageId)) ?? rawCurrentQuestion.imageUrl
      : rawCurrentQuestion?.imageUrl;

    const currentQuestion = rawCurrentQuestion
      ? { ...rawCurrentQuestion, resolvedImageUrl: resolvedImageUrl ?? null }
      : null;

    let answerCount = 0;
    const distribution = [0, 0, 0, 0];
    let correctCount = 0;
    const recentTextAnswers: Array<{ nickname: string; text: string; isCorrect: boolean }> = [];

    if (currentQuestion) {
      const currentAnswers = await ctx.db
        .query("answers")
        .withIndex("by_roomId_questionId", (q) =>
          q.eq("roomId", args.roomId).eq("questionId", currentQuestion._id)
        )
        .collect();

      const playerMap = new Map(players.map((p) => [p._id, p.nickname]));
      answerCount = currentAnswers.length;

      for (const ans of currentAnswers) {
        if (ans.isCorrect) correctCount += 1;
        if (ans.textAnswer) {
          recentTextAnswers.push({
            nickname: playerMap.get(ans.playerId) || "참가자",
            text: ans.textAnswer,
            isCorrect: ans.isCorrect,
          });
        }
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
      correctCount,
      distribution,
      recentTextAnswers: recentTextAnswers.slice(0, 20),
    };
  },
});
