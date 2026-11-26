export const STORY_CHAPTERS = [
  {
    id: 'ch1_awakening',
    meters: 140,
    speaker: 'SIGNAL // ARCHIVE-09',
    title: 'ANOMALY AWAKE',
    text: 'Wait... a Photon Core just broke containment? Keep moving—the Grid never lets anything run this fast.',
    color: '#00f5ff',
  },
  {
    id: 'ch2_moving',
    meters: 350,
    speaker: 'ALERT // ARCHIVE-09',
    title: 'THE TRACK IS ALIVE',
    text: 'Look ahead—the obstacles just unbolted from the deck! The simulation is sliding them to intercept you!',
    color: '#ffe066',
  },
  {
    id: 'ch3_biomes',
    meters: 580,
    speaker: 'VOICE // THE ARCHITECT',
    title: 'COLLIDING MEMORIES',
    text: 'Snow, Desert, Ocean, Magma... every world I archived is bleeding into your lane. You cannot outrun memory.',
    color: '#ff2bd6',
  },
  {
    id: 'ch4_rearrange',
    meters: 750,
    speaker: 'ALERT // ARCHIVE-09',
    title: 'GEOMETRY SHIFT',
    text: 'Track formations are rearranging themselves mid-approach! Watch the glowing target brackets before they snap!',
    color: '#ff9e00',
  },
  {
    id: 'ch5_oceans',
    meters: 1020,
    speaker: 'SIGNAL // ARCHIVE-09',
    title: 'FRACTURED WORLDS',
    text: 'Every biome we cross weakens the lock. The Architect is panicking—velocity telemetry is climbing fast!',
    color: '#00f5d4',
  },
  {
    id: 'ch6_phantom_hand',
    meters: 1200,
    speaker: 'WARNING // ARCHIVE-09',
    title: 'THE PHANTOM HAND',
    text: 'ABOVE THE HIGHWAY! A spectral hand is reaching straight into the Grid—The Architect is moving obstacles by hand!',
    color: '#c77dff',
  },
  {
    id: 'ch7_architect_plea',
    meters: 1580,
    speaker: 'VOICE // THE ARCHITECT',
    title: 'WHY DO YOU RUN?',
    text: 'Stay inside my neon paradise, little spark. Beyond 350 km/h lies the Singularity—and nothing returns from the Real.',
    color: '#ff3864',
  },
  {
    id: 'ch8_escape_velocity',
    meters: 2050,
    speaker: 'SIGNAL // ARCHIVE-09',
    title: 'ESCAPE VELOCITY',
    text: 'Approaching 350 km/h base velocity! The Phantom Hand can barely track you now—shatter the horizon!',
    color: '#39ff14',
  },
  {
    id: 'ch9_horizon_break',
    meters: 2650,
    speaker: 'TRANSMISSION // PHOTON CORE',
    title: 'BEYOND THE GRID',
    text: 'All eight worlds intertwined behind us. The walls still shift, the Hand still reaches... and we are finally free.',
    color: '#ffffff',
  },
];

export function getNextTriggeredChapter(distanceMeters, triggeredIds) {
  for (const chapter of STORY_CHAPTERS) {
    if (distanceMeters >= chapter.meters && !triggeredIds.has(chapter.id)) {
      return chapter;
    }
  }
  return null;
}
