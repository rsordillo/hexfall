import type { LifeNotice } from '@shared/types';

export default function LifeNoticeBanner({ notices }: { notices: LifeNotice[] }) {
  if (!notices.length) return null;
  return (
    <div className="mb-3 grid gap-2" data-life-notices="true">
      {notices.map((notice, index) => (
        <div
          key={`${notice.cause}-${index}`}
          className="rounded-xl px-3 py-2"
          style={{
            background: notice.shielded ? '#dbeafe' : '#fecaca',
            color: notice.shielded ? '#1e3a8a' : '#991b1b',
          }}
          role="status"
        >
          <p className="text-meta">{notice.shielded ? 'Shield blocked' : 'Life lost'}</p>
          <p className="text-body font-bold">{notice.cause === 'Shield blocked' ? notice.detail : notice.cause}</p>
          <p className="text-body">{notice.detail}</p>
        </div>
      ))}
    </div>
  );
}
