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
      <path d="M4.5 11.2c.4-3.4 3.5-6 7.5-6s7.1 2.6 7.5 6H4.5Z" fill="currentColor" />
      <path d="M4 12.4h16v1.5c0 .5-.4.9-.9.9H4.9c-.5 0-.9-.4-.9-.9v-1.5Z" fill="currentColor" />
      <path d="M5 16.2h14c.4 1.8-1.2 3.3-3.2 3.3H8.2C6.2 19.5 4.6 18 5 16.2Z" fill="currentColor" />
      <circle cx="9" cy="8.4" r="0.7" fill="#fff" />
      <circle cx="12.2" cy="7.6" r="0.7" fill="#fff" />
      <circle cx="15.2" cy="8.5" r="0.7" fill="#fff" />
    </svg>
  );
}

export function IronIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M14.7 6.3a3.6 3.6 0 0 0-5 .4L8.4 8.1 6.2 5.9 4.8 7.3l2.2 2.2-1.3 1.3a3.6 3.6 0 0 0 5.1 5.1l6.4-6.4a3.6 3.6 0 0 0-2.5-3.2Z"
        fill="currentColor"
      />
      <path d="M13.2 14.4 18.8 20l1.5-1.5-5.6-5.6-1.5 1.5Z" fill="currentColor" />
      <circle cx="8.6" cy="12.2" r="1.15" fill="#fff" />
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

export function BombIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="11" cy="13.2" r="6.4" fill="currentColor" />
      <path d="M14.6 7.4c.4-1.8 1.8-3 3.6-3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M17.4 3.2 18.8 4.8 17.2 5.6Z" fill="currentColor" />
      <circle cx="8.8" cy="11.4" r="1.1" fill="#fff" opacity="0.7" />
    </svg>
  );
}

