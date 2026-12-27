import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';

export type FloatKind = 'wood' | 'food' | 'iron' | 'life-up' | 'life-down' | 'shield';

export interface FloatItem {
  id: string;
  label: string;
  kind: FloatKind;
}

export function FloatBadges({ items }: { items: FloatItem[] }) {
  if (!items.length) return null;
  return (
    <div className="float-badge-layer" aria-hidden>
      {items.map((item, index) => (
        <span
          key={item.id}
          className={`float-badge float-badge-${item.kind}`}
          style={{ top: `${8 + index * 14}%` }}
        >
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function useFloatQueue() {
  const [items, setItems] = useState<FloatItem[]>([]);
  const timers = useRef<number[]>([]);

  useEffect(() => () => {
    for (const timer of timers.current) window.clearTimeout(timer);
  }, []);

  const push = useCallback((label: string, kind: FloatKind) => {
    const id = `${kind}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setItems((prev) => [...prev.slice(-4), { id, label, kind }]);
    const wait = prefersReducedMotion() ? 700 : 1100;
    const timer = window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, wait);
    timers.current.push(timer);
  }, []);

  return { items, push };
}
