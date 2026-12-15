import React from 'react';
import { CharacterClassId } from '../classes/classDefinitions';
import { ItemCategory } from '../items/itemCatalog';
import { SkillIconKey } from '../skills/skillDefinitions';

export const AetherionCrestLogo: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <path
      d="M60 8 L104 28 L97 78 C94 96 79 108 60 115 C41 108 26 96 23 78 L16 28 Z"
      fill="#101725"
      stroke="#d4a650"
      strokeWidth="3.5"
    />
    <path
      d="M60 18 L94 33 L88 74 C86 88 74 98 60 104 C46 98 34 88 32 74 L26 33 Z"
      stroke="#38bdf8"
      strokeOpacity="0.45"
      strokeWidth="1.6"
    />
    <path d="M60 24 L66 72 L60 81 L54 72 Z" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.2" />
    <rect x="44" y="72" width="32" height="6" rx="2" fill="#d4a650" />
    <rect x="57" y="78" width="6" height="16" rx="1.5" fill="#7c5a1e" />
    <circle cx="60" cy="96" r="4.2" fill="#f4d58d" />
    <polygon points="60,38 66,49 60,56 54,49" fill="#38bdf8" />
  </svg>
);

const PORTRAIT_PALETTE: Record<
  CharacterClassId,
  { bg: string; cloak: string; head: string; trim: string; eye: string; style: string }
> = {
  knight: { bg: '#111827', cloak: '#334155', head: '#94a3b8', trim: '#d4a650', eye: '#38bdf8', style: 'helm' },
  mage: { bg: '#0c1933', cloak: '#1d4ed8', head: '#1e3a8a', trim: '#60a5fa', eye: '#7dd3fc', style: 'wizard' },
  elf: { bg: '#08261e', cloak: '#065f46', head: '#047857', trim: '#fbbf24', eye: '#6ee7b7', style: 'tiara' },
  assassin: { bg: '#180d26', cloak: '#2e1065', head: '#1e1b2e', trim: '#c084fc', eye: '#e879f9', style: 'hood' },
  priest: { bg: '#211c11', cloak: '#cbd5e1', head: '#e2e8f0', trim: '#fbbf24', eye: '#fef08a', style: 'halo' },
  summoner: { bg: '#240914', cloak: '#4c0519', head: '#2b0916', trim: '#f43f5e', eye: '#fda4af', style: 'horns' },
  magic_gladiator: {
    bg: '#082534',
    cloak: '#0e7490',
    head: '#164e63',
    trim: '#fbbf24',
    eye: '#22d3ee',
    style: 'hybrid_helm',
  },
  paladin: {
    bg: '#231d0e',
    cloak: '#b45309',
    head: '#e5e7eb',
    trim: '#fde047',
    eye: '#fef08a',
    style: 'paladin',
  },
  shadow_ranger: {
    bg: '#131126',
    cloak: '#3b0764',
    head: '#1e293b',
    trim: '#34d399',
    eye: '#c084fc',
    style: 'hood',
  },
  necromancer_knight: {
    bg: '#1b090f',
    cloak: '#7f1d1d',
    head: '#18181b',
    trim: '#f43f5e',
    eye: '#fb7185',
    style: 'abyssal',
  },
};

