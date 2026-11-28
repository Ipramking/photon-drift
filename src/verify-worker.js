// Re-simulates a downloaded leaderboard run off the main thread (M6 ghost verification).
import { simulateReplay } from './engine.js';

self.onmessage = (e) => {
  const { replay, ticks } = e.data || {};
  try {
    self.postMessage(simulateReplay(replay, { endTick: ticks }));
  } catch {
    self.postMessage({ ticks: -1 });
  }
};
