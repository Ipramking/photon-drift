# Mixamo download list (for M3 "Runners")

Do this whenever you have time, before M3. I can't sign in to Adobe for you. Mixamo is free with an Adobe account: <https://www.mixamo.com>.

**Where to put the files:** `C:\Users\Ifrenzy\photon-drift\assets-src\mixamo\`, with a `characters\` folder and an `animations\` folder. That folder is git-ignored, so the raw files are never committed or shared. Only the compressed models built into the game ship, which is the use Mixamo's FAQ allows. Recheck Adobe's current terms before any public release.

## 1. Characters (4 downloads)

On the **Characters** tab, pick 4 young-adult characters in everyday or sporty clothes. Avoid costumes like zombies, knights or mascots: the neon suit shader is added on top later.

| Save as | Runner | Look to pick |
|---|---|---|
| `kai.fbx` | KAI VEGA, courier (hero) | athletic man, casual or sporty |
| `dez.fbx` | DEZ OKAFOR, street racer and mechanic | athletic woman, streetwear |
| `rio.fbx` | RIO TANAKA, parkour artist | lean man, hoodie or trainers |
| `mira.fbx` | MIRA SOL, light-bending hacker | woman, techwear or jacket |

ECHO (the secret runner) reuses Kai with a glitch effect, so there's no download for it.

**Download settings for each character:**
- Format: **FBX Binary (.fbx)**
- Pose: **T-pose**

## 2. Animations (about 12 downloads)

Keep any one character selected. All Mixamo characters share the same skeleton, so one set of animations works for all four.

**Settings for every animation:**
- Format: **FBX Binary (.fbx)**
- Skin: **Without Skin**
- Frames per second: **30**
- Keyframe reduction: **none**
- If an **"In Place"** checkbox shows up, **tick it.**

Animation names on Mixamo change over time, so search with the words below and pick the one that matches the description.

| Save as | Search for | Pick the one where… |
|---|---|---|
| `run.fbx` | Running | a normal steady run |
| `sprint.fbx` | Fast Run | an all-out sprint, leaning forward |
| `jump.fbx` | Running Jump | a jump taken mid-run |
| `slide.fbx` | Slide | the character drops low and slides on the ground |
| `stumble.fbx` | Stumble *or* Hit Reaction | they trip or flinch, then keep going |
| `fall.fbx` | Falling | they fall into a hole, arms flailing |
| `knockdown.fbx` | Knocked Down *or* Dying | the run-over / game-over moment |
| `idle.fbx` | Breathing Idle | a relaxed standing idle (lobby) |
| `crouch.fbx` | Crouch Idle | a low, balanced crouch (board ride) |
| `victory.fbx` | Victory | a celebration (new record) |
| `dance.fbx` | Hip Hop Dancing | a short dance (lobby emote) |
| `wave.fbx` | Waving | a friendly wave (lobby emote) |

If you can't find an exact match, pick the closest one and tell me what you chose.

## 3. Then tell me

Say "Mixamo files are in". I'll convert them to compressed glTF, check that each runner fits the size budget (about 20k triangles, one texture set), and wire them in.
