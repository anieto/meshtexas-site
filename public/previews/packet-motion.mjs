export function packetMotion(elapsed, prominent = true) {
  const cycle = prominent ? 7000 : 4800;
  const travel = prominent ? 2400 : 3200;
  const phase = elapsed % cycle;
  return {
    chain: Math.floor(elapsed / cycle),
    moving: phase < travel,
    progress: Math.min(phase / travel, 1),
    trail: prominent ? 90 : 22,
    pulse: prominent && phase >= travel && phase < travel + 800 ? (phase - travel) / 800 : null,
  };
}
