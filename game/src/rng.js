// Kickoff Riot — deterministic RNG (mulberry32). Every random decision in the
// match — crowd shimmer, kickoff nudge, AI jitter — draws from this stream, so
// the same ?seed=N always replays the same match. No Math.random anywhere.
function krRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Uniform float in [lo, hi) from an rng stream.
function krRange(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}
