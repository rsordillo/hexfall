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
        style={{ width: size, height: size, border: '1px solid #e4e4e7', imageRendering: 'auto' }}
      />
    );
  }
  return (
    <span
      className="inline-flex items-center justify-center rounded-full"
      style={{ width: size, height: size, fontSize: size * 0.5, background: '#f4f4f5', border: '1px solid #e4e4e7' }}
    >
      {avatar.value}
    </span>
  );
}
