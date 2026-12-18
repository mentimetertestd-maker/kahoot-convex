"use client";

export function StreakFlame({ streak = 0 }: { streak?: number }) {
  if (streak < 2) return null;

  const isFever = streak >= 3;
  const size = isFever ? 22 : 18;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${isFever ? "animate-flame-fever" : ""}`}
      aria-label="연속 정답 불꽃"
    >
      <path
        d="M12.5 2C12.5 2 18 6.5 18 12.2C18 15.8 15.3 19 12 19C8.7 19 6 15.8 6 12.2C6 9.8 7.2 7.5 8.6 6C8.6 6 8.3 8.5 9.8 9.5C9.5 6.8 12.5 2 12.5 2Z"
        fill={isFever ? "#FACC15" : "#F97316"}
      />
      <path
        d="M12 10.5C12 10.5 14.5 12.5 14.5 14.8C14.5 16.5 13.4 17.8 12 17.8C10.6 17.8 9.5 16.5 9.5 14.8C9.5 13.2 10.6 11.8 12 10.5Z"
        fill={isFever ? "#EA580C" : "#FDE047"}
      />
    </svg>
  );
}
