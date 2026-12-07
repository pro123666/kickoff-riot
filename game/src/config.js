// Kickoff Riot — config. Every tuning number, colour and name lives here so
// the feel of the game can be adjusted without touching logic. The playfield
// is a fixed 1280x720 logical area scaled to fit the window; the sim runs a
// fixed 1/60 s step, so nothing depends on display rate or window size.
const KR_CFG = {
  W: 1280,
  H: 720,
  STEP: 1 / 60,
  MAX_FRAME: 0.25,

  // Pitch rectangle inside the logical canvas; goals hang off left/right.
  PITCH: { x: 70, y: 96, w: 1140, h: 546 },
  GOAL: { mouth: 150, depth: 46, postR: 5 },
  BOX: { depth: 150, height: 330 },      // penalty box
  BOX6: { depth: 62, height: 210 },      // six-yard box
  CIRCLE_R: 82,                          // centre circle
  CORNER_R: 18,

  MATCH_SECONDS: 90,
  KICKOFF_TIME: 1.5,
  GOAL_TIME: 2.6,

  PLAYER: {
    r: 15, speed: 252, accel: 13, sep: 30,
    dashSpeed: 565, dashTime: 0.2, dashCd: 2.1, stunTime: 0.38,
  },
  BALL: { r: 9, fric: 1.02, bounce: 0.72, maxSpeed: 940, postKick: 0.82 },
  CONTROL: { radius: 31, spring: 17, dribble: 23, pickupDelay: 0.12 },
  SHOOT: { minSpeed: 400, maxSpeed: 760, spread: 0.05 },
  PASS: { speed: 540, lead: 0.22 },
  KEEPER: {
    speed: 200, diveSpeed: 505, diveTime: 0.34, diveCd: 1.25,
    reach: 34, holdSpeed: 560, hold: 0.55, lineOff: 26,
  },
  AI: {
    think: 0.1, intercept: 0.26, shootRange: 430, shootSpread: 46,
    passRange: 420, pressDist: 300, shiftX: 0.34, shiftY: 0.3,
    attackPush: 78, defendPull: 46, jitter: 0.5,
  },

  TEAMS: [
    { name: 'RIOT FC', short: 'RIOT', kit: '#ff4757', kitDark: '#b8323f', trim: '#ffd43b', dir: 1 },
    { name: 'VOLT FC', short: 'VOLT', kit: '#3d9bff', kitDark: '#1f6cb8', trim: '#8ce99a', dir: -1 },
  ],
  NUMBERS: [
    [1, 4, 5, 7, 10],
    [1, 4, 5, 7, 10],
  ],
  // Formation anchors relative to pitch centre, team 0 attacks right;
  // team 1 anchors are the 180-degree mirror. index 0 = keeper (computed),
  // 1..3 = field players.
  ANCHORS: [
    [-200, -140],
    [-200, 140],
    [120, -170],
  ],
  // User controls home #10 (index 4 of team 0); its anchor drifts mid-high.
  USER_ANCHOR: [40, 60],

  COLORS: {
    bg: '#0b0e14',
    stands: '#141926',
    apron: '#182031',
    boardA: '#22304a',
    boardB: '#2a3a58',
    boardText: '#8fa3c8',
    stripeA: '#2f9e44',
    stripeB: '#37b24c',
    line: 'rgba(240,248,240,0.82)',
    net: 'rgba(255,255,255,0.42)',
    post: '#f1f3f5',
    ball: '#f8f9fa',
    ballSeam: '#495057',
    hudPanel: 'rgba(8,11,17,0.84)',
    hudBorder: 'rgba(255,255,255,0.14)',
    hudText: '#f5f7fa',
    hudMuted: '#9aa4b2',
    clock: '#ffd43b',
    userRing: '#ffd43b',
    confetti: ['#ffd43b', '#ff6b81', '#70d6ff', '#b8f2e6', '#ffa69e', '#8ce99a'],
  },
  WINS_KEY: 'kickoff-riot.wins',
};
