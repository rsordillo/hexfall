import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PRODUCT_NAME } from '@shared/product';

export default function Landing() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');

  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    const room = code.trim().toUpperCase();
    if (room.length >= 4) navigate(`/join/${room}`);
  };

  return (
    <main className="landing-shell mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <p className="text-meta" data-product-name="true">{PRODUCT_NAME}</p>
      <h1 className="text-display mt-2">Play together</h1>
      <div className="mt-10 grid gap-4">
        <Link to="/host" className="btn btn-primary block text-center">
          Host
        </Link>
        <form onSubmit={onJoin} className="card p-4">
          <label htmlFor="room-code" className="text-meta">Room code</label>
          <div className="mt-2 flex gap-2">
            <input
              id="room-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={4}
              placeholder="ABCD"
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 tracking-[0.35em]"
            />
            <button className="btn btn-ghost" type="submit">
              Join
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
