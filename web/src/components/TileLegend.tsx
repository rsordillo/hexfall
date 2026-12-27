import { HexStateLegend } from './GameVisuals';

export default function TileLegend({ compact = false, showMoveStates = false }: { compact?: boolean; showMoveStates?: boolean }) {
  return <HexStateLegend compact={compact} showMoveStates={showMoveStates} />;
}
