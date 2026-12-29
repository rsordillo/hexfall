import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { PRODUCT_NAME } from '@shared/product';
import Landing from './landing/Landing';

const HostApp = lazy(() => import('./host/HostApp'));
const PlayerApp = lazy(() => import('./player/PlayerApp'));

function RoomRedirect() {
  const [params] = useSearchParams();
  const room = params.get('room');
  if (room) return <Navigate to={`/join/${room.toUpperCase()}`} replace />;
  return <Landing />;
}

function RouteFallback() {
  return (
    <main className="landing-shell mx-auto min-h-screen max-w-md px-5 py-10">
      <p className="text-meta" data-product-name="true">{PRODUCT_NAME}</p>
      <p className="text-body mt-2">Loading…</p>
    </main>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<RoomRedirect />} />
        <Route path="/host" element={<HostApp />} />
        <Route path="/join/:roomCode" element={<PlayerApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
