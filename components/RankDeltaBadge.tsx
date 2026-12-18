"use client";

export function RankDeltaBadge({
  previousRank,
  currentRank,
}: {
  previousRank?: number | null;
  currentRank?: number | null;
}) {
  if (!currentRank) return null;

  if (previousRank === null || previousRank === undefined) {
    return (
      <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-black text-indigo-700">
        NEW
      </span>
    );
  }

  const diff = previousRank - currentRank;
  if (diff > 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-black text-green-700">
        ▲ {diff}
      </span>
    );
  }
  if (diff < 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-black text-red-700">
        ▼ {Math.abs(diff)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-black text-slate-600">
      —
    </span>
  );
}
