# ⚽ Kickoff Riot

**A 5v5 arcade soccer game in one static page — no build step, no network, no dependencies.**

![Kickoff Riot gameplay: two teams, live score and match clock](screenshots/1-play.png)

**Quick start (desktop)**

```sh
git clone https://github.com/pro123666/kickoff-riot.git
cd kickoff-riot
node serve.ts
```

Open **http://localhost:8080/** in Chrome. Node.js 22.18+ is required for this local server. Play with WASD or arrow keys and your mouse; no external services or game assets are required.

[Download source ZIP](https://github.com/pro123666/kickoff-riot/archive/refs/heads/main.zip) · [More projects](https://github.com/pro123666/my-portfolio)

> 中文：90 秒一局的离线 5v5 街机足球。控制红队 10 号球员，用键鼠完成跑位、射门与冲刺，AI 队友负责协作。

## The game

**Kickoff Riot** is a top-down 2D arcade football match: **RIOT FC** (you, red) versus **VOLT FC** (blue, AI) on a striped pitch with advertising boards, crowd stands, two nets, a 90-second clock and a live scoreboard. You control `#10` in red (gold ring); your four AI teammates and both keepers play the same brain as the opponent — intercept, press, pass, dribble around blockers, shoot in range, and dive at loose balls near the goal line.

- **Complete match that can end** — kickoff countdown, 90-second clock ticking down, goals with celebration and confetti, full-time stats panel (shots / saves / possession), rematch on Enter.
- **Pitch, two goals, two teams, ball, scoreboard, clock** — all drawn on a 1280×720 canvas from the game's own code.
- **Original everything** — own idea, own vector art, own names, and every sound synthesized live with WebAudio (whistle, kicks, post clang, net ripple, crowd murmur, goal horn); zero audio files.
- **Deterministic** — seeded `mulberry32` RNG and fixed-step simulation make the scripted showcase scenes repeatable. Try `?shot=play&seed=20261207` on the local server. A seed alone is not a recording of a human match.
- **Keyboard + mouse** — WASD/arrows to move, mouse to aim, left click / Space to shoot, right click / Shift to dash, P to pause, M to mute.
- **Screenshots** — `?shot=menu|kickoff|play|goal|end&seed=N` stages the real autopilot to a frame-worthy moment; the four PNGs in `screenshots/` are unedited headless-Chrome renders of this code.

## Play it

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

or open `game/index.html` with any static server. Node 22.18+ for the server; the game itself is plain static files.

## Repository layout

| Path | What it is |
| --- | --- |
| `game/` | the game — `index.html` + `src/*.js` classic scripts (config, rng, audio, input, fx, ai, world, render, shots, main) + `style.css` |
| `main.ts` | the hand-in program: copies `game/` + `screenshots/` to `/output` and writes `/output/dossier.json` via `buildDossier` |
| `vendor/makefun-game.ts` | the kit's dossier library, unchanged |
| `screenshots/` | 4 real renders (cover: `1-play.png`) |
| `shots.json` | the `?shot=` queries behind those renders |
| `serve.ts` | tiny static dev server for `game/` |

## Competition history

[![Best Soccer Game · make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/pro123666/kickoff-riot/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/pro123666/kickoff-riot/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Entered in the [Best Soccer Game competition on make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600) — see the [bounty page](https://make.fun/bounty/best-soccer-game-20261207-1600) for prizes and rules.

## License

MIT — see [LICENSE](LICENSE).