export const HeroPortraitSvg: React.FC<{
  classId?: CharacterClassId;
  className?: string;
}> = ({ classId = 'knight', className = 'w-11 h-11' }) => {
  const p = PORTRAIT_PALETTE[classId] ?? PORTRAIT_PALETTE.knight;
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="8" fill={p.bg} />
      {/* Shoulders */}
      <path
        d="M11 58 C13 44 21 40 32 40 C43 40 51 44 53 58"
        fill={p.cloak}
        stroke={p.trim}
        strokeWidth="2"
      />
      {/* Halo for Priest & Paladin */}
      {(p.style === 'halo' || p.style === 'paladin') && (
        <ellipse cx="32" cy="11" rx="13" ry="3.5" stroke="#fde047" strokeWidth="2.2" />
      )}
      {/* Horns for Summoner & Abyssal Knight */}
      {(p.style === 'horns' || p.style === 'abyssal') && (
        <>
          <path d="M21 20 L12 8 L25 14 Z" fill={p.trim} />
          <path d="M43 20 L52 8 L39 14 Z" fill={p.trim} />
        </>
      )}
      {/* Wizard Hat for Mage */}
      {p.style === 'wizard' ? (
        <>
          <path d="M12 24 L32 4 L52 24 Z" fill={p.head} stroke={p.trim} strokeWidth="1.8" />
          <ellipse cx="32" cy="24" rx="22" ry="4" fill={p.cloak} stroke={p.trim} strokeWidth="1.6" />
          <path d="M22 25 L42 25 L41 37 L32 42 L23 37 Z" fill="#0f172a" />
        </>
      ) : p.style === 'hood' ? (
        <>
          <path
            d="M16 38 L20 14 L32 8 L44 14 L48 38 L32 43 Z"
            fill={p.head}
            stroke={p.trim}
            strokeWidth="2"
          />
          <path d="M23 23 L41 23 L39 36 L32 40 L25 36 Z" fill="#090d16" />
        </>
      ) : (
        <path
          d="M21 21 C21 13 26 9 32 9 C38 9 43 13 43 21 L44 36 L32 42 L20 36 Z"
          fill={p.head}
          stroke="#0f172a"
          strokeWidth="2"
        />
      )}
      {/* Crest / Tiara */}
      {(p.style === 'helm' || p.style === 'hybrid_helm' || p.style === 'paladin') && (
        <path d="M32 6 L35.5 20 L28.5 20 Z" fill={p.trim} />
      )}
      {p.style === 'tiara' && (
        <path d="M20 20 L26 14 L32 18 L38 14 L44 20" stroke={p.trim} strokeWidth="2.4" fill="none" />
      )}
      {/* Visor & glowing eyes */}
      <rect x="22" y="25" width="20" height="5" rx="1.5" fill="#090d16" />
      <rect x="25" y="26.5" width="14" height="2" fill={p.eye} />
      {/* Chest crystal */}
      <polygon points="32,45 36,51 32,56 28,51" fill={p.eye} />
    </svg>
  );
};

export const KnightPortraitSvg: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <HeroPortraitSvg classId="knight" className={className} />
);

export const SkillIconSvg: React.FC<{
  iconKey: SkillIconKey | 'basic';
  className?: string;
}> = ({ iconKey, className = 'w-6 h-6' }) => {
  switch (iconKey) {
    case 'basic':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M19 3 L14 4 L5 13 L11 19 L20 10 L21 5 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
          <path d="M7 17 L4 20" stroke="#d4a650" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M9 12 L12 15" stroke="#38bdf8" strokeWidth="1.5" />
        </svg>
      );
    case 'cleave':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 17 C6 8 14 4 21 6 C17 10 15 15 17 20 C12 19 8 18 4 17 Z"
            fill="#f97316"
            stroke="#7c2d12"
            strokeWidth="1.5"
          />
          <path d="M6 15 C10 10 14 8 19 8" stroke="#fef3c7" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'charge':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M13 2 L4 14 H11 L10 22 L20 10 H13 L13 2 Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" />
          <path d="M12 6 L8 12" stroke="#e0f2fe" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'judgment':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 2 L14.5 11 L12 21 L9.5 11 Z" fill="#fbbf24" stroke="#78350f" strokeWidth="1.2" />
          <path d="M6 8 H18" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="8" r="3" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.3" />
          <path d="M4 19 C7 17.5 17 17.5 20 19" stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'fire':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2 C15 6 19 9 19 14 C19 18.2 15.8 21 12 21 C8.2 21 5 18.2 5 14 C5 10.6 7.5 8 9 6 C9.5 8 10.5 9 12 9 C11 6.5 11 4.2 12 2 Z"
            fill="#f97316"
            stroke="#9a3412"
            strokeWidth="1.4"
          />
          <path d="M12 12 C13.8 14 14.5 15.5 14.5 17 C14.5 18.5 13.4 19.5 12 19.5 C10.6 19.5 9.5 18.5 9.5 17 C9.5 15.5 10.2 14 12 12 Z" fill="#fef08a" />
        </svg>
      );
    case 'arrow':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 20 L19 5" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12 5 H19 V12" stroke="#6ee7b7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 15 L9 20" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'dagger':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M19 4 L11 8 L7 14 L10 17 L16 13 L20 5 Z" fill="#c084fc" stroke="#4c1d95" strokeWidth="1.4" />
          <path d="M5 19 L9 15" stroke="#e9d5ff" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M6 12 L12 18" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'heal':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#065f46" stroke="#34d399" strokeWidth="1.6" />
          <path d="M12 7 V17 M7 12 H17" stroke="#fef08a" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'void':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#4c0519" stroke="#f43f5e" strokeWidth="1.8" />
          <polygon points="12,5 15,12 12,19 9,12" fill="#fda4af" />
          <circle cx="12" cy="12" r="2.2" fill="#fff1f2" />
        </svg>
      );
    case 'hybrid':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,2 21,12 12,22 3,12" fill="#0e7490" stroke="#22d3ee" strokeWidth="1.6" />
          <path d="M12 6 L16 12 L12 18 L8 12 Z" fill="#fde047" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2 L20 5.5 V11.5 C20 16.5 16.5 20.3 12 22 C7.5 20.3 4 16.5 4 11.5 V5.5 L12 2 Z"
            fill="#2563eb"
            stroke="#93c5fd"
            strokeWidth="1.6"
          />
          <polygon points="12,7 15,11.5 12,16 9,11.5" fill="#e0f2fe" />
        </svg>
      );
  }
};

