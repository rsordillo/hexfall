import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import Landing from './landing/Landing';
import HostApp from './host/HostApp';
import PlayerApp from './player/PlayerApp';

function RoomRedirect() {
  const [params] = useSearchParams();
  const room = params.get('room');
  if (room) return <Navigate to={`/join/${room.toUpperCase()}`} replace />;
  return <Landing />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RoomRedirect />} />
      <Route path="/host" element={<HostApp />} />
      <Route path="/join/:roomCode" element={<PlayerApp />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
