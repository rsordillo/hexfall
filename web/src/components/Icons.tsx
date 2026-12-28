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
        d="M16.1 2.4c-2.9 0-5.3 2.1-5.9 4.9L4.3 13.2a2.5 2.5 0 0 0 0 3.5l3 3a2.5 2.5 0 0 0 3.5 0l5.9-5.9c2.8-.6 4.9-3 4.9-5.9 0-.7-.1-1.4-.4-2l-2.8 2.8-2.9-.7-.7-2.9 2.8-2.8c-.6-.3-1.3-.4-2-.4Z"
        fill="currentColor"
      />
      <circle cx="6.7" cy="17.3" r="1.15" fill="#fff" />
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

export function CloakIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3.2c-2.4 2.6-6.8 4.2-6.8 9.1 0 4.3 3 7.5 6.8 8.5 3.8-1 6.8-4.2 6.8-8.5 0-4.9-4.4-6.5-6.8-9.1Z" fill="currentColor" />
      <path d="M8.2 12.4c.8 2.4 2.2 3.8 3.8 4.4 1.6-.6 3-2 3.8-4.4" fill="none" stroke="#e0e7ff" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function ShieldIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3 5 6v6c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-3Z" fill="#12203a" />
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

