import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * Create a new quiz room with questions and a 6-digit PIN code.
 */
export const createRoom = mutation({
  args: {
    title: v.string(),
    questions: v.array(
      v.object({
        prompt: v.string(),
        options: v.array(v.string()),
        correctIndex: v.number(),
        timeLimitSec: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    if (args.questions.length === 0) {
      throw new Error("최소 1개 이상의 문제가 필요합니다.");
    }

    // Generate unique 6-digit code
    let code = "";
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = Math.floor(100000 + Math.random() * 900000).toString();
      const existing = await ctx.db
        .query("rooms")
        .withIndex("by_code", (q) => q.eq("code", candidate))
        .first();
      if (!existing) {
        code = candidate;
        break;
      }
    }
    if (!code) {
      code = Math.floor(100000 + Math.random() * 900000).toString();
    }

    const roomId = await ctx.db.insert("rooms", {
      code,
      title: args.title,
      status: "lobby",
      currentQuestionIndex: 0,
      createdAt: Date.now(),
    });

    for (let i = 0; i < args.questions.length; i++) {
      const q = args.questions[i];
      await ctx.db.insert("questions", {
        roomId,
        orderIndex: i,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        timeLimitSec: q.timeLimitSec,
      });
    }

    return { roomId, code };
  },
});

/**
 * Join an existing room by 6-digit code + nickname.
 */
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

/**
 * Host controls: advance game state (lobby -> question -> revealed -> leaderboard -> next question -> finished).
 */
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
 * Player submits an answer.
 * OCC-safe: NEVER patches `rooms`; only inserts into `answers` and patches the single `player` doc.
 * Fair speed-based scoring: uses client-measured elapsed ms from question render to button click,
 * validated against the question's timeLimitSec on the server.
 */
export const submitAnswer = mutation({
  args: {
    roomId: v.id("rooms"),
    questionId: v.id("questions"),
    playerId: v.id("players"),
    selectedIndex: v.number(),
    clientResponseTimeMs: v.number(),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || room.status !== "question") {
      throw new Error("현재 응답 가능한 상태가 아닙니다.");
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

    const timeLimitMs = question.timeLimitSec * 1000;
    // Allow 2s network/render grace but reject obviously invalid negative/expired submissions
    if (args.clientResponseTimeMs < 0 || args.clientResponseTimeMs > timeLimitMs + 2000) {
      await ctx.db.insert("answers", {
        roomId: args.roomId,
        questionId: args.questionId,
        playerId: args.playerId,
        selectedIndex: args.selectedIndex,
        responseTimeMs: timeLimitMs,
        pointsAwarded: 0,
        isCorrect: false,
        createdAt: Date.now(),
      });
      await ctx.db.patch(args.playerId, {
        lastCorrect: false,
        lastPoints: 0,
      });
      return { alreadySubmitted: false, pointsAwarded: 0 };
    }

    const clampedMs = Math.max(0, Math.min(args.clientResponseTimeMs, timeLimitMs));
    const isCorrect = args.selectedIndex === question.correctIndex;

    // Base 1,000 points + up to 500 speed bonus points for fast answers
    const pointsAwarded = isCorrect
      ? Math.round(1000 + 500 * (1 - clampedMs / timeLimitMs))
      : 0;

    await ctx.db.insert("answers", {
      roomId: args.roomId,
      questionId: args.questionId,
      playerId: args.playerId,
      selectedIndex: args.selectedIndex,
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
 * Subscribes ONLY to the room state, the single current question (without correctIndex during play),
 * and the player's own record. Never subscribes to all players or all answers!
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

    // Compute my rank only when results/leaderboard are shown, using indexed score range query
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
            timeLimitSec: currentQuestion.timeLimitSec,
            // Anti-cheat: hide correctIndex until revealed
            correctIndex: canRevealAnswer ? currentQuestion.correctIndex : undefined,
          }
        : null,
      hasAnsweredCurrent: Boolean(myAnswer),
      mySelectedIndex: myAnswer?.selectedIndex ?? null,
      myRank,
    };
  },
});

/**
 * Host-only full dashboard subscription:
 * Subscribes to room, all questions, full player leaderboard, and current question answer counts/distribution.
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
        if (ans.selectedIndex >= 0 && ans.selectedIndex < distribution.length) {
          distribution[ans.selectedIndex] += 1;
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