export const ItemCategoryIconSvg: React.FC<{
  category: ItemCategory;
  tint?: string;
  className?: string;
}> = ({ category, tint = '#e2e8f0', className = 'w-5 h-5' }) => {
  switch (category) {
    case 'weapon':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M19 3 L15 4 L7 12 L12 17 L20 9 L21 5 Z" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
          <path d="M6 13 L11 18" stroke="#d4a650" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M7 17 L4 20" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'armor':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 4 L12 6 L17 4 L20 9 L17 11 L16 20 H8 L7 11 L4 9 Z" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
          <path d="M12 6 V19" stroke="#d4a650" strokeWidth="1.3" />
        </svg>
      );
    case 'helm':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6 12 C6 7 9 4 12 4 C15 4 18 7 18 12 V19 L12 21 L6 19 Z" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
          <rect x="8" y="11" width="8" height="2.5" fill="#0f172a" />
        </svg>
      );
    case 'gloves':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 5 H15 V12 L18 14 L15 20 H7 Z" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
          <path d="M7 15 H15" stroke="#d4a650" strokeWidth="1.6" />
        </svg>
      );
    case 'boots':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M8 4 H14 V14 L19 16 V20 H7 V4 Z" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
        </svg>
      );
    case 'wings':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 14 C8 12 4 8 3 4 C7 5 10 7 12 10 C14 7 17 5 21 4 C20 8 16 12 12 14 Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.3" />
          <path d="M12 14 C9 15 6 17 4 19 C8 19 10 18 12 16 C14 18 16 19 20 19 C18 17 15 15 12 14 Z" fill="#7dd3fc" />
        </svg>
      );
    case 'cape':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 4 H17 L20 20 L12 17 L4 20 Z" fill="#991b1b" stroke="#d4a650" strokeWidth="1.4" />
        </svg>
      );
    case 'mount':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6 19 V12 L10 6 L16 5 L19 9 L15 12 V19 H6 Z" fill={tint} stroke="#d4a650" strokeWidth="1.4" />
        </svg>
      );
    case 'pet':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 12 C8 8 4 7 3 10 C5 12 8 13 12 13 C16 13 19 12 21 10 C20 7 16 8 12 12 Z" fill="#38bdf8" opacity="0.8" />
          <circle cx="12" cy="12" r="4" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.6" fill="#ffffff" />
        </svg>
      );
    case 'potion':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="10" y="3" width="4" height="4" rx="1" fill="#d4a650" />
          <path d="M10 7 L6 13 C5 15 6 20 10 20 H14 C18 20 19 15 18 13 L14 7 Z" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
        </svg>
      );
    case 'quest':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,3 15,9 21,12 15,15 12,21 9,15 3,12 9,9" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.3" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,3 20,9 17,20 7,20 4,9" fill={tint} stroke="#0f172a" strokeWidth="1.4" />
        </svg>
      );
  }
};
