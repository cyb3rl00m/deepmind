Neon Dodge will be delivered as a complete GitHub-ready repository. The playable game is entirely contained in index.html; the additional JavaScript files are only for repository testing, validation, and building. No external game dependencies are required.
Repository tree
```deepmind
<<<DEEPMIND:TREE:START>>>
Neon-Dodge/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md
│   │   └── feature_request.md
│   ├── workflows/
│   │   ├── ci.yml
│   │   └── pages.yml
│   ├── dependabot.yml
│   └── pull_request_template.md
├── scripts/
│   ├── build.js
│   └── lint.js
├── tests/
│   └── game.test.js
├── .editorconfig
├── .gitattributes
├── .gitignore
├── CHANGELOG.md
├── CONTRIBUTING.md
├── index.html
├── LICENSE
├── package-lock.json
├── package.json
├── README.md
└── SECURITY.md
<<<DEEPMIND:TREE:END>>>
```
```

## Game and project files

````deepmind
<<<DEEPMIND:FILE:START>>>
PATH: index.html
TYPE: HTML
<<<DEEPMIND:CONTENT:START>>>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#070914">
  <meta name="description" content="Neon Dodge — survive the neon asteroid field.">
  <title>Neon Dodge</title>
  <style>
    :root {
      color-scheme: dark;
      --background: #070914;
      --surface: #101426;
      --surface-raised: #171d33;
      --border: rgba(130, 155, 255, 0.16);
      --text: #eef2ff;
      --muted: #8993b5;
      --cyan: #45f5ff;
      --pink: #ff4fd8;
      --purple: #9670ff;
      --danger: #ff668b;
      --glow-cyan: 0 0 22px rgba(69, 245, 255, 0.3);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    * {
      box-sizing: border-box;
    }

    body {
      min-width: 280px;
      min-height: 100vh;
      margin: 0;
      padding: 28px 18px 22px;
      color: var(--text);
      background:
        radial-gradient(ellipse at 50% -18%, rgba(80, 72, 179, 0.2), transparent 54%),
        radial-gradient(ellipse at 8% 85%, rgba(36, 110, 150, 0.09), transparent 38%),
        var(--background);
    }

    button {
      font: inherit;
    }

    .app {
      width: min(1060px, 100%);
      margin: 0 auto;
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 20px;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 13px;
      min-width: 0;
    }

    .brand-mark {
      display: grid;
      width: 43px;
      height: 43px;
      flex: 0 0 auto;
      place-items: center;
      border: 1px solid rgba(69, 245, 255, 0.38);
      border-radius: 13px;
      color: var(--cyan);
      background: rgba(69, 245, 255, 0.07);
      box-shadow: var(--glow-cyan), inset 0 0 14px rgba(69, 245, 255, 0.08);
      font-size: 23px;
    }

    .brand-name {
      margin: 0;
      font-size: clamp(18px, 3vw, 23px);
      font-weight: 850;
      letter-spacing: 0.11em;
      line-height: 1.1;
    }

    .brand-name span {
      color: var(--cyan);
    }

    .brand-subtitle {
      margin: 5px 0 0;
      color: var(--muted);
      font-size: 11px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
    }

    .status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 9px 12px;
      border: 1px solid var(--border);
      border-radius: 999px;
      color: #b6c0e8;
      background: rgba(15, 20, 39, 0.8);
      font-size: 11px;
      font-weight: 750;
      letter-spacing: 0.1em;
      white-space: nowrap;
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--cyan);
      box-shadow: 0 0 10px var(--cyan);
    }

    .game-card {
      overflow: hidden;
      padding: 14px;
      border: 1px solid var(--border);
      border-radius: 19px;
      background:
        linear-gradient(145deg, rgba(28, 36, 66, 0.68), rgba(11, 15, 30, 0.94) 56%),
        var(--surface);
      box-shadow:
        0 24px 80px rgba(0, 0, 0, 0.35),
        inset 0 1px rgba(255, 255, 255, 0.035);
    }

    .hud {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      align-items: center;
      gap: 12px;
      padding: 3px 4px 14px;
    }

    .hud-stat {
      min-width: 0;
    }

    .hud-label {
      display: block;
      margin-bottom: 4px;
      color: var(--muted);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.16em;
      text-transform: uppercase;
    }

    .hud-value {
      display: block;
      color: var(--text);
      font-size: clamp(19px, 3vw, 25px);
      font-variant-numeric: tabular-nums;
      font-weight: 800;
      letter-spacing: 0.08em;
    }

    #scoreValue {
      color: var(--cyan);
      text-shadow: 0 0 15px rgba(69, 245, 255, 0.35);
    }

    .sound-button {
      display: inline-flex;
      min-height: 39px;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 0 13px;
      border: 1px solid var(--border);
      border-radius: 10px;
      color: #dce5ff;
      background: rgba(255, 255, 255, 0.035);
      cursor: pointer;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.09em;
      transition: border-color 140ms ease, background 140ms ease, transform 140ms ease;
    }

    .sound-button:hover {
      border-color: rgba(69, 245, 255, 0.45);
      background: rgba(69, 245, 255, 0.08);
    }

    .sound-button:active {
      transform: translateY(1px);
    }

    .game-stage {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 10;
      min-height: 300px;
      max-height: 650px;
      overflow: hidden;
      border: 1px solid rgba(86, 116, 196, 0.24);
      border-radius: 13px;
      background: #080d1d;
      isolation: isolate;
    }

    #gameCanvas {
      display: block;
      width: 100%;
      height: 100%;
      outline: none;
      touch-action: none;
    }

    .overlay {
      position: absolute;
      z-index: 2;
      inset: 0;
      display: grid;
      overflow-y: auto;
      place-items: center;
      padding: 20px;
      background: rgba(5, 8, 21, 0.73);
      backdrop-filter: blur(7px);
      -webkit-backdrop-filter: blur(7px);
    }

    .overlay.is-hidden {
      display: none;
    }

    .overlay-card {
      width: min(420px, 100%);
      padding: clamp(20px, 4vw, 34px);
      border: 1px solid rgba(112, 145, 255, 0.27);
      border-radius: 17px;
      background:
        linear-gradient(145deg, rgba(29, 38, 72, 0.96), rgba(12, 17, 36, 0.98));
      box-shadow:
        0 20px 70px rgba(0, 0, 0, 0.45),
        0 0 35px rgba(69, 245, 255, 0.06);
      text-align: center;
    }

    .eyebrow {
      margin: 0 0 10px;
      color: var(--cyan);
      font-size: 10px;
      font-weight: 850;
      letter-spacing: 0.22em;
      text-transform: uppercase;
    }

    .overlay-title {
      margin: 0;
      font-size: clamp(30px, 6vw, 43px);
      font-weight: 900;
      letter-spacing: -0.045em;
      line-height: 1.05;
    }

    .overlay-title .accent {
      color: var(--cyan);
      text-shadow: 0 0 24px rgba(69, 245, 255, 0.35);
    }

    .overlay-copy {
      max-width: 320px;
      margin: 14px auto 22px;
      color: #a7b2d7;
      font-size: 14px;
      line-height: 1.65;
    }

    .primary-button {
      display: inline-flex;
      min-height: 49px;
      min-width: 180px;
      align-items: center;
      justify-content: center;
      padding: 0 23px;
      border: 1px solid rgba(69, 245, 255, 0.8);
      border-radius: 10px;
      color: #06121b;
      background: linear-gradient(105deg, #45f5ff, #8afaff);
      box-shadow: 0 0 24px rgba(69, 245, 255, 0.2);
      cursor: pointer;
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      transition: filter 140ms ease, transform 140ms ease, box-shadow 140ms ease;
    }

    .primary-button:hover {
      filter: brightness(1.1);
      box-shadow: 0 0 32px rgba(69, 245, 255, 0.35);
      transform: translateY(-1px);
    }

    .primary-button:active {
      transform: translateY(1px);
    }

    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 4px;
    }

    .game-over-title {
      color: var(--danger);
      text-shadow: 0 0 22px rgba(255, 102, 139, 0.28);
    }

    .result-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 20px 0;
    }

    .result-box {
      padding: 13px 10px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.035);
    }

    .result-box span {
      display: block;
      color: var(--muted);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.13em;
      text-transform: uppercase;
    }

    .result-box strong {
      display: block;
      margin-top: 6px;
      color: var(--cyan);
      font-size: 22px;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.08em;
    }

    .pause-title {
      color: #c4b5ff;
      text-shadow: 0 0 22px rgba(150, 112, 255, 0.3);
    }

    .touch-controls {
      display: none;
      grid-template-columns: repeat(3, 54px);
      grid-template-rows: repeat(2, 45px);
      justify-content: center;
      gap: 7px;
      margin: 13px auto 0;
    }

    .touch-button {
      display: grid;
      place-items: center;
      border: 1px solid rgba(69, 245, 255, 0.25);
      border-radius: 10px;
      color: var(--cyan);
      background: rgba(69, 245, 255, 0.055);
      font-size: 18px;
      font-weight: 800;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
    }

    .touch-button:active {
      background: rgba(69, 245, 255, 0.2);
    }

    .touch-up {
      grid-column: 2;
      grid-row: 1;
    }

    .touch-left {
      grid-column: 1;
      grid-row: 2;
    }

    .touch-down {
      grid-column: 2;
      grid-row: 2;
    }

    .touch-right {
      grid-column: 3;
      grid-row: 2;
    }

    .help-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 13px 4px 2px;
      color: var(--muted);
      font-size: 11px;
    }

    .help-row strong {
      color: #d7def7;
      font-weight: 750;
    }

    .key-hint {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    kbd {
      min-width: 23px;
      padding: 3px 5px;
      border: 1px solid rgba(146, 164, 225, 0.26);
      border-radius: 5px;
      color: #d9e3ff;
      background: rgba(255, 255, 255, 0.045);
      font: inherit;
      font-size: 10px;
      text-align: center;
    }

    .footer {
      padding: 16px 3px 0;
      color: #65708f;
      font-size: 10px;
      letter-spacing: 0.08em;
      text-align: center;
      text-transform: uppercase;
    }

    @media (pointer: coarse) {
      .touch-controls {
        display: grid;
      }

      .help-row {
        justify-content: center;
      }
    }

    @media (max-width: 560px) {
      body {
        padding: 16px 10px 18px;
      }

      .topbar {
        margin-bottom: 13px;
      }

      .brand-mark {
        width: 37px;
        height: 37px;
        border-radius: 11px;
      }

      .brand-subtitle {
        font-size: 9px;
      }

      .status {
        padding: 7px 9px;
        font-size: 9px;
      }

      .game-card {
        padding: 9px;
        border-radius: 14px;
      }

      .hud {
        gap: 7px;
        padding-bottom: 10px;
      }

      .sound-button {
        min-height: 35px;
        padding: 0 9px;
        font-size: 9px;
      }

      .game-stage {
        min-height: 300px;
      }

      .help-row {
        font-size: 10px;
      }
    }

    @media (max-width: 350px) {
      .status {
        display: none;
      }

      .game-stage {
        min-height: 280px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *,
      *::before,
      *::after {
        scroll-behavior: auto !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <main class="app">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">✦</div>
        <div>
          <h1 class="brand-name">NEON <span>DODGE</span></h1>
          <p class="brand-subtitle">Survive the asteroid field</p>
        </div>
      </div>
      <div class="status">
        <span class="status-dot" aria-hidden="true"></span>
        ARCADE MODE
      </div>
    </header>

    <section class="game-card" aria-label="Neon Dodge game">
      <div class="hud">
        <div class="hud-stat">
          <span class="hud-label">Current score</span>
          <strong class="hud-value" id="scoreValue">00000</strong>
        </div>
        <div class="hud-stat">
          <span class="hud-label">Best score</span>
          <strong class="hud-value" id="bestValue">00000</strong>
        </div>
        <button
          class="sound-button"
          id="soundButton"
          type="button"
          aria-pressed="false"
          title="Mute sound"
        >
          <span aria-hidden="true">♫</span>
          <span id="soundLabel">SOUND ON</span>
        </button>
      </div>

      <div class="game-stage">
        <canvas
          id="gameCanvas"
          tabindex="0"
          role="img"
          aria-label="Game field. Move your spaceship with WASD or the arrow keys and avoid falling enemies."
        ></canvas>

        <section class="overlay" id="startOverlay" aria-labelledby="startTitle">
          <div class="overlay-card">
            <p class="eyebrow">Pilot, prepare for launch</p>
            <h2 class="overlay-title" id="startTitle">NEON <span class="accent">DODGE</span></h2>
            <p class="overlay-copy">
              The asteroid field is getting unstable. Dodge everything that falls from above
              and survive for as long as you can.
            </p>
            <button class="primary-button" id="startButton" type="button">Start game</button>
          </div>
        </section>

        <section class="overlay is-hidden" id="gameOverOverlay" aria-labelledby="gameOverTitle" aria-live="polite">
          <div class="overlay-card">
            <p class="eyebrow">Your flight has ended</p>
            <h2 class="overlay-title game-over-title" id="gameOverTitle">GAME OVER</h2>
            <p class="overlay-copy">You hit an incoming object. Ready for another run?</p>
            <div class="result-grid">
              <div class="result-box">
                <span>Your score</span>
                <strong id="finalScore">00000</strong>
              </div>
              <div class="result-box">
                <span>Best score</span>
                <strong id="finalBest">00000</strong>
              </div>
            </div>
            <button class="primary-button" id="restartButton" type="button">Try again</button>
          </div>
        </section>

        <section class="overlay is-hidden" id="pauseOverlay" aria-labelledby="pauseTitle" aria-live="polite">
          <div class="overlay-card">
            <p class="eyebrow">Flight controls suspended</p>
            <h2 class="overlay-title pause-title" id="pauseTitle">PAUSED</h2>
            <p class="overlay-copy">The game paused because this tab lost focus. Return to this tab to continue.</p>
          </div>
        </section>
      </div>

      <div class="touch-controls" id="touchControls" aria-label="Touch movement controls">
        <button class="touch-button touch-up" type="button" data-key="arrowup" aria-label="Move up">↑</button>
        <button class="touch-button touch-left" type="button" data-key="arrowleft" aria-label="Move left">←</button>
        <button class="touch-button touch-down" type="button" data-key="arrowdown" aria-label="Move down">↓</button>
        <button class="touch-button touch-right" type="button" data-key="arrowright" aria-label="Move right">→</button>
      </div>

      <div class="help-row">
        <span class="key-hint">
          <strong>MOVE</strong>
          <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>
          or
          <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>
        </span>
        <span>Don't let anything touch your ship.</span>
      </div>
    </section>

    <footer class="footer">One ship · Endless obstacles · One goal: survive</footer>
  </main>

  <script>
    (() => {
      'use strict';

      const STORAGE_KEY = 'neon-dodge-high-score-v1';
      const VALID_KEYS = new Set([
        'w', 'a', 's', 'd',
        'arrowup', 'arrowleft', 'arrowdown', 'arrowright'
      ]);

      function calculateDifficulty(elapsedSeconds) {
        const elapsed = Number.isFinite(elapsedSeconds)
          ? Math.max(0, elapsedSeconds)
          : 0;

        return {
          spawnInterval: Math.max(0.34, 1.05 - elapsed * 0.012),
          speedMultiplier: 1 + Math.min(1.8, elapsed * 0.028)
        };
      }

      function createEnemy(width, elapsedSeconds, random = Math.random) {
        const safeWidth = Number.isFinite(width) ? Math.max(1, width) : 1;
        const randomSource = typeof random === 'function' ? random : Math.random;

        const sample = () => {
          const value = randomSource();
          return Number.isFinite(value)
            ? Math.min(0.999999, Math.max(0, value))
            : 0.5;
        };

        const radius = 12 + sample() * 12;
        const horizontalSpace = Math.max(0, safeWidth - radius * 2);
        const x = radius + sample() * horizontalSpace;
        const difficulty = calculateDifficulty(elapsedSeconds);
        const speed = (132 + sample() * 78) * difficulty.speedMultiplier;
        const type = sample() < 0.55 ? 'meteor' : 'shard';

        return {
          x,
          y: -radius,
          radius,
          speed,
          type,
          rotation: sample() * Math.PI * 2,
          spin: (sample() - 0.5) * 2.4
        };
      }

      function checkCollision(first, second) {
        if (!first || !second) {
          return false;
        }

        const values = [
          first.x, first.y, first.radius,
          second.x, second.y, second.radius
        ];

        if (!values.every(Number.isFinite)) {
          return false;
        }

        const dx = first.x - second.x;
        const dy = first.y - second.y;
        const combinedRadius = first.radius + second.radius;

        return dx * dx + dy * dy <= combinedRadius * combinedRadius;
      }

      function getMovementVector(keys) {
        const has = (key) => keys && typeof keys.has === 'function' && keys.has(key);

        let x = 0;
        let y = 0;

        if (has('a') || has('arrowleft')) x -= 1;
        if (has('d') || has('arrowright')) x += 1;
        if (has('w') || has('arrowup')) y -= 1;
        if (has('s') || has('arrowdown')) y += 1;

        const magnitude = Math.hypot(x, y);
        if (magnitude > 1) {
          x /= magnitude;
          y /= magnitude;
        }

        return { x, y };
      }

      function formatScore(value) {
        const safeValue = Number.isFinite(value)
          ? Math.max(0, Math.floor(value))
          : 0;

        return String(safeValue).padStart(5, '0');
      }

      window.NeonDodge = Object.freeze({
        STORAGE_KEY,
        calculateDifficulty,
        createEnemy,
        checkCollision,
        getMovementVector,
        formatScore
      });

      const canvas = document.getElementById('gameCanvas');
      const ctx = canvas.getContext('2d');
      const scoreValue = document.getElementById('scoreValue');
      const bestValue = document.getElementById('bestValue');
      const startOverlay = document.getElementById('startOverlay');
      const gameOverOverlay = document.getElementById('gameOverOverlay');
      const pauseOverlay = document.getElementById('pauseOverlay');
      const startButton = document.getElementById('startButton');
      const restartButton = document.getElementById('restartButton');
      const soundButton = document.getElementById('soundButton');
      const soundLabel = document.getElementById('soundLabel');
      const finalScore = document.getElementById('finalScore');
      const finalBest = document.getElementById('finalBest');
      const touchControls = document.getElementById('touchControls');

      const world = {
        width: 960,
        height: 600,
        pixelRatio: 1
      };

      const player = {
        x: world.width / 2,
        y: world.height - 70,
        radius: 14,
        speed: 370
      };

      let gameState = 'menu';
      let elapsed = 0;
      let score = 0;
      let highScore = loadHighScore();
      let spawnTimer = 0;
      let lastFrameTime = 0;
      let animationFrameId = 0;
      let muted = false;
      let audioContext = null;

      let enemies = [];
      let stars = [];
      let particles = [];
      const pressedKeys = new Set();

      function loadHighScore() {
        try {
          const stored = Number.parseInt(
            window.localStorage.getItem(STORAGE_KEY) || '0',
            10
          );
          return Number.isFinite(stored) ? Math.max(0, stored) : 0;
        } catch (error) {
          console.warn('Neon Dodge could not read the saved high score.', error);
          return 0;
        }
      }

      function saveHighScore(value) {
        try {
          window.localStorage.setItem(STORAGE_KEY, String(value));
        } catch (error) {
          console.warn('Neon Dodge could not save the high score.', error);
        }
      }

      function updateHud() {
        scoreValue.textContent = formatScore(score);
        bestValue.textContent = formatScore(highScore);
      }

      function showOverlay(overlay, visible) {
        overlay.classList.toggle('is-hidden', !visible);
      }

      function createStars() {
        const count = Math.max(
          55,
          Math.min(180, Math.floor((world.width * world.height) / 5500))
        );

        stars = Array.from({ length: count }, () => ({
          x: Math.random() * world.width,
          y: Math.random() * world.height,
          radius: 0.5 + Math.random() * 1.4,
          alpha: 0.25 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          speed: 8 + Math.random() * 26
        }));
      }

      function resizeCanvas() {
        const bounds = canvas.getBoundingClientRect();
        const width = Math.max(1, bounds.width || 960);
        const height = Math.max(1, bounds.height || 600);
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);

        world.width = width;
        world.height = height;
        world.pixelRatio = pixelRatio;

        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);

        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        player.x = Math.min(width - player.radius, Math.max(player.radius, player.x));
        player.y = Math.min(height - 26, Math.max(height * 0.52, player.y));

        createStars();
        drawScene(performance.now());
      }

      function drawBackground() {
        const gradient = ctx.createLinearGradient(0, 0, 0, world.height);
        gradient.addColorStop(0, '#0b1026');
        gradient.addColorStop(0.58, '#090e20');
        gradient.addColorStop(1, '#10102a');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, world.width, world.height);

        const glow = ctx.createRadialGradient(
          world.width * 0.5,
          world.height * 0.75,
          10,
          world.width * 0.5,
          world.height * 0.75,
          world.width * 0.65
        );
        glow.addColorStop(0, 'rgba(42, 105, 160, 0.14)');
        glow.addColorStop(1, 'rgba(42, 105, 160, 0)');

        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, world.width, world.height);
      }

      function drawGrid() {
        ctx.save();
        ctx.strokeStyle = 'rgba(83, 122, 205, 0.085)';
        ctx.lineWidth = 1;

        const horizon = world.height * 0.62;

        for (let index = 0; index < 8; index += 1) {
          const progress = index / 7;
          const y = horizon + progress * progress * world.height * 0.38;

          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(world.width, y);
          ctx.stroke();
        }

        for (let index = -8; index <= 8; index += 1) {
          const x = world.width / 2 + index * world.width * 0.105;

          ctx.beginPath();
          ctx.moveTo(world.width / 2, horizon);
          ctx.lineTo(x, world.height);
          ctx.stroke();
        }

        ctx.restore();
      }

      function drawStars(time) {
        for (const star of stars) {
          const twinkle = 0.75 + Math.sin(time * 0.001 + star.phase) * 0.25;

          ctx.globalAlpha = star.alpha * twinkle;
          ctx.fillStyle = '#d7eaff';
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = 1;
      }

      function drawPlayer() {
        ctx.save();
        ctx.translate(player.x, player.y);

        ctx.shadowColor = '#45f5ff';
        ctx.shadowBlur = 23;
        ctx.fillStyle = '#45f5ff';
        ctx.beginPath();
        ctx.moveTo(0, -19);
        ctx.lineTo(14, 14);
        ctx.lineTo(0, 8);
        ctx.lineTo(-14, 14);
        ctx.closePath();
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#b7ffff';
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(5, 5);
        ctx.lineTo(0, 3);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(69, 245, 255, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-5, 17);
        ctx.lineTo(0, 24 + Math.random() * 5);
        ctx.lineTo(5, 17);
        ctx.stroke();

        ctx.restore();
      }

      function drawEnemy(enemy) {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(enemy.rotation);

        const color = enemy.type === 'meteor' ? '#ff5ca8' : '#a58aff';
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = enemy.type === 'meteor'
          ? 'rgba(255, 82, 155, 0.91)'
          : 'rgba(145, 117, 255, 0.92)';
        ctx.strokeStyle = enemy.type === 'meteor' ? '#ffb2d6' : '#d0c3ff';
        ctx.lineWidth = 1.4;

        ctx.beginPath();

        if (enemy.type === 'meteor') {
          const points = 8;
          for (let index = 0; index < points; index += 1) {
            const angle = (index / points) * Math.PI * 2;
            const variation = index % 2 === 0 ? 1 : 0.78;
            const radius = enemy.radius * variation;

            if (index === 0) {
              ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
            } else {
              ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
            }
          }
        } else {
          ctx.moveTo(0, -enemy.radius * 1.15);
          ctx.lineTo(enemy.radius * 0.88, enemy.radius * 0.88);
          ctx.lineTo(-enemy.radius * 0.88, enemy.radius * 0.88);
        }

        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.moveTo(-enemy.radius * 0.34, -enemy.radius * 0.12);
        ctx.lineTo(enemy.radius * 0.22, enemy.radius * 0.25);
        ctx.stroke();

        ctx.restore();
      }

      function drawParticles() {
        for (const particle of particles) {
          ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
          ctx.fillStyle = particle.color;
          ctx.shadowColor = particle.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
      }

      function drawScene(time) {
        ctx.setTransform(
          world.pixelRatio,
          0,
          0,
          world.pixelRatio,
          0,
          0
        );

        drawBackground();
        drawGrid();
        drawStars(time);

        for (const enemy of enemies) {
          drawEnemy(enemy);
        }

        drawParticles();

        if (gameState !== 'gameover') {
          drawPlayer();
        }
      }

      function addExplosion(x, y) {
        const colors = ['#45f5ff', '#ff5ca8', '#b69bff', '#ffffff'];

        for (let index = 0; index < 26; index += 1) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 55 + Math.random() * 230;
          const life = 0.35 + Math.random() * 0.65;

          particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            radius: 1.5 + Math.random() * 3,
            color: colors[index % colors.length],
            life,
            maxLife: life
          });
        }
      }

      function ensureAudio() {
        if (muted) {
          return null;
        }

        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;

        if (!AudioContextConstructor) {
          soundButton.title = 'Web Audio is not supported by this browser.';
          return null;
        }

        try {
          if (!audioContext) {
            audioContext = new AudioContextConstructor();
          }

          if (audioContext.state === 'suspended') {
            const resumeResult = audioContext.resume();
            if (resumeResult && typeof resumeResult.catch === 'function') {
              resumeResult.catch(() => {
                soundButton.title = 'The browser blocked audio playback.';
              });
            }
          }

          return audioContext;
        } catch (error) {
          soundButton.title = 'Sound is unavailable in this browser session.';
          console.warn('Neon Dodge could not initialize audio.', error);
          return null;
        }
      }

      function playTone(frequency, duration, waveform = 'sine', volume = 0.045) {
        const audio = ensureAudio();

        if (!audio || muted) {
          return;
        }

        try {
          const oscillator = audio.createOscillator();
          const gain = audio.createGain();
          const startTime = audio.currentTime;

          oscillator.type = waveform;
          oscillator.frequency.setValueAtTime(frequency, startTime);

          gain.gain.setValueAtTime(volume, startTime);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

          oscillator.connect(gain);
          gain.connect(audio.destination);

          oscillator.start(startTime);
          oscillator.stop(startTime + duration);
        } catch (error) {
          soundButton.title = 'Sound is unavailable in this browser session.';
          console.warn('Neon Dodge could not play a sound effect.', error);
        }
      }

      function updateSoundButton() {
        soundLabel.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
        soundButton.setAttribute('aria-pressed', String(muted));
        soundButton.title = muted ? 'Turn sound on' : 'Mute sound';
      }

      function toggleSound() {
        muted = !muted;
        updateSoundButton();

        if (!muted) {
          playTone(620, 0.09, 'sine', 0.035);
        }
      }

      function startGame() {
        if (animationFrameId) {
          cancelAnimationFrame(animationFrameId);
        }

        ensureAudio();

        gameState = 'running';
        elapsed = 0;
        score = 0;
        spawnTimer = 0;
        enemies = [];
        particles = [];
        pressedKeys.clear();

        player.x = world.width / 2;
        player.y = world.height - 70;

        showOverlay(startOverlay, false);
        showOverlay(gameOverOverlay, false);
        showOverlay(pauseOverlay, false);

        updateHud();
        lastFrameTime = performance.now();

        playTone(480, 0.12, 'triangle', 0.035);
        animationFrameId = requestAnimationFrame(gameLoop);
        canvas.focus({ preventScroll: true });
      }

      function finishGame() {
        if (gameState !== 'running') {
          return;
        }

        gameState = 'gameover';
        pressedKeys.clear();
        addExplosion(player.x, player.y);

        if (animationFrameId) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = 0;
        }

        if (score > highScore) {
          highScore = score;
          saveHighScore(highScore);
        }

        finalScore.textContent = formatScore(score);
        finalBest.textContent = formatScore(highScore);
        updateHud();

        showOverlay(gameOverOverlay, true);
        playTone(105, 0.36, 'sawtooth', 0.07);
        drawScene(performance.now());
      }

      function pauseGame() {
        if (gameState !== 'running') {
          return;
        }

        gameState = 'paused';
        pressedKeys.clear();

        if (animationFrameId) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = 0;
        }

        showOverlay(pauseOverlay, true);
        drawScene(performance.now());
      }

      function resumeGame() {
        if (gameState !== 'paused' || document.hidden) {
          return;
        }

        gameState = 'running';
        showOverlay(pauseOverlay, false);
        lastFrameTime = performance.now();
        animationFrameId = requestAnimationFrame(gameLoop);
      }

      function update(deltaTime) {
        elapsed += deltaTime;
        score = Math.floor(elapsed * 10);

        const movement = getMovementVector(pressedKeys);

        player.x += movement.x * player.speed * deltaTime;
        player.y += movement.y * player.speed * deltaTime;

        player.x = Math.max(player.radius + 3, Math.min(world.width - player.radius - 3, player.x));
        player.y = Math.max(world.height * 0.5, Math.min(world.height - 27, player.y));

        for (const star of stars) {
          star.y += star.speed * deltaTime;
          if (star.y > world.height) {
            star.y = -2;
            star.x = Math.random() * world.width;
          }
        }

        const difficulty = calculateDifficulty(elapsed);
        spawnTimer += deltaTime;

        while (spawnTimer >= difficulty.spawnInterval) {
          spawnTimer -= difficulty.spawnInterval;
          enemies.push(createEnemy(world.width, elapsed));
        }

        for (const enemy of enemies) {
          enemy.y += enemy.speed * deltaTime;
          enemy.rotation += enemy.spin * deltaTime;

          if (checkCollision(
            { x: player.x, y: player.y, radius: player.radius },
            { x: enemy.x, y: enemy.y, radius: enemy.radius * 0.78 }
          )) {
            finishGame();
            return;
          }
        }

        enemies = enemies.filter((enemy) => enemy.y - enemy.radius < world.height + 8);

        for (const particle of particles) {
          particle.x += particle.vx * deltaTime;
          particle.y += particle.vy * deltaTime;
          particle.vx *= 0.985;
          particle.vy *= 0.985;
          particle.life -= deltaTime;
        }

        particles = particles.filter((particle) => particle.life > 0);

        updateHud();
      }

      function gameLoop(timestamp) {
        if (gameState !== 'running') {
          return;
        }

        const deltaTime = Math.min(
          Math.max((timestamp - lastFrameTime) / 1000, 0),
          0.05
        );

        lastFrameTime = timestamp;
        update(deltaTime);
        drawScene(timestamp);

        if (gameState === 'running') {
          animationFrameId = requestAnimationFrame(gameLoop);
        } else {
          animationFrameId = 0;
        }
      }

      function onKeyDown(event) {
        const key = String(event.key || '').toLowerCase();

        if (VALID_KEYS.has(key)) {
          event.preventDefault();
          pressedKeys.add(key);
        }
      }

      function onKeyUp(event) {
        const key = String(event.key || '').toLowerCase();
        pressedKeys.delete(key);
      }

      function bindTouchControls() {
        const buttons = touchControls.querySelectorAll('[data-key]');

        for (const button of buttons) {
          const key = button.dataset.key;

          button.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            pressedKeys.add(key);

            if (typeof button.setPointerCapture === 'function') {
              button.setPointerCapture(event.pointerId);
            }
          });

          const release = () => {
            pressedKeys.delete(key);
          };

          button.addEventListener('pointerup', release);
          button.addEventListener('pointercancel', release);
          button.addEventListener('lostpointercapture', release);
        }
      }

      startButton.addEventListener('click', startGame);
      restartButton.addEventListener('click', startGame);
      soundButton.addEventListener('click', toggleSound);

      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('keyup', onKeyUp);

      window.addEventListener('blur', () => {
        pressedKeys.clear();
        pauseGame();
      });

      window.addEventListener('focus', () => {
        if (!document.hidden && gameState === 'paused') {
          resumeGame();
        }
      });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          pauseGame();
        } else if (gameState === 'paused' && window.hasFocus()) {
          resumeGame();
        }
      });

      window.addEventListener('resize', resizeCanvas);

      bindTouchControls();
      updateHud();
      updateSoundButton();
      resizeCanvas();
    })();
  </script>
</body>
</html>
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: package.json
TYPE: JSON
<<<DEEPMIND:CONTENT:START>>>
{
  "name": "neon-dodge",
  "version": "1.0.0",
  "private": false,
  "description": "A self-contained neon arcade survival game built with HTML, CSS and vanilla JavaScript.",
  "license": "MIT",
  "engines": {
    "node": ">=22"
  },
  "scripts": {
    "lint": "node scripts/lint.js",
    "test": "node --test",
    "build": "node scripts/build.js"
  }
}
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: package-lock.json
TYPE: JSON
<<<DEEPMIND:CONTENT:START>>>
{
  "name": "neon-dodge",
  "version": "1.0.0",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "neon-dodge",
      "version": "1.0.0",
      "license": "MIT",
      "engines": {
        "node": ">=22"
      }
    }
  }
}
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: scripts/lint.js
TYPE: JavaScript
<<<DEEPMIND:CONTENT:START>>>
'use strict';

const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const htmlPath = path.join(projectRoot, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

function fail(message) {
  console.error(`Lint failed: ${message}`);
  process.exitCode = 1;
}

const scriptBlocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];

if (scriptBlocks.length !== 1) {
  fail(`Expected one inline script block, found ${scriptBlocks.length}.`);
} else {
  const attributes = scriptBlocks[0][1];

  if (/\bsrc\s*=/i.test(attributes)) {
    fail('The game script must be inline so index.html remains self-contained.');
  }

  try {
    new vm.Script(scriptBlocks[0][2], {
      filename: 'index.html:inline-script'
    });
  } catch (error) {
    fail(`The inline JavaScript does not parse: ${error.message}`);
  }
}

if (/<(?:script|link|img)\b[^>]+\b(?:src|href)\s*=\s*["']https?:\/\//i.test(html)) {
  fail('External script, stylesheet or image URLs are not permitted.');
}

const requiredIds = [
  'gameCanvas',
  'scoreValue',
  'bestValue',
  'startOverlay',
  'gameOverOverlay',
  'pauseOverlay',
  'startButton',
  'restartButton',
  'soundButton',
  'touchControls'
];

for (const id of requiredIds) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const idPattern = new RegExp(`\\bid=["']${escapedId}["']`);

  if (!idPattern.test(html)) {
    fail(`Required game element #${id} is missing.`);
  }
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

console.log('Lint passed: the game has one valid inline script and no external assets.');
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: scripts/build.js
TYPE: JavaScript
<<<DEEPMIND:CONTENT:START>>>
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const source = path.join(projectRoot, 'index.html');
const outputDirectory = path.join(projectRoot, 'dist');
const output = path.join(outputDirectory, 'index.html');

try {
  if (!fs.existsSync(source)) {
    throw new Error('index.html was not found in the repository root.');
  }

  fs.rmSync(outputDirectory, { recursive: true, force: true });
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.copyFileSync(source, output);

  console.log(`Build complete: ${path.relative(projectRoot, output)}`);
} catch (error) {
  console.error(`Build failed: ${error.message}`);
  process.exitCode = 1;
}
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: tests/game.test.js
TYPE: JavaScript
<<<DEEPMIND:CONTENT:START>>>
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];

