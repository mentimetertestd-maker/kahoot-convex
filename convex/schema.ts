import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  quizzes: defineTable({
    title: v.string(),
    questions: v.array(
      v.object({
        prompt: v.string(),
        options: v.array(v.string()),
        questionType: v.union(v.literal("single"), v.literal("multi")),
        correctIndices: v.array(v.number()),
        timeLimitSec: v.number(),
      })
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  rooms: defineTable({
    code: v.string(), // 6-digit join PIN
    quizId: v.optional(v.id("quizzes")),
    title: v.string(),
    status: v.union(
      v.literal("lobby"),
      v.literal("question"),
      v.literal("revealed"),
      v.literal("leaderboard"),
      v.literal("finished")
    ),
    currentQuestionIndex: v.number(),
    questionStartedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_createdAt", ["createdAt"]),

  questions: defineTable({
    roomId: v.id("rooms"),
    orderIndex: v.number(),
    prompt: v.string(),
    options: v.array(v.string()), // 4 choices
    questionType: v.optional(v.union(v.literal("single"), v.literal("multi"))),
    correctIndex: v.optional(v.number()), // backward-compat
    correctIndices: v.optional(v.array(v.number())),
    timeLimitSec: v.number(),
  }).index("by_roomId", ["roomId", "orderIndex"]),

  players: defineTable({
    roomId: v.id("rooms"),
    nickname: v.string(),
    score: v.number(),
    lastCorrect: v.optional(v.boolean()),
    lastPoints: v.optional(v.number()),
    joinedAt: v.number(),
  })
    .index("by_roomId", ["roomId"])
    .index("by_roomId_score", ["roomId", "score"]),

  answers: defineTable({
    roomId: v.id("rooms"),
    questionId: v.id("questions"),
    playerId: v.id("players"),
    selectedIndex: v.optional(v.number()), // backward-compat
    selectedIndices: v.optional(v.array(v.number())),
    responseTimeMs: v.number(),
    pointsAwarded: v.number(),
    isCorrect: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_roomId_questionId", ["roomId", "questionId"])
    .index("by_player_question", ["playerId", "questionId"]),
});
