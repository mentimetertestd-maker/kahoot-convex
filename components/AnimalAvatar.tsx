'use client';

export const ANIMAL_AVATARS = [
  { id: 'rabbit', name: '토끼', bg: '#FFE4EC', face: '#FFFFFF', ear: '#FFB6C9', accent: '#FF7096' },
  { id: 'cat', name: '고양이', bg: '#FFF1D6', face: '#FFD28F', ear: '#F4A261', accent: '#E76F51' },
  { id: 'dog', name: '강아지', bg: '#E6F4FE', face: '#F5CBA7', ear: '#BA7A48', accent: '#6D4C41' },
  { id: 'panda', name: '판다', bg: '#E8F8F5', face: '#FFFFFF', ear: '#2D3436', accent: '#2D3436' },
  { id: 'fox', name: '여우', bg: '#FFEBE0', face: '#FF8C42', ear: '#D64933', accent: '#FFF3E0' },
  { id: 'bear', name: '곰돌이', bg: '#F3E8FF', face: '#C68B59', ear: '#8D5524', accent: '#F3D5B5' },
  { id: 'chick', name: '병아리', bg: '#FEF9C3', face: '#FDE047', ear: '#FACC15', accent: '#F97316' },
  { id: 'penguin', name: '펭귄', bg: '#E0F2FE', face: '#334155', ear: '#1E293B', accent: '#FB923C' },
  { id: 'frog', name: '개구리', bg: '#DCFCE7', face: '#4ADE80', ear: '#22C55E', accent: '#F472B6' },
  { id: 'koala', name: '코알라', bg: '#F1F5F9', face: '#94A3B8', ear: '#64748B', accent: '#334155' },
  { id: 'otter', name: '수달', bg: '#E0F7FA', face: '#A1887F', ear: '#6D4C41', accent: '#EFEBE9' },
  { id: 'squirrel', name: '다람쥐', bg: '#FFEDD5', face: '#D97706', ear: '#92400E', accent: '#FEF3C7' },
] as const;

export type AnimalAvatarId = (typeof ANIMAL_AVATARS)[number]['id'];