function createCanvasContext() {
  const gradient = {
    addColorStop() {}
  };

  return new Proxy({}, {
    get(target, property) {
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return () => gradient;
      }

      if (!(property in target)) {
        target[property] = () => {};
      }

      return target[property];
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    }
  });
}

function createElement(id) {
  const listeners = new Map();
  const classes = new Set();

  const element = {
    id,
    textContent: '',
    title: '',
    disabled: false,
    dataset: {},
    style: {},
    attributes: {},
    listeners,
    classList: {
      add(name) {
        classes.add(name);
      },
      remove(name) {
        classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) {
            classes.delete(name);
            return false;
          }

          classes.add(name);
          return true;
        }

        if (force) {
          classes.add(name);
        } else {
          classes.delete(name);
        }

        return force;
      }
    },
    addEventListener(type, callback) {
      if (!listeners.has(type)) {
        listeners.set(type, []);
      }

      listeners.get(type).push(callback);
    },
    dispatch(type, event = {}) {
      for (const callback of listeners.get(type) || []) {
        callback({
          preventDefault() {},
          pointerId: 1,
          ...event
        });
      }
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
    getBoundingClientRect() {
      return { width: 960, height: 600 };
    },
    querySelectorAll() {
      return [];
    },
    focus() {},
    setPointerCapture() {}
  };

  if (id === 'gameCanvas') {
    element.getContext = () => createCanvasContext();
  }

  return element;
}

