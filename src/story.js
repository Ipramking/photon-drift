import { minutesToMeters } from './config.js';

// The story of PHOTON DRIFT (GAME-DESIGN §9). Each chapter unlocks the first
// time a single run gets this deep; `minute` is when a normal run gets there.
const CHAPTERS = [
  {
    id: 'ch01_signal',
    minute: 0.5,
    speaker: 'SIGNAL // ARCHIVE-09',
    title: 'SIGNAL',
    text: "You're the only light still moving on this road. Stay that way. When drifters stop, the Drift forgets them.",
    color: '#00f5ff',
  },
  {
    id: 'ch02_road_remembers',
    minute: 2,
    speaker: 'ARCHIVE-09',
    title: 'THE ROAD REMEMBERS',
    text: 'Snow, sand, sea... these were real places once. The Architect archived them and stitched them into one endless road.',
    color: '#00f5ff',
  },
  {
    id: 'ch03_two_lights',
    minute: 3.75,
    speaker: 'ARCHIVE-09',
    title: 'TWO KINDS OF LIGHT',
    text: 'Gates ahead. The Drift is made of two kinds of light. Match your phase and walls become doors.',
    color: '#ff2bd6',
  },
  {
    id: 'ch04_little_spark',
    minute: 7,
    speaker: 'THE ARCHITECT',
    title: 'LITTLE SPARK',
    text: 'Why do you run, little spark? Every road in Lumen leads back to me.',
    color: '#ff2bd6',
  },
  {
    id: 'ch05_moving_parts',
    minute: 10,
    speaker: 'ALERT // ARCHIVE-09',
    title: 'MOVING PARTS',
    text: "It's noticed you. The road is fighting back now. Watch anything that slides, sweeps or flies.",
    color: '#ffe066',
  },
  {
    id: 'ch06_the_faded',
    minute: 13,
    speaker: 'ARCHIVE-09',
    title: 'THE FADED',
    text: 'Those lights by the road were drifters. Dez, Rio, Mira... they outran everyone. Some of them are still out here.',
    color: '#00f5d4',
  },
  {
    id: 'ch07_glitch',
    minute: 16,
    speaker: 'WARNING // ARCHIVE-09',
    title: 'GLITCH',
    text: 'The Drift is cracking, and the Architect has started to cheat. Trust the flicker, not the road.',
    color: '#ff9e00',
  },
  {
    id: 'ch08_the_hands',
    minute: 20,
    speaker: 'WARNING // ARCHIVE-09',
    title: 'THE HANDS',
    text: "Above you! It's reaching into the road itself. It has never done that before. You scared it.",
    color: '#c77dff',
  },
  {
    id: 'ch09_light_debt',
    minute: 25,
    speaker: 'THE ARCHITECT',
    title: 'LIGHT DEBT',
    text: 'Lumen was going dark. I folded every road to keep the last light from leaving. You are spending it.',
    color: '#ff3864',
  },
  {
    id: 'ch10_upside_down',
    minute: 30,
    speaker: 'ARCHIVE-09',
    title: 'UPSIDE DOWN',
    text: 'The Drift is folding in on itself. Up, down, sky, road... only the next lane matters now.',
    color: '#00f5ff',
  },
  {
    id: 'ch11_echo',
    minute: 35,
    speaker: 'ECHO',
    title: 'ECHO',
    text: "I stopped running here, once. You didn't. Everything's loose now. Let me run with you.",
    color: '#c77dff',
  },
  {
    id: 'ch12_two_voices',
    minute: 40,
    speaker: 'ARCHIVE-09 // THE ARCHITECT',
    title: 'TWO VOICES',
    text: 'We were never two. I am the part of the Architect that wanted you free... and it is the part of me that was afraid.',
    color: '#ffffff',
  },
  {
    id: 'ch13_last_light',
    minute: 45,
    speaker: 'PHOTON DRIFT',
    title: 'LAST LIGHT',
    text: 'The edge. The mind that built the Drift lets go, and the road opens. You keep running anyway. Now it is your choice.',
    color: '#ffffff',
  },
];

export const STORY_CHAPTERS = CHAPTERS.map((ch) => ({ ...ch, meters: minutesToMeters(ch.minute) }));

export const STORY_IDS = new Set(STORY_CHAPTERS.map((ch) => ch.id));

export function formatChapterDepth(ch) {
  const km = ch.meters / 1000;
  const mins = Math.floor(ch.minute);
  const secs = Math.round((ch.minute - mins) * 60);
  return `~${km >= 10 ? Math.round(km) : km.toFixed(1)} KM · ${mins}:${String(secs).padStart(2, '0')}`;
}

export function getNextTriggeredChapter(distanceMeters, triggeredIds) {
  for (const chapter of STORY_CHAPTERS) {
    if (distanceMeters >= chapter.meters && !triggeredIds.has(chapter.id)) {
      return chapter;
    }
  }
  return null;
}