export function getRandomAnimalId(excludeId?: string): AnimalAvatarId {
  const pool = excludeId
    ? ANIMAL_AVATARS.filter((a) => a.id !== excludeId)
    : ANIMAL_AVATARS;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function getAnimalMeta(id?: string) {
  return ANIMAL_AVATARS.find((a) => a.id === id) || ANIMAL_AVATARS[0];
}

function AnimalHeadFeatures({
  animal,
  offsetY = 0,
}: {
  animal: (typeof ANIMAL_AVATARS)[number];
  offsetY?: number;
}) {
  return (
    <g transform={`translate(0, ${offsetY})`}>
      {/* Ears */}
      {animal.id === 'rabbit' ? (
        <>
          <ellipse cx="22" cy="15" rx="5.5" ry="12" fill={animal.face} />
          <ellipse cx="22" cy="15" rx="3" ry="8" fill={animal.ear} />
          <ellipse cx="42" cy="15" rx="5.5" ry="12" fill={animal.face} />
          <ellipse cx="42" cy="15" rx="3" ry="8" fill={animal.ear} />
        </>
      ) : animal.id === 'cat' || animal.id === 'fox' ? (
        <>
          <polygon points="14,28 18,10 30,22" fill={animal.ear} />
          <polygon points="50,28 46,10 34,22" fill={animal.ear} />
        </>
      ) : animal.id === 'dog' ? (
        <>
          <ellipse cx="14" cy="30" rx="6" ry="12" transform="rotate(15 14 30)" fill={animal.ear} />
          <ellipse cx="50" cy="30" rx="6" ry="12" transform="rotate(-15 50 30)" fill={animal.ear} />
        </>
      ) : animal.id === 'chick' ? (
        <path d="M29 14 Q32 7 36 14 Q33 17 29 14Z" fill={animal.accent} />
      ) : animal.id === 'penguin' ? null : (
        <>
          <circle cx="17" cy="19" r="7.5" fill={animal.ear} />
          <circle cx="47" cy="19" r="7.5" fill={animal.ear} />
        </>
      )}

      {/* Head */}
      <ellipse cx="32" cy="35" rx="19" ry="17" fill={animal.face} />

      {/* Special markings */}
      {animal.id === 'panda' && (
        <>
          <ellipse cx="24" cy="33" rx="5" ry="6" transform="rotate(-15 24 33)" fill="#2D3436" />
          <ellipse cx="40" cy="33" rx="5" ry="6" transform="rotate(15 40 33)" fill="#2D3436" />
        </>
      )}
      {animal.id === 'penguin' && (
        <path
          d="M17 36 C17 24, 28 24, 32 29 C36 24, 47 24, 47 36 C47 46, 40 51, 32 51 C24 51, 17 46, 17 36 Z"
          fill="#FFFFFF"
        />
      )}
      {(animal.id === 'fox' || animal.id === 'bear' || animal.id === 'otter' || animal.id === 'squirrel') && (
        <ellipse cx="32" cy="41" rx="10" ry="7.5" fill={animal.accent} />
      )}

      {/* Eyes */}
      <circle cx="24" cy="33" r="2.6" fill={animal.id === 'panda' ? '#FFFFFF' : '#1E293B'} />
      <circle cx="40" cy="33" r="2.6" fill={animal.id === 'panda' ? '#FFFFFF' : '#1E293B'} />
      <circle cx="24.8" cy="32.2" r="0.9" fill="#FFFFFF" />
      <circle cx="40.8" cy="32.2" r="0.9" fill="#FFFFFF" />

      {/* Cheeks */}
      <ellipse cx="19" cy="39" rx="3.2" ry="2" fill="#FDA4AF" opacity="0.7" />
      <ellipse cx="45" cy="39" rx="3.2" ry="2" fill="#FDA4AF" opacity="0.7" />

      {/* Nose / Beak */}
      {animal.id === 'chick' || animal.id === 'penguin' ? (
        <polygon points="29,37 35,37 32,42" fill={animal.accent} />
      ) : animal.id === 'koala' ? (
        <ellipse cx="32" cy="37" rx="3.8" ry="5" fill={animal.accent} />
      ) : (
        <>
          <ellipse cx="32" cy="38" rx="2.6" ry="1.9" fill="#1E293B" />
          <path
            d="M29 41 Q32 44 35 41"
            fill="none"
            stroke="#1E293B"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  );
}

const MEDAL_COLORS = {
  1: { fill: '#FACC15', stroke: '#CA8A04', ribbon: '#EF4444', text: '1' },
  2: { fill: '#E2E8F0', stroke: '#64748B', ribbon: '#3B82F6', text: '2' },
  3: { fill: '#F59E0B', stroke: '#92400E', ribbon: '#10B981', text: '3' },
} as const;

export function AnimalAvatar({
  id,
  size = 36,
  variant = 'head',
  rank,
  className = '',
}: {
  id?: string;
  size?: number;
  variant?: 'head' | 'full';
  rank?: 1 | 2 | 3;
  className?: string;
}) {
  const animal = getAnimalMeta(id);

  if (variant === 'head') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className={`shrink-0 rounded-full shadow-sm ${className}`}
        aria-label={animal.name}
      >
        <circle cx="32" cy="32" r="32" fill={animal.bg} />
        <AnimalHeadFeatures animal={animal} />
      </svg>
    );
  }

  // Full-body 2-head-tall (SD) cute animal illustration
  const medal = rank ? MEDAL_COLORS[rank] : null;
  const bodyColor = animal.id === 'panda' ? '#FFFFFF' : animal.face;
  const bellyColor =
    animal.id === 'penguin' || animal.id === 'panda' || animal.id === 'rabbit'
      ? '#FFFDF9'
      : animal.accent;
  const limbColor = animal.id === 'panda' ? '#2D3436' : animal.ear;

  return (
    <svg
      width={size}
      height={Math.round(size * 1.2)}
      viewBox="0 0 96 116"
      className={`shrink-0 drop-shadow-lg ${className}`}
      aria-label={`${animal.name} 전신 캐릭터`}
    >
      {/* Tail */}
      {animal.id === 'fox' || animal.id === 'squirrel' ? (
        <path
          d="M62 84 Q86 72 80 54 Q72 48 64 66 Z"
          fill={animal.ear}
        />
      ) : animal.id === 'cat' || animal.id === 'dog' ? (
        <path
          d="M62 86 Q82 78 78 62"
          fill="none"
          stroke={animal.ear}
          strokeWidth="6"
          strokeLinecap="round"
        />
      ) : (
        <circle cx="66" cy="86" r="6" fill={limbColor} />
      )}

      {/* Legs */}
      <ellipse cx="38" cy="102" rx="8" ry="6" fill={limbColor} />
      <ellipse cx="58" cy="102" rx="8" ry="6" fill={limbColor} />

      {/* Chubby Body */}
      <ellipse cx="48" cy="81" rx="20" ry="22" fill={bodyColor} />
      <ellipse cx="48" cy="83" rx="12" ry="14" fill={bellyColor} opacity="0.9" />

      {/* Arms (1st place raises both arms in victory!) */}
      {rank === 1 ? (
        <>
          <ellipse cx="24" cy="62" rx="6" ry="12" transform="rotate(-35 24 62)" fill={limbColor} />
          <ellipse cx="72" cy="62" rx="6" ry="12" transform="rotate(35 72 62)" fill={limbColor} />
        </>
      ) : (
        <>
          <ellipse cx="26" cy="76" rx="6" ry="11" transform="rotate(28 26 76)" fill={limbColor} />
          <ellipse cx="70" cy="76" rx="6" ry="11" transform="rotate(-28 70 76)" fill={limbColor} />
        </>
      )}

      {/* Medal on chest */}
      {medal && (
        <g>
          <path d="M40 62 L48 76 L56 62" fill="none" stroke={medal.ribbon} strokeWidth="4" />
          <circle cx="48" cy="80" r="8" fill={medal.fill} stroke={medal.stroke} strokeWidth="2" />
          <text
            x="48"
            y="83.5"
            textAnchor="middle"
            fontSize="9"
            fontWeight="900"
            fill="#1E293B"
          >
            {medal.text}
          </text>
        </g>
      )}

      {/* Head centered in 96px width (head group is 64px wide -> translate x=16, y=10) */}
      <g transform="translate(16, 12)">
        <AnimalHeadFeatures animal={animal} />
      </g>

      {/* Gold Crown for 1st place */}
      {rank === 1 && (
        <g transform="translate(30, 0)">
          <polygon
            points="4,18 2,5 12,12 18,1 24,12 34,5 32,18"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="12" r="2" fill="#EF4444" />
        </g>
      )}
    </svg>
  );
}