function loadGameApi() {
  assert.equal(scriptMatches.length, 1, 'index.html must contain one inline game script');

  const ids = [
    'gameCanvas',
    'scoreValue',
    'bestValue',
    'startOverlay',
    'gameOverOverlay',
    'pauseOverlay',
    'startButton',
    'restartButton',
    'soundButton',
    'soundLabel',
    'finalScore',
    'finalBest',
    'touchControls'
  ];

  const elements = new Map(ids.map((id) => [id, createElement(id)]));

  const document = {
    hidden: false,
    addEventListener() {},
    getElementById(id) {
      return elements.get(id) || null;
    }
  };

  const storage = new Map();
  const localStorage = {
    getItem(key) {
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      storage.set(key, String(value));
    }
  };

  const window = {
    devicePixelRatio: 1,
    localStorage,
    hasFocus: () => true,
    addEventListener() {},
    AudioContext: undefined,
    webkitAudioContext: undefined
  };

  const sandbox = {
    window,
    document,
    localStorage,
    performance: { now: () => 0 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    console: {
      warn() {}
    }
  };

  vm.runInNewContext(scriptMatches[0][1], sandbox, {
    filename: 'index.html:inline-script'
  });

  return window.NeonDodge;
}

test('the game exposes its testable gameplay logic', () => {
  const api = loadGameApi();

  assert.equal(typeof api.calculateDifficulty, 'function');
  assert.equal(typeof api.createEnemy, 'function');
  assert.equal(typeof api.checkCollision, 'function');
  assert.equal(typeof api.getMovementVector, 'function');
  assert.equal(typeof api.formatScore, 'function');
});

test('difficulty increases enemy speed and spawn frequency over time', () => {
  const beginning = loadGameApi().calculateDifficulty(0);
  const later = loadGameApi().calculateDifficulty(30);
  const veryLate = loadGameApi().calculateDifficulty(10000);

  assert.equal(beginning.spawnInterval, 1.05);
  assert.ok(later.spawnInterval < beginning.spawnInterval);
  assert.ok(later.speedMultiplier > beginning.speedMultiplier);
  assert.equal(veryLate.spawnInterval, 0.34);
  assert.equal(veryLate.speedMultiplier, 2.8);
});

test('difficulty safely handles invalid and negative elapsed times', () => {
  const api = loadGameApi();

  assert.deepEqual(
    { ...api.calculateDifficulty(-10) },
    { spawnInterval: 1.05, speedMultiplier: 1 }
  );

  assert.deepEqual(
    { ...api.calculateDifficulty(Number.NaN) },
    { spawnInterval: 1.05, speedMultiplier: 1 }
  );
});

test('created enemies have valid spawn positions, sizes and speeds', () => {
  const api = loadGameApi();
  const enemy = api.createEnemy(800, 0, () => 0.5);

  assert.equal(enemy.x, 400);
  assert.equal(enemy.y, -enemy.radius);
  assert.equal(enemy.radius, 18);
  assert.ok(enemy.speed > 0);
  assert.ok(enemy.x >= enemy.radius);
  assert.ok(enemy.x <= 800 - enemy.radius);
  assert.ok(['meteor', 'shard'].includes(enemy.type));
});

test('enemy speed reflects the current difficulty multiplier', () => {
  const api = loadGameApi();
  const earlyEnemy = api.createEnemy(800, 0, () => 0.5);
  const lateEnemy = api.createEnemy(800, 30, () => 0.5);

  assert.ok(lateEnemy.speed > earlyEnemy.speed);
});

test('circle collision detection includes touching boundaries', () => {
  const api = loadGameApi();
  const first = { x: 10, y: 10, radius: 5 };

  assert.equal(
    api.checkCollision(first, { x: 20, y: 10, radius: 5 }),
    true
  );

  assert.equal(
    api.checkCollision(first, { x: 21, y: 10, radius: 5 }),
    false
  );
});

test('collision detection rejects missing or invalid objects', () => {
  const api = loadGameApi();

  assert.equal(api.checkCollision(null, { x: 0, y: 0, radius: 5 }), false);
  assert.equal(
    api.checkCollision(
      { x: Number.NaN, y: 0, radius: 5 },
      { x: 0, y: 0, radius: 5 }
    ),
    false
  );
});

test('movement supports WASD and arrow keys', () => {
  const api = loadGameApi();

  assert.deepEqual(
    { ...api.getMovementVector(new Set(['w', 'd'])) },
    { x: Math.SQRT1_2, y: -Math.SQRT1_2 }
  );

  assert.deepEqual(
    { ...api.getMovementVector(new Set(['arrowleft', 'arrowdown'])) },
    { x: -Math.SQRT1_2, y: Math.SQRT1_2 }
  );
});

test('opposing movement keys cancel each other', () => {
  const api = loadGameApi();

  assert.deepEqual(
    { ...api.getMovementVector(new Set(['a', 'd', 'w', 's'])) },
    { x: 0, y: 0 }
  );
});

test('score formatting is padded and rejects invalid values', () => {
  const api = loadGameApi();

  assert.equal(api.formatScore(7), '00007');
  assert.equal(api.formatScore(12345), '12345');
  assert.equal(api.formatScore(123456), '123456');
  assert.equal(api.formatScore(-10), '00000');
  assert.equal(api.formatScore(Number.NaN), '00000');
});

test('the game document includes the required controls and overlays', () => {
  assert.match(html, /id="gameCanvas"/);
  assert.match(html, /id="startButton"/);
  assert.match(html, /id="restartButton"/);
  assert.match(html, /id="gameOverOverlay"/);
  assert.match(html, /id="pauseOverlay"/);
  assert.match(html, /id="soundButton"/);
  assert.match(html, /localStorage/);
  assert.match(html, /AudioContext/);
  assert.match(html, /visibilitychange/);
});
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .github/workflows/ci.yml
TYPE: YAML
<<<DEEPMIND:CONTENT:START>>>
name: CI

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  verify:
    name: Lint, test and build
    runs-on: ubuntu-latest

    steps:
      - name: Check out repository
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Run tests
        run: npm test

      - name: Build
        run: npm run build
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .github/workflows/pages.yml
TYPE: YAML
<<<DEEPMIND:CONTENT:START>>>
name: Deploy to GitHub Pages

on:
  push:
    branches:
      - main
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: github-pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Check out repository
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Validate game
        run: |
          npm run lint
          npm test

      - name: Build static site
        run: npm run build

      - name: Configure GitHub Pages
        uses: actions/configure-pages@v5

      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build

    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .github/dependabot.yml
TYPE: YAML
<<<DEEPMIND:CONTENT:START>>>
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly

  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .github/ISSUE_TEMPLATE/bug_report.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
---
name: Bug report
about: Report a reproducible problem in Neon Dodge
title: "[Bug]: "
labels: bug
assignees: ""
---

## Describe the bug

A clear description of what happened.

## Steps to reproduce

1. Open Neon Dodge.
2. Start a game.
3. Perform the action that causes the problem.

## Expected behaviour

Describe what you expected to happen.

## Actual behaviour

Describe what happened instead.

## Environment

- Browser and version:
- Operating system:
- Screen size:
- Input method: keyboard / touch / other

## Additional context

Include relevant console errors or screenshots, but do not include private information.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .github/ISSUE_TEMPLATE/feature_request.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
---
name: Feature request
about: Suggest an improvement to Neon Dodge
title: "[Feature]: "
labels: enhancement
assignees: ""
---

## Is your feature request related to a problem?

Describe the limitation or problem you want to solve.

## Describe the feature

Explain what you would like Neon Dodge to do.

## Proposed behaviour

Describe how the feature should work during gameplay.

## Alternatives considered

Describe any alternative solutions or features you considered.

## Additional context

Add mockups, examples or other context that would help explain the idea.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .github/pull_request_template.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
## Summary

Describe the changes and their purpose.

## Related issue

Closes #

## Type of change

- [ ] Bug fix
- [ ] Gameplay improvement
- [ ] New feature
- [ ] Visual or accessibility improvement
- [ ] Documentation or tooling

## Testing

Describe the tests performed and the browser environments checked.

- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` completes successfully.
- [ ] The game was opened and tested in Firefox.
- [ ] Keyboard controls work.
- [ ] Touch controls work, where applicable.
- [ ] Sound and mute toggle work, where supported.
- [ ] Focus-loss pausing works.

## Checklist

- [ ] I have reviewed my changes.
- [ ] I have updated the documentation.
- [ ] I have updated `CHANGELOG.md`.
- [ ] I have avoided external runtime dependencies.
- [ ] I have not introduced external assets or tracking.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .gitignore
TYPE: Text
<<<DEEPMIND:CONTENT:START>>>
# Dependencies
node_modules/

# Build output
dist/

# Test output and coverage
coverage/
.nyc_output/

# Logs
*.log
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*

# Environment and local secrets
.env
.env.*
!.env.example

# Operating systems
.DS_Store
Thumbs.db
Desktop.ini

# Editors and IDEs
.idea/
.vscode/*
!.vscode/settings.json
!.vscode/extensions.json
*.swp
*.swo
*~

# Temporary files
.tmp/
.temp/
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .editorconfig
TYPE: Text
<<<DEEPMIND:CONTENT:START>>>
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 2

[*.md]
trim_trailing_whitespace = false
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: .gitattributes
TYPE: Text
<<<DEEPMIND:CONTENT:START>>>
* text=auto eol=lf
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: CHANGELOG.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
# Changelog

All notable changes to Neon Dodge are documented here.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and uses semantic versioning.

## [1.0.0] - 2026-11-28

### Added

- Self-contained HTML5 Canvas arcade game.
- Spaceship movement using WASD and arrow keys.
- Touch-screen directional controls.
- Falling meteor and energy-shard obstacles.
- Increasing enemy speed and spawn frequency as the run progresses.
- Collision detection and game-over handling.
- Live score and locally saved high score.
- Start screen, game-over screen and restart control.
- Neon space background, glowing objects and particle effects.
- Web Audio sound effects and a mute toggle.
- Automatic pause when the browser tab loses focus.
- Responsive layout for desktop, tablet and mobile screens.
- Dependency-free tests, lint validation and static build tooling.
- GitHub Actions continuous integration and GitHub Pages deployment.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: LICENSE
TYPE: Text
<<<DEEPMIND:CONTENT:START>>>
MIT License

Copyright (c) 2026 the Neon Dodge contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: README.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
# Neon Dodge

Neon Dodge is a self-contained neon arcade survival game built with HTML5 Canvas, CSS and vanilla JavaScript.

Fly your spaceship, dodge falling meteors and energy shards, and try to beat your best survival score.

## Features

- **Canvas gameplay:** Real-time rendering with a glowing spaceship, animated space background and neon obstacles.
- **Keyboard controls:** Move with WASD or the arrow keys.
- **Touch controls:** On-screen directional buttons for touchscreen devices.
- **Increasing difficulty:** Enemies move faster and spawn more frequently as the run continues.
- **Collision detection:** Hitting an enemy ends the run.
- **Live scoring:** Your score increases while you survive.
- **High score:** Your best score is saved locally in the browser when storage is available.
- **Game screens:** Start screen, game-over screen and restart control.
- **Sound effects:** Generated with the Web Audio API, with a mute toggle.
- **Automatic pausing:** The game pauses when the browser tab loses focus and resumes when you return.
- **Responsive layout:** The game adapts to different screen sizes.
- **No runtime dependencies:** No external libraries, frameworks, images, fonts or services.

## Requirements

### Playing the game

- Firefox or another modern browser with HTML5 Canvas and JavaScript support.
- Web Audio support is required for sound effects; the game remains playable without it.
- No installation or build step is required to play.

### Development

- Node.js 22 or newer.
- npm, included with Node.js.

The game itself does not use Node.js. Node is only required for the repository's tests, lint checks and build command.

## Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_ACCOUNT/Neon-Dodge.git
cd Neon-Dodge
```

Install the project tooling:

```bash
npm ci
```

There are no third-party npm packages to install.

## Usage

### Open directly in Firefox

Open `index.html` in Firefox:

```bash
firefox index.html
```

You can also open the file from your file manager. The game runs directly from the HTML file and does not require a web server.

### Run through a local server

A local HTTP server is optional:

```bash
python3 -m http.server 8000
```

Then visit:

```text
http://localhost:8000
```

### Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move up | W / Up Arrow | Up button |
| Move down | S / Down Arrow | Down button |
| Move left | A / Left Arrow | Left button |
| Move right | D / Right Arrow | Right button |

Move in more than one direction at once to travel diagonally. Diagonal movement is normalized so it does not make the ship faster.

Use the sound button above the game field to mute or enable sound.

## Configuration

There are no required environment variables or configuration files.

The game uses browser local storage for the high score:

- Storage key: `neon-dodge-high-score-v1`
- Stored value: A non-negative numeric score.
- Clearing the browser's site data may reset the saved score.
- If browser storage is unavailable, the game still works, but the high score cannot be persisted.

Sound is enabled by default. Audio is initialized after a user interaction to comply with browser autoplay restrictions.

## Project structure

```text
Neon-Dodge/
├── .github/                 GitHub templates and automation
├── scripts/
│   ├── build.js             Copies the standalone game to dist/
│   └── lint.js              Validates the inline game script and assets
├── tests/
│   └── game.test.js         Automated gameplay logic tests
├── index.html               Complete game: HTML, CSS and JavaScript
├── package.json             Development commands and Node requirement
├── package-lock.json        Reproducible npm installation metadata
├── README.md                Project documentation
├── LICENSE                  MIT license
├── CHANGELOG.md              Release history
├── CONTRIBUTING.md           Contribution instructions
└── SECURITY.md               Vulnerability reporting policy
```

## Development

Install the development environment:

```bash
npm ci
```

Run the lint checks:

```bash
npm run lint
```

Run the automated tests:

```bash
npm test
```

Build the static site:

```bash
npm run build
```

The build produces:

```text
dist/index.html
```

The generated file is still self-contained and can be opened directly in Firefox.

### Testing in a browser

Automated tests cover the gameplay logic, including:

- Difficulty progression.
- Enemy creation and movement speed.
- Circle-based collision detection.
- WASD and arrow-key movement vectors.
- Diagonal movement normalization.
- Score formatting.
- Required game controls and browser APIs.

For a manual browser check, open `index.html` and verify keyboard movement, collisions, restart, sound, touch controls where available, and focus-loss pausing.

## GitHub Pages deployment

The repository includes a GitHub Actions workflow at `.github/workflows/pages.yml`.

To deploy:

1. Push the repository to GitHub using the `main` branch.
2. Open the repository's **Settings → Pages**.
3. Set **Source** to **GitHub Actions**.
4. Push to `main` or manually run the **Deploy to GitHub Pages** workflow from the Actions tab.

The workflow validates the game, builds `dist/` and deploys it to GitHub Pages.

The separate CI workflow runs linting, tests and the build on pushes and pull requests.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Neon Dodge is distributed under the [MIT License](LICENSE).
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: CONTRIBUTING.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
# Contributing to Neon Dodge

Thank you for considering a contribution to Neon Dodge.

The priority is to keep the game lightweight, self-contained, accessible and easy to run in Firefox.

## Development setup

Requirements:

- Node.js 22 or newer.
- npm.
- Firefox or another modern browser for manual gameplay testing.

Clone the repository and install its tooling:

```bash
git clone https://github.com/YOUR_ACCOUNT/Neon-Dodge.git
cd Neon-Dodge
npm ci
```

There are no third-party runtime or development dependencies.

## Project conventions

- Keep all game HTML, CSS and JavaScript in `index.html`.
- Use vanilla JavaScript and browser APIs.
- Do not add a framework, external library, external image, external font or runtime service.
- Keep gameplay logic testable through the `window.NeonDodge` utility API where practical.
- Use clear function and variable names.
- Use two spaces for indentation.
- Use semicolons and single quotes in JavaScript.
- Handle unavailable browser features gracefully.
- Preserve keyboard accessibility and touch support.
- Avoid introducing tracking, telemetry or network requests.

Repository tooling lives in `scripts/` and `tests/`. It must not become a runtime requirement for playing the game.

## Tests and validation

Before submitting a change, run:

```bash
npm run lint
npm test
npm run build
```

For gameplay changes, also open `index.html` in Firefox and test the relevant behaviour manually.

Check that:

- The game can still be opened directly from the filesystem.
- Keyboard controls work.
- Touch controls work where supported.
- Collision and scoring behave correctly.
- Restarting resets the run.
- Sound can be muted.
- Losing browser focus pauses the game.
- The layout remains usable at narrow viewport widths.

## Commit messages

Use the Conventional Commits style:

```text
feat: add a new obstacle type
fix: correct collision boundary handling
test: cover difficulty progression
docs: update browser instructions
refactor: simplify enemy spawning
```

Keep each commit focused on one logical change.

## Pull requests

Open a pull request against `main`. Include:

1. A clear summary of the change.
2. The reason for the change.
3. Related issue references, when applicable.
4. Tests and manual browser checks performed.
5. Screenshots or recordings for visual changes, when useful.

Before submitting, confirm:

- [ ] The change follows the project conventions.
- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` succeeds.
- [ ] Firefox gameplay has been checked for relevant changes.
- [ ] The README is updated when usage or behaviour changes.
- [ ] `CHANGELOG.md` is updated.
- [ ] No external runtime dependencies or assets were introduced.

All contributions are subject to the project's MIT license.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: SECURITY.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
# Security Policy

## Supported versions

| Version | Security updates |
|---|---|
| 1.x | Supported |

Only the latest released 1.x version receives security fixes.

## Reporting a vulnerability

Please do not report an exploitable security issue in a public GitHub issue.

Use GitHub's private vulnerability reporting feature:

1. Open the repository's **Security** tab.
2. Select **Report a vulnerability**.
3. Provide a clear description and the affected version.
4. Include reproduction steps and a proof of concept when safe to do so.
5. Explain the potential impact.

Do not include passwords, personal data or unrelated sensitive information in a report.

## Response process

The maintainers will aim to:

1. Acknowledge a private report within five business days.
2. Review the report and confirm whether it affects the project.
3. Assess severity and determine an appropriate fix.
4. Coordinate a fix and release with the reporter when practical.
5. Publish an advisory when disclosure is appropriate.

Please allow maintainers an opportunity to investigate and address a confirmed issue before publicly disclosing it.

## Security design

Neon Dodge is a local browser game. It does not require accounts, collect personal information, contact external services or load third-party assets.

The game uses browser local storage only to save the high score. Treat browser storage as local, user-controlled data; it is not a secure location for secrets.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


The game, tests, automation and documentation are now included. I’m removing repository-owner placeholders from the setup instructions so the documentation is ready to use without editing example URLs first.
<<<DEEPMIND:FILE:START>>>
PATH: README.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
# Neon Dodge

Neon Dodge is a self-contained neon arcade survival game built with HTML5 Canvas, CSS and vanilla JavaScript.

Fly your spaceship, dodge falling meteors and energy shards, and try to beat your best survival score.

## Features

- **Canvas gameplay:** Real-time rendering with a glowing spaceship, animated space background and neon obstacles.
- **Keyboard controls:** Move with WASD or the arrow keys.
- **Touch controls:** On-screen directional buttons for touchscreen devices.
- **Increasing difficulty:** Enemies move faster and spawn more frequently as the run continues.
- **Collision detection:** Hitting an enemy ends the run.
- **Live scoring:** Your score increases while you survive.
- **High score:** Your best score is saved locally in the browser when storage is available.
- **Game screens:** Start screen, game-over screen and restart control.
- **Sound effects:** Generated with the Web Audio API, with a mute toggle.
- **Automatic pausing:** The game pauses when the browser tab loses focus and resumes when you return.
- **Responsive layout:** The game adapts to different screen sizes.
- **No runtime dependencies:** No external libraries, frameworks, images, fonts or services.

## Requirements

### Playing the game

- Firefox or another modern browser with HTML5 Canvas and JavaScript support.
- Web Audio support is required for sound effects; the game remains playable without it.
- No installation or build step is required to play.

### Development

- Node.js 22 or newer.
- npm, included with Node.js.

The game itself does not use Node.js. Node is only required for the repository's tests, lint checks and build command.

## Installation

Clone or download the repository from its GitHub page. Then open a terminal in the project directory:

```bash
cd Neon-Dodge
```

Install the project tooling:

```bash
npm ci
```

There are no third-party npm packages to install.

## Usage

### Open directly in Firefox

Open `index.html` in Firefox:

```bash
firefox index.html
```

You can also open the file from your file manager. The game runs directly from the HTML file and does not require a web server.

### Run through a local server

A local HTTP server is optional:

```bash
python3 -m http.server 8000
```

Then visit:

```text
http://localhost:8000
```

### Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move up | W / Up Arrow | Up button |
| Move down | S / Down Arrow | Down button |
| Move left | A / Left Arrow | Left button |
| Move right | D / Right Arrow | Right button |

Move in more than one direction at once to travel diagonally. Diagonal movement is normalized so it does not make the ship faster.

Use the sound button above the game field to mute or enable sound.

## Configuration

There are no required environment variables or configuration files.

The game uses browser local storage for the high score:

- Storage key: `neon-dodge-high-score-v1`
- Stored value: A non-negative numeric score.
- Clearing the browser's site data may reset the saved score.
- If browser storage is unavailable, the game still works, but the high score cannot be persisted.

Sound is enabled by default. Audio is initialized after a user interaction to comply with browser autoplay restrictions.

## Project structure

```text
Neon-Dodge/
├── .github/                 GitHub templates and automation
├── scripts/
│   ├── build.js             Copies the standalone game to dist/
│   └── lint.js              Validates the inline game script and assets
├── tests/
│   └── game.test.js         Automated gameplay logic tests
├── index.html               Complete game: HTML, CSS and JavaScript
├── package.json             Development commands and Node requirement
├── package-lock.json        Reproducible npm installation metadata
├── README.md                Project documentation
├── LICENSE                  MIT license
├── CHANGELOG.md              Release history
├── CONTRIBUTING.md           Contribution instructions
└── SECURITY.md               Vulnerability reporting policy
```

## Development

Install the development environment:

```bash
npm ci
```

Run the lint checks:

```bash
npm run lint
```

Run the automated tests:

```bash
npm test
```

Build the static site:

```bash
npm run build
```

The build produces:

```text
dist/index.html
```

The generated file is still self-contained and can be opened directly in Firefox.

### Testing in a browser

Automated tests cover the gameplay logic, including:

- Difficulty progression.
- Enemy creation and movement speed.
- Circle-based collision detection.
- WASD and arrow-key movement vectors.
- Diagonal movement normalization.
- Score formatting.
- Required game controls and browser APIs.

For a manual browser check, open `index.html` and verify keyboard movement, collisions, restart, sound, touch controls where available, and focus-loss pausing.

## GitHub Pages deployment

The repository includes a GitHub Actions workflow at `.github/workflows/pages.yml`.

To deploy:

1. Push the repository to GitHub using the `main` branch.
2. Open the repository's **Settings → Pages**.
3. Set **Source** to **GitHub Actions**.
4. Push to `main` or manually run the **Deploy to GitHub Pages** workflow from the Actions tab.

The workflow validates the game, builds `dist/` and deploys it to GitHub Pages.

The separate CI workflow runs linting, tests and the build on pushes and pull requests.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Neon Dodge is distributed under the [MIT License](LICENSE).
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:FILE:START>>>
PATH: CONTRIBUTING.md
TYPE: Markdown
<<<DEEPMIND:CONTENT:START>>>
# Contributing to Neon Dodge

Thank you for considering a contribution to Neon Dodge.

The priority is to keep the game lightweight, self-contained, accessible and easy to run in Firefox.

## Development setup

Requirements:

- Node.js 22 or newer.
- npm.
- Firefox or another modern browser for manual gameplay testing.

Clone or download the repository from its GitHub page, then enter the project directory:

```bash
cd Neon-Dodge
npm ci
```

There are no third-party runtime or development dependencies.

## Project conventions

- Keep all game HTML, CSS and JavaScript in `index.html`.
- Use vanilla JavaScript and browser APIs.
- Do not add a framework, external library, external image, external font or runtime service.
- Keep gameplay logic testable through the `window.NeonDodge` utility API where practical.
- Use clear function and variable names.
- Use two spaces for indentation.
- Use semicolons and single quotes in JavaScript.
- Handle unavailable browser features gracefully.
- Preserve keyboard accessibility and touch support.
- Avoid introducing tracking, telemetry or network requests.

Repository tooling lives in `scripts/` and `tests/`. It must not become a runtime requirement for playing the game.

## Tests and validation

Before submitting a change, run:

```bash
npm run lint
npm test
npm run build
```

For gameplay changes, also open `index.html` in Firefox and test the relevant behaviour manually.

Check that:

- The game can still be opened directly from the filesystem.
- Keyboard controls work.
- Touch controls work where supported.
- Collision and scoring behave correctly.
- Restarting resets the run.
- Sound can be muted.
- Losing browser focus pauses the game.
- The layout remains usable at narrow viewport widths.

## Commit messages

Use the Conventional Commits style:

```text
feat: add a new obstacle type
fix: correct collision boundary handling
test: cover difficulty progression
docs: update browser instructions
refactor: simplify enemy spawning
```

Keep each commit focused on one logical change.

## Pull requests

Open a pull request against `main`. Include:

1. A clear summary of the change.
2. The reason for the change.
3. Related issue references, when applicable.
4. Tests and manual browser checks performed.
5. Screenshots or recordings for visual changes, when useful.

Before submitting, confirm:

- [ ] The change follows the project conventions.
- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` succeeds.
- [ ] Firefox gameplay has been checked for relevant changes.
- [ ] The README is updated when usage or behaviour changes.
- [ ] `CHANGELOG.md` is updated.
- [ ] No external runtime dependencies or assets were introduced.

All contributions are subject to the project's MIT license.
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>


<<<DEEPMIND:STATUS:START>>>
PROJECT: Neon-Dodge
MESSAGE: 1
STATE: COMPLETE
FILES_IN_THIS_MESSAGE: README.md, CONTRIBUTING.md
FILES_COMPLETED_TOTAL: 20
FILES_REMAINING: none
NOTES: Complete repository generated. README and contribution instructions contain no account-specific placeholders.
<<<DEEPMIND:STATUS:END>>>


Final completeness report

20 files generated
 Repository complete

All 20 files in the repository tree have been output in full.
File inventory
File	Status
index.html	Complete
package.json	Complete
package-lock.json	Complete
scripts/lint.js	Complete
scripts/build.js	Complete
tests/game.test.js	Complete
README.md	Complete
LICENSE	Complete
.gitignore	Complete
CHANGELOG.md	Complete
CONTRIBUTING.md	Complete
SECURITY.md	Complete
.editorconfig	Complete
.gitattributes	Complete
.github/ISSUE_TEMPLATE/bug_report.md	Complete
.github/ISSUE_TEMPLATE/feature_request.md	Complete
.github/pull_request_template.md	Complete
.github/workflows/ci.yml	Complete
.github/workflows/pages.yml	Complete
.github/dependabot.yml	Complete

Repository baseline checklist
Requirement	Result
README.md	Present
MIT LICENSE	Present
.gitignore	Present
CHANGELOG.md	Present
CONTRIBUTING.md	Present
SECURITY.md	Present
.editorconfig	Present
.gitattributes	Present
Bug report template	Present
Feature request template	Present
Pull request template	Present
Automated tests	Present
CI workflow	Present
Dependency manifest and lockfile	Present
.env.example	Not applicable — no environment variables
GitHub Pages workflow	Present
Dependabot	Present
docs/ directory	Not applicable — documentation fits in README

No separate game CSS, JavaScript modules, external assets, Dockerfile or release workflow were generated. The game is intentionally self-contained.
Installation, testing and execution
From the repository root:
npm ci
npm run lint
npm test
npm run build


Play immediately in Firefox:
firefox index.html


The GitHub Pages workflow can deploy the built game automatically after enabling Settings → Pages → Source: GitHub Actions.

Note: The repository files and workflows have been generated, but I have not executed the tests in a local Firefox or Node.js runtime during this response. The included test and CI commands provide the validation steps.