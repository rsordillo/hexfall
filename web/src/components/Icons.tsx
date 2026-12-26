export function WoodIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3 7 11h3l-4 8h12l-4-8h3L12 3Z" fill="currentColor" />
    </svg>
  );
}

export function FoodIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 21c4-4 7-7.2 7-11a7 7 0 1 0-14 0c0 3.8 3 7 7 11Z" fill="currentColor" />
      <circle cx="12" cy="10" r="2.2" fill="#fff" />
    </svg>
  );
}

export function IronIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 15h16l-2 4H6l-2-4Zm3-8h10l2 6H5l2-6Z" fill="currentColor" />
    </svg>
  );
}

export function HeartIcon({ filled = true, size = 14 }: { filled?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path
        d="M12 20s-7-4.4-7-9.2C5 8 6.8 6.4 9 6.4c1.3 0 2.4.6 3 1.6.6-1 1.7-1.6 3-1.6 2.2 0 4 1.6 4 4.4C19 15.6 12 20 12 20Z"
        fill={filled ? '#e11d48' : 'none'}
        stroke={filled ? '#e11d48' : '#a1a1aa'}
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function ShieldIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3 5 6v6c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-3Z" fill="#1e3a8a" />
    </svg>
  );
}

export function CampIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M4 18 12 5l8 13H4Z" fill="currentColor" />
    </svg>
  );
}

export function TrapIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3 2 21h20L12 3Zm0 6 5.2 9H6.8L12 9Zm-1 3h2v3h-2v-3Zm0 4h2v2h-2v-2Z" fill="currentColor" />
    </svg>
  );
}

export function StarIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3.2 14.4 9l6.1.5-4.7 4 1.5 6-5.3-3.2L6.7 19.5l1.5-6-4.7-4L9.6 9 12 3.2Z" fill="currentColor" />
    </svg>
  );
}

export function FogIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M7 16h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.6A3.5 3.5 0 0 0 7 16Z" fill="currentColor" />
    </svg>
  );
}
