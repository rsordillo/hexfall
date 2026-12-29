import { detectLanIPv4 } from './network.ts';
import { createHexpulsionServer } from './server.ts';

const PORT = Number(process.env.PORT ?? 3000);
const TIMER_SCALE = Number(process.env.HEXPULSION_TIMER_SCALE ?? '1');

const { httpServer, close } = createHexpulsionServer({ timerScale: TIMER_SCALE, persist: true });

// Saves are async, so let the last one land before a deploy or Ctrl+C stops the process.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => void close().finally(() => process.exit(0)));
}

httpServer.listen(PORT, '0.0.0.0', () => {
  const lan = detectLanIPv4();
  console.log(`Hexpulsion listening on http://localhost:${PORT}`);
  if (lan) console.log(`LAN join base: http://${lan}:${PORT}`);
  if (process.env.PUBLIC_URL) console.log(`PUBLIC_URL: ${process.env.PUBLIC_URL}`);
});
