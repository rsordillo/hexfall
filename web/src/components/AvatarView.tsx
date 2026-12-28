import type { Avatar } from '@shared/types';

export default function AvatarView({ avatar, size = 40 }: { avatar: Avatar; size?: number }) {
  if (avatar.type === 'photo') {
    return (
      <img
        src={avatar.dataUrl}
        alt=""
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size, border: '2px solid #111', imageRendering: 'auto' }}
      />
    );
  }
  return (
    <span
      className="inline-flex items-center justify-center rounded-full"
      style={{ width: size, height: size, fontSize: size * 0.5, background: '#fff6d8', border: '2px solid #111' }}
    >
      {avatar.value}
    </span>
  );
}
