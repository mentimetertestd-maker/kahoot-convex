import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const questionTypeValidator = v.union(
  v.literal("single"),
  v.literal("multi"),
  v.literal("true_false"),
  v.literal("short_answer"),
  v.literal("puzzle")
);

export default defineSchema({
  quizzes: defineTable({
    title: v.string(),
    questions: v.array(
      v.object({
        prompt: v.string(),
        options: v.array(v.string()),
        questionType: questionTypeValidator,
        correctIndices: v.array(v.number()),
        acceptedAnswers: v.optional(v.array(v.string())),
        imageStorageId: v.optional(v.id("_storage")),
        imageUrl: v.optional(v.string()),
        timeLimitSec: v.number(),
        points: v.optional(v.number()),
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
    lastRankedQuestionIndex: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_createdAt", ["createdAt"]),

  questions: defineTable({
    roomId: v.id("rooms"),
    orderIndex: v.number(),
    prompt: v.string(),
    options: v.array(v.string()), // 4 choices, 2 for true_false, 3-4 for puzzle, [] for short_answer
    questionType: v.optional(questionTypeValidator),
    correctIndex: v.optional(v.number()), // backward-compat
    correctIndices: v.optional(v.array(v.number())),
    acceptedAnswers: v.optional(v.array(v.string())),
    imageStorageId: v.optional(v.id("_storage")),
    imageUrl: v.optional(v.string()),
    timeLimitSec: v.number(),
    points: v.optional(v.number()), // 0, 100, 200, 300, 400, 500
  }).index("by_roomId", ["roomId", "orderIndex"]),

  players: defineTable({
    roomId: v.id("rooms"),
    nickname: v.string(),
    avatar: v.optional(v.string()),
    score: v.number(),
    streak: v.optional(v.number()),
    lastCorrect: v.optional(v.boolean()),
    lastPoints: v.optional(v.number()),
    previousRank: v.optional(v.number()),
    currentRank: v.optional(v.number()),
    hasScoredPlay: v.optional(v.boolean()),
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
    textAnswer: v.optional(v.string()),
    responseTimeMs: v.number(),
    pointsAwarded: v.number(),
    isCorrect: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_roomId_questionId", ["roomId", "questionId"])
    .index("by_player_question", ["playerId", "questionId"]),
});
