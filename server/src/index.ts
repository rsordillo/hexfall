import { detectLanIPv4 } from './network.ts';
import { createHexfallServer } from './server.ts';

const PORT = Number(process.env.PORT ?? 3000);
const TIMER_SCALE = Number(process.env.HEXFALL_TIMER_SCALE ?? '1');

const { httpServer } = createHexfallServer({ timerScale: TIMER_SCALE, persist: true });

httpServer.listen(PORT, '0.0.0.0', () => {
  const lan = detectLanIPv4();
  console.log(`Hexfall listening on http://localhost:${PORT}`);
  if (lan) console.log(`LAN join base: http://${lan}:${PORT}`);
  if (process.env.PUBLIC_URL) console.log(`PUBLIC_URL: ${process.env.PUBLIC_URL}`);
});
