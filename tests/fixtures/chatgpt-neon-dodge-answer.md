Neon Dodge will be delivered as a single-file browser game. It requires no installation, external assets, libraries, or build tools.

```
<<<DEEPMIND:TREE:START>>>
Neon-Dodge/
└── index.html
<<<DEEPMIND:TREE:END>>>
```

```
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
    <meta name="description" content="Neon Dodge - a neon arcade spaceship survival game.">
    <title>Neon Dodge | Space Survival</title>

    <style>
        :root {
            color-scheme: dark;
            --background: #070914;
            --panel: rgba(13, 17, 39, 0.91);
            --cyan: #00f5ff;
            --pink: #ff3d9a;
            --purple: #a855f7;
            --text: #edf5ff;
            --muted: #8d9bb8;
            --border: rgba(0, 245, 255, 0.22);
        }

        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }

        html,
        body {
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: var(--background);
            color: var(--text);
            font-family: "Segoe UI", Arial, sans-serif;
        }

        body {
            min-width: 280px;
        }

        button {
            font: inherit;
        }

        #game-shell {
            position: relative;
            isolation: isolate;
            width: 100%;
            height: 100vh;
            height: 100dvh;
            min-height: 420px;
            overflow: hidden;
            background:
                radial-gradient(ellipse at 50% 100%, rgba(12, 24, 58, 0.52), transparent 60%),
                #070914;
        }

        #game-canvas {
            position: absolute;
            inset: 0;
            display: block;
            width: 100%;
            height: 100%;
            touch-action: none;
            cursor: crosshair;
        }

        /* Top HUD */

        .topbar {
            position: absolute;
            z-index: 3;
            top: 0;
            left: 0;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 12px;
            width: 100%;
            padding: 22px 28px;
            pointer-events: none;
        }

        .brand {
            display: flex;
            flex-direction: column;
            gap: 3px;
            pointer-events: none;
        }

        .brand-name {
            color: var(--cyan);
            font-size: 15px;
            font-weight: 900;
            letter-spacing: 4px;
            text-shadow: 0 0 12px rgba(0, 245, 255, 0.7);
        }

        .brand-subtitle {
            color: var(--muted);
            font-size: 9px;
            letter-spacing: 2px;
            text-transform: uppercase;
        }

        .hud-center {
            position: absolute;
            top: 18px;
            left: 50%;
            display: flex;
            gap: 30px;
            transform: translateX(-50%);
        }

        .hud-item {
            min-width: 82px;
            text-align: center;
        }

        .hud-label {
            display: block;
            margin-bottom: 4px;
            color: var(--muted);
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 2px;
            text-transform: uppercase;
        }

        .hud-number {
            color: white;
            font-size: 21px;
            font-weight: 800;
            font-variant-numeric: tabular-nums;
            text-shadow: 0 0 12px rgba(0, 245, 255, 0.38);
        }

        .hud-item:first-child .hud-number {
            color: var(--cyan);
        }

        .topbar-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            pointer-events: auto;
        }

        .utility-button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 35px;
            padding: 0 12px;
            border: 1px solid rgba(0, 245, 255, 0.25);
            border-radius: 6px;
            background: rgba(0, 245, 255, 0.055);
            color: #bdeef4;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 1px;
            cursor: pointer;
            transition:
                background 160ms ease,
                border-color 160ms ease,
                box-shadow 160ms ease;
        }

        .utility-button:hover:not(:disabled) {
            border-color: var(--cyan);
            background: rgba(0, 245, 255, 0.13);
            box-shadow: 0 0 14px rgba(0, 245, 255, 0.16);
        }

        .utility-button:disabled {
            opacity: 0.35;
            cursor: not-allowed;
        }

        .utility-button[hidden] {
            display: none;
        }

        /* Bottom controls hint */

        .bottom-hint {
            position: absolute;
            z-index: 2;
            bottom: 18px;
            left: 50%;
            width: calc(100% - 32px);
            color: rgba(166, 183, 212, 0.58);
            font-size: 10px;
            letter-spacing: 1.5px;
            text-align: center;
            text-transform: uppercase;
            pointer-events: none;
            transform: translateX(-50%);
        }

        .bottom-hint strong {
            color: rgba(0, 245, 255, 0.75);
        }

        /* Start, pause and game-over screens */

        #overlay {
            position: absolute;
            z-index: 4;
            inset: 0;
            display: grid;
            place-items: center;
            padding: 24px;
            background: rgba(3, 5, 15, 0.40);
            backdrop-filter: blur(3px);
        }

        #overlay.hidden {
            display: none;
        }

        .panel {
            position: relative;
            width: min(440px, 100%);
            padding: 42px 38px 34px;
            overflow: hidden;
            border: 1px solid var(--border);
            border-radius: 16px;
            background:
                linear-gradient(145deg, rgba(17, 24, 54, 0.97), rgba(8, 11, 28, 0.97));
            box-shadow:
                0 0 0 1px rgba(0, 245, 255, 0.04),
                0 0 45px rgba(0, 245, 255, 0.09),
                0 24px 80px rgba(0, 0, 0, 0.45);
            text-align: center;
        }

        .panel::before,
        .panel::after {
            position: absolute;
            width: 90px;
            height: 90px;
            border: 1px solid rgba(0, 245, 255, 0.13);
            content: "";
            transform: rotate(45deg);
            pointer-events: none;
        }

        .panel::before {
            top: -62px;
            left: -44px;
        }

        .panel::after {
            right: -44px;
            bottom: -62px;
            border-color: rgba(255, 61, 154, 0.17);
        }

        .panel-kicker {
            margin-bottom: 13px;
            color: var(--cyan);
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 4px;
            text-transform: uppercase;
        }

        .panel h1 {
            margin-bottom: 15px;
            color: white;
            font-size: clamp(35px, 8vw, 51px);
            font-weight: 900;
            letter-spacing: -2px;
            line-height: 1;
            text-shadow:
                0 0 15px rgba(0, 245, 255, 0.3),
                0 0 35px rgba(0, 245, 255, 0.12);
        }

        .panel h1 span {
            color: var(--cyan);
        }

        .panel-description {
            max-width: 330px;
            margin: 0 auto 25px;
            color: #a9b5ce;
            font-size: 13px;
            line-height: 1.7;
        }

        .control-box {
            display: flex;
            flex-direction: column;
            gap: 12px;
            margin: 0 0 28px;
            padding: 17px;
            border: 1px solid rgba(255, 255, 255, 0.075);
            border-radius: 9px;
            background: rgba(255, 255, 255, 0.025);
        }

        .control-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }

        .control-label {
            color: var(--muted);
            font-size: 11px;
            text-align: left;
        }

        .key-group {
            display: flex;
            gap: 4px;
        }

        .key {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 25px;
            height: 25px;
            padding: 0 5px;
            border: 1px solid rgba(0, 245, 255, 0.25);
            border-radius: 4px;
            background: rgba(0, 245, 255, 0.06);
            color: var(--cyan);
            font-size: 10px;
            font-weight: 800;
            box-shadow: 0 2px 0 rgba(0, 245, 255, 0.1);
        }

        .action-button {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            min-height: 52px;
            overflow: hidden;
            border: 1px solid var(--cyan);
            border-radius: 7px;
            background: linear-gradient(110deg, #00aebc, #00e9ed);
            color: #031019;
            font-size: 13px;
            font-weight: 900;
            letter-spacing: 2px;
            text-transform: uppercase;
            box-shadow:
                0 0 15px rgba(0, 245, 255, 0.24),
                0 0 35px rgba(0, 245, 255, 0.12);
            cursor: pointer;
            transition:
                transform 150ms ease,
                box-shadow 150ms ease,
                filter 150ms ease;
        }

        .action-button:hover {
            filter: brightness(1.12);
            box-shadow:
                0 0 20px rgba(0, 245, 255, 0.42),
                0 0 50px rgba(0, 245, 255, 0.18);
            transform: translateY(-2px);
        }

        .action-button:active {
            transform: translateY(1px);
        }

        button:focus-visible {
            outline: 2px solid white;
            outline-offset: 4px;
        }

        .panel-footnote {
            margin-top: 18px;
            color: #697994;
            font-size: 10px;
            letter-spacing: 1px;
            line-height: 1.7;
        }

        .gameover-score {
            display: flex;
            justify-content: center;
            gap: 28px;
            margin: 0 0 25px;
        }

        .gameover-stat {
            display: flex;
            flex-direction: column;
            gap: 5px;
        }

        .gameover-stat span:first-child {
            color: var(--muted);
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 2px;
            text-transform: uppercase;
        }

        .gameover-stat span:last-child {
            color: var(--cyan);
            font-size: 26px;
            font-weight: 900;
            font-variant-numeric: tabular-nums;
        }

        .gameover-stat:last-child span:last-child {
            color: var(--pink);
        }

        /* Pause state */

        #overlay[data-state="pause"] .panel-kicker {
            color: var(--pink);
        }

        #overlay[data-state="pause"] .panel h1 span {
            color: var(--pink);
        }

        /* Responsive layout */

        @media (max-width: 600px) {
            .topbar {
                padding: 16px 13px;
            }

            .brand-name {
                font-size: 11px;
                letter-spacing: 2px;
            }

            .brand-subtitle {
                font-size: 8px;
                letter-spacing: 1px;
            }

            .hud-center {
                top: 64px;
                gap: 12px;
            }

            .hud-item {
                min-width: 65px;
            }

            .hud-label {
                font-size: 8px;
                letter-spacing: 1px;
            }

            .hud-number {
                font-size: 17px;
            }

            .utility-button {
                min-height: 32px;
                padding: 0 9px;
                font-size: 9px;
            }

            .panel {
                padding: 35px 22px 28px;
            }

            .panel-description {
                font-size: 12px;
            }

            .bottom-hint {
                bottom: 12px;
                font-size: 8px;
                letter-spacing: 1px;
            }
        }

        @media (max-height: 520px) {
            #game-shell {
                min-height: 360px;
            }

            .panel {
                padding: 23px 24px 20px;
            }

            .panel-kicker {
                margin-bottom: 8px;
            }

            .panel h1 {
                margin-bottom: 9px;
                font-size: 36px;
            }

            .panel-description {
                margin-bottom: 13px;
            }

            .control-box {
                gap: 6px;
                margin-bottom: 14px;
                padding: 10px;
            }

            .panel-footnote {
                margin-top: 10px;
            }

            .action-button {
                min-height: 43px;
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
    <main id="game-shell" aria-label="Neon Dodge arcade game">
        <canvas
            id="game-canvas"
            tabindex="0"
            aria-label="Game playfield. Move your spaceship with WASD, arrow keys, or by dragging on the screen."
        ></canvas>

        <header class="topbar">
            <div class="brand">
                <span class="brand-name">NEON DODGE</span>
                <span class="brand-subtitle">Space survival system</span>
            </div>

            <div class="hud-center" aria-live="polite">
                <div class="hud-item">
                    <span class="hud-label">Score</span>
                    <span class="hud-number" id="score-display">0000</span>
                </div>

                <div class="hud-item">
                    <span class="hud-label">Best</span>
                    <span class="hud-number" id="best-display">0000</span>
                </div>
            </div>

            <div class="topbar-actions">
                <button
                    class="utility-button"
                    id="pause-button"
                    type="button"
                    hidden
                    disabled
                    aria-label="Pause or resume the game"
                >
                    PAUSE
                </button>

                <button
                    class="utility-button"
                    id="mute-button"
                    type="button"
                    aria-label="Toggle sound"
                    aria-pressed="false"
                >
                    SOUND ON
                </button>
            </div>
        </header>

        <div class="bottom-hint">
            <strong>WASD</strong> / <strong>ARROWS</strong>
            &nbsp;·&nbsp; DODGE TO SURVIVE
            &nbsp;·&nbsp; <strong>ESC</strong> TO PAUSE
        </div>

        <section id="overlay" aria-labelledby="overlay-title">
            <div class="panel">
                <p class="panel-kicker" id="overlay-kicker">ARCADE SURVIVAL</p>

                <h1 id="overlay-title">
                    NEON <span>DODGE</span>
                </h1>

                <p class="panel-description" id="overlay-description">
                    Pilot your ship through a dangerous neon galaxy.
                    Dodge incoming enemies, survive as long as possible,
                    and beat your high score.
                </p>

                <div class="control-box" id="control-box">
                    <div class="control-row">
                        <span class="control-label">Move your ship</span>
                        <span class="key-group">
                            <span class="key">W</span>
                            <span class="key">A</span>
                            <span class="key">S</span>
                            <span class="key">D</span>
                        </span>
                    </div>

                    <div class="control-row">
                        <span class="control-label">Alternative controls</span>
                        <span class="key-group">
                            <span class="key">↑</span>
                            <span class="key">←</span>
                            <span class="key">↓</span>
                            <span class="key">→</span>
                        </span>
                    </div>

                    <div class="control-row">
                        <span class="control-label">Mobile / touch</span>
                        <span class="key" style="padding: 0 9px;">DRAG</span>
                    </div>
                </div>

                <div class="gameover-score" id="gameover-score" hidden>
                    <div class="gameover-stat">
                        <span>Final score</span>
                        <span id="final-score">0</span>
                    </div>

                    <div class="gameover-stat">
                        <span>Best score</span>
                        <span id="final-best">0</span>
                    </div>
                </div>

                <button class="action-button" id="primary-button" type="button">
                    START GAME
                </button>

                <p class="panel-footnote" id="overlay-footnote">
                    PRESS ENTER OR SPACE TO BEGIN
                    <br>
                    Avoid everything. Trust nothing.
                </p>
            </div>
        </section>
    </main>

    <script>
        "use strict";

        // ------------------------------------------------------------
        // DOM REFERENCES
        // ------------------------------------------------------------

        const canvas = document.getElementById("game-canvas");
        const ctx = canvas.getContext("2d");

        const scoreDisplay = document.getElementById("score-display");
        const bestDisplay = document.getElementById("best-display");
        const muteButton = document.getElementById("mute-button");
        const pauseButton = document.getElementById("pause-button");
        const primaryButton = document.getElementById("primary-button");

        const overlay = document.getElementById("overlay");
        const overlayKicker = document.getElementById("overlay-kicker");
        const overlayTitle = document.getElementById("overlay-title");
        const overlayDescription = document.getElementById("overlay-description");
        const overlayFootnote = document.getElementById("overlay-footnote");
        const controlBox = document.getElementById("control-box");
        const gameoverScore = document.getElementById("gameover-score");
        const finalScore = document.getElementById("final-score");
        const finalBest = document.getElementById("final-best");

        // ------------------------------------------------------------
        // CONSTANTS AND GAME STATE
        // ------------------------------------------------------------

        const HIGH_SCORE_KEY = "neon-dodge-high-score-v1";

        const COLORS = {
            cyan: "#00f5ff",
            pink: "#ff3d9a",
            purple: "#a855f7",
            orange: "#ffb347",
            white: "#edf5ff"
        };

        const MOVEMENT_KEYS = new Set([
            "w",
            "a",
            "s",
            "d",
            "arrowup",
            "arrowdown",
            "arrowleft",
            "arrowright"
        ]);

        let width = 0;
        let height = 0;
        let pixelRatio = 1;

        let mode = "ready";
        let score = 0;
        let highScore = loadHighScore();
        let elapsed = 0;
        let spawnTimer = 0;
        let nextMilestone = 100;

        let player = null;
        let enemies = [];
        let particles = [];
        let stars = [];

        let lastFrameTime = 0;
        let muted = false;
        let audioContext = null;

        const pressedKeys = new Set();

        let activePointerId = null;
        let pointerTarget = null;

        // ------------------------------------------------------------
        // GENERAL HELPERS
        // ------------------------------------------------------------

        function clamp(value, min, max) {
            return Math.max(min, Math.min(max, value));
        }

        function randomBetween(min, max) {
            return min + Math.random() * (max - min);
        }

        function getGameScale() {
            return clamp(Math.min(width, height) / 650, 0.75, 1.25);
        }

        // ------------------------------------------------------------
        // HIGH SCORE STORAGE
        // ------------------------------------------------------------

        function loadHighScore() {
            try {
                const stored = Number.parseInt(
                    localStorage.getItem(HIGH_SCORE_KEY) || "0",
                    10
                );

                return Number.isFinite(stored) ? Math.max(0, stored) : 0;
            } catch (error) {
                console.warn("Unable to read the saved high score:", error);
                return 0;
            }
        }

        function saveHighScore() {
            try {
                localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
            } catch (error) {
                console.warn("Unable to save the high score:", error);
            }
        }

        function updateHUD() {
            const displayedScore = Math.floor(score);

            scoreDisplay.textContent = String(displayedScore).padStart(4, "0");
            bestDisplay.textContent = String(highScore).padStart(4, "0");
        }

        // ------------------------------------------------------------
        // AUDIO ENGINE - WEB AUDIO API
        // ------------------------------------------------------------

        function initializeAudio() {
            if (muted) {
                return;
            }

            if (audioContext) {
                if (audioContext.state === "suspended") {
                    audioContext.resume().catch(error => {
                        console.warn("Unable to resume audio:", error);
                    });
                }

                return;
            }

            const AudioContextClass =
                window.AudioContext || window.webkitAudioContext;

            if (!AudioContextClass) {
                return;
            }

            try {
                audioContext = new AudioContextClass();

                if (audioContext.state === "suspended") {
                    audioContext.resume().catch(error => {
                        console.warn("Unable to start audio:", error);
                    });
                }
            } catch (error) {
                console.warn("Unable to initialize audio:", error);
                audioContext = null;
            }
        }

        function playTone(
            frequency,
            duration = 0.1,
            type = "sine",
            volume = 0.035,
            delay = 0
        ) {
            if (muted) {
                return;
            }

            initializeAudio();

            if (!audioContext) {
                return;
            }

            try {
                const now = audioContext.currentTime + delay;

                const oscillator = audioContext.createOscillator();
                const gain = audioContext.createGain();

                oscillator.type = type;
                oscillator.frequency.setValueAtTime(frequency, now);
                oscillator.frequency.exponentialRampToValueAtTime(
                    Math.max(30, frequency * 0.55),
                    now + duration
                );

                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
                gain.gain.exponentialRampToValueAtTime(
                    0.0001,
                    now + duration
                );

                oscillator.connect(gain);
                gain.connect(audioContext.destination);

                oscillator.start(now);
                oscillator.stop(now + duration + 0.015);
            } catch (error) {
                console.warn("Unable to play sound effect:", error);
            }
        }

        function playStartSound() {
            playTone(440, 0.13, "sine", 0.035);
            playTone(660, 0.16, "sine", 0.035, 0.12);
            playTone(880, 0.2, "sine", 0.035, 0.24);
        }

        function playCollisionSound() {
            playTone(190, 0.22, "sawtooth", 0.065);
            playTone(95, 0.34, "triangle", 0.045, 0.12);
        }

        function playMilestoneSound() {
            playTone(740, 0.08, "sine", 0.022);
        }

        function updateMuteButton() {
            muteButton.textContent = muted ? "SOUND OFF" : "SOUND ON";
            muteButton.setAttribute("aria-pressed", String(muted));
        }

        muteButton.addEventListener("click", () => {
            muted = !muted;
            updateMuteButton();

            if (!muted) {
                initializeAudio();
                playTone(550, 0.07, "sine", 0.025);
            }
        });

        // ------------------------------------------------------------
        // CANVAS AND RESPONSIVE RESIZING
        // ------------------------------------------------------------

        function resizeCanvas() {
            const rect = canvas.getBoundingClientRect();

            width = Math.max(1, rect.width);
            height = Math.max(1, rect.height);

            pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

            canvas.width = Math.round(width * pixelRatio);
            canvas.height = Math.round(height * pixelRatio);

            ctx.setTransform(
                pixelRatio,
                0,
                0,
                pixelRatio,
                0,
                0
            );

            createStars();

            if (player) {
                const scale = getGameScale();

                player.size = clamp(
                    Math.min(width, height) * 0.028,
                    12,
                    19
                );

                player.speed = 380 * scale;

                player.x = clamp(
                    player.x,
                    player.size + 8,
                    width - player.size - 8
                );

                player.y = clamp(
                    player.y,
                    height * 0.40,
                    height - player.size - 18
                );
            }
        }

        window.addEventListener("resize", resizeCanvas);

        // ------------------------------------------------------------
        // BACKGROUND STARS
        // ------------------------------------------------------------

        function createStars() {
            const starCount = clamp(
                Math.floor((width * height) / 8500),
                45,
                160
            );

            stars = [];

            for (let i = 0; i < starCount; i++) {
                stars.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    radius: randomBetween(0.4, 1.5),
                    speed: randomBetween(12, 48),
                    opacity: randomBetween(0.2, 0.85),
                    phase: Math.random() * Math.PI * 2
                });
            }
        }

        function updateStars(dt) {
            const movement = mode === "paused" ? 0 : dt;

            for (const star of stars) {
                star.y += star.speed * movement * (mode === "running" ? 1 : 0.2);

                if (star.y > height + 3) {
                    star.y = -3;
                    star.x = Math.random() * width;
                }
            }
        }

        function drawBackground(timestamp) {
            const background = ctx.createLinearGradient(0, 0, 0, height);

            background.addColorStop(0, "#050714");
            background.addColorStop(0.5, "#080d20");
            background.addColorStop(1, "#0b1027");

            ctx.fillStyle = background;
            ctx.fillRect(0, 0, width, height);

            // Atmospheric glow
            const glow = ctx.createRadialGradient(
                width * 0.5,
                height * 0.48,
                5,
                width * 0.5,
                height * 0.48,
                Math.max(width, height) * 0.7
            );

            glow.addColorStop(0, "rgba(0, 75, 110, 0.09)");
            glow.addColorStop(0.5, "rgba(48, 25, 115, 0.045)");
            glow.addColorStop(1, "rgba(0, 0, 0, 0)");

            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, width, height);

            // Stars
            for (const star of stars) {
                const twinkle =
                    0.65 + Math.sin(timestamp * 0.0015 + star.phase) * 0.25;

                ctx.globalAlpha = star.opacity * twinkle;
                ctx.fillStyle = "#d9faff";
                ctx.beginPath();
                ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.globalAlpha = 1;

            // Subtle perspective grid near the lower part of the screen
            ctx.save();

            const gridTop = height * 0.62;
            const gridGradient = ctx.createLinearGradient(
                0,
                gridTop,
                0,
                height
            );

            gridGradient.addColorStop(0, "rgba(0, 245, 255, 0)");
            gridGradient.addColorStop(1, "rgba(0, 245, 255, 0.075)");

            ctx.strokeStyle = gridGradient;
            ctx.lineWidth = 1;

            for (let i = 0; i <= 8; i++) {
                const y = gridTop + (height - gridTop) * (i / 8);

                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            }

            for (let i = -10; i <= 10; i++) {
                const bottomX = width / 2 + i * (width / 12);

                ctx.beginPath();
                ctx.moveTo(width / 2, gridTop);
                ctx.lineTo(bottomX, height);
                ctx.stroke();
            }

            ctx.restore();
        }

        // ------------------------------------------------------------
        // PLAYER SHIP
        // ------------------------------------------------------------

        function createPlayer() {
            const scale = getGameScale();
            const size = clamp(
                Math.min(width, height) * 0.028,
                12,
                19
            );

            return {
                x: width / 2,
                y: height * 0.82,
                size,
                speed: 380 * scale,
                collisionRadius: size * 0.68
            };
        }

        function updatePlayer(dt) {
            if (!player) {
                return;
            }

            if (pointerTarget) {
                const smoothness = Math.min(1, dt * 12);

                player.x += (pointerTarget.x - player.x) * smoothness;
                player.y += (pointerTarget.y - player.y) * smoothness;
            } else {
                let dx = 0;
                let dy = 0;

                if (pressedKeys.has("a") || pressedKeys.has("arrowleft")) {
                    dx -= 1;
                }

                if (pressedKeys.has("d") || pressedKeys.has("arrowright")) {
                    dx += 1;
                }

                if (pressedKeys.has("w") || pressedKeys.has("arrowup")) {
                    dy -= 1;
                }

                if (pressedKeys.has("s") || pressedKeys.has("arrowdown")) {
                    dy += 1;
                }

                const length = Math.hypot(dx, dy);

                if (length > 0) {
                    dx /= length;
                    dy /= length;

                    player.x += dx * player.speed * dt;
                    player.y += dy * player.speed * dt;
                }
            }

            const minY = Math.max(
                height * 0.40,
                player.size + 16
            );

            const maxY = height - player.size - 18;

            player.x = clamp(
                player.x,
                player.size + 9,
                width - player.size - 9
            );

            player.y = clamp(player.y, minY, maxY);
        }

        function drawPlayer(timestamp) {
            if (!player) {
                return;
            }

            const s = player.size;
            const flamePulse = 0.82 + Math.sin(timestamp * 0.025) * 0.18;

            ctx.save();
            ctx.translate(player.x, player.y);

            // Engine flame
            ctx.save();

            ctx.shadowColor = COLORS.cyan;
            ctx.shadowBlur = 20;

            const flame = ctx.createLinearGradient(
                0,
                s * 0.5,
                0,
                s * 1.9 * flamePulse
            );

            flame.addColorStop(0, "#ffffff");
            flame.addColorStop(0.22, COLORS.cyan);
            flame.addColorStop(0.7, COLORS.purple);
            flame.addColorStop(1, "rgba(168, 85, 247, 0)");

            ctx.fillStyle = flame;
            ctx.beginPath();
            ctx.moveTo(-s * 0.28, s * 0.55);
            ctx.lineTo(0, s * 1.65 * flamePulse);
            ctx.lineTo(s * 0.28, s * 0.55);
            ctx.closePath();
            ctx.fill();

            ctx.restore();

            // Ship glow
            ctx.shadowColor = COLORS.cyan;
            ctx.shadowBlur = 22;

            // Main ship shape
            const shipGradient = ctx.createLinearGradient(
                0,
                -s,
                0,
                s
            );

            shipGradient.addColorStop(0, "#ffffff");
            shipGradient.addColorStop(0.25, COLORS.cyan);
            shipGradient.addColorStop(0.7, "#137da9");
            shipGradient.addColorStop(1, COLORS.purple);

            ctx.fillStyle = shipGradient;
            ctx.strokeStyle = "#e7ffff";
            ctx.lineWidth = 1.5;

            ctx.beginPath();
            ctx.moveTo(0, -s * 1.35);
            ctx.lineTo(s * 0.93, s * 0.9);
            ctx.lineTo(0, s * 0.48);
            ctx.lineTo(-s * 0.93, s * 0.9);
            ctx.closePath();

            ctx.fill();
            ctx.stroke();

            // Cockpit
            ctx.shadowBlur = 10;
            ctx.shadowColor = "#ffffff";

            ctx.fillStyle = "#dfffff";
            ctx.beginPath();
            ctx.ellipse(
                0,
                -s * 0.1,
                s * 0.23,
                s * 0.39,
                0,
                0,
                Math.PI * 2
            );
            ctx.fill();

            // Wing details
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
            ctx.lineWidth = 1;

            ctx.beginPath();
            ctx.moveTo(-s * 0.48, s * 0.52);
            ctx.lineTo(-s * 0.12, s * 0.32);
            ctx.moveTo(s * 0.48, s * 0.52);
            ctx.lineTo(s * 0.12, s * 0.32);
            ctx.stroke();

            ctx.restore();
        }

        // ------------------------------------------------------------
        // ENEMIES AND OBSTACLES
        // ------------------------------------------------------------

        const ENEMY_COLORS = [
            COLORS.pink,
            COLORS.orange,
            COLORS.purple,
            "#ff5d5d"
        ];

        function createEnemy() {
            const scale = getGameScale();

            const radius = randomBetween(13, 25) * scale;
            const sides = 5 + Math.floor(Math.random() * 4);

            const vertices = [];

            for (let i = 0; i < sides; i++) {
                vertices.push(
                    radius * randomBetween(0.78, 1.15)
                );
            }

            const color =
                ENEMY_COLORS[
                    Math.floor(Math.random() * ENEMY_COLORS.length)
                ];

            return {
                x: randomBetween(radius + 4, Math.max(radius + 5, width - radius - 4)),
                y: -radius - 10,
                radius,
                color,
                vertices,
                sides,
                rotation: randomBetween(0, Math.PI * 2),
                spin: randomBetween(-2.2, 2.2),
                speed: (145 + elapsed * 3.2 + randomBetween(0, 75)) * scale
            };
        }

        function spawnEnemy() {
            enemies.push(createEnemy());
        }

        function drawEnemy(enemy) {
            ctx.save();

            ctx.translate(enemy.x, enemy.y);
            ctx.rotate(enemy.rotation);

            ctx.shadowColor = enemy.color;
            ctx.shadowBlur = 17;

            // Outer glowing body
            const bodyGradient = ctx.createRadialGradient(
                -enemy.radius * 0.3,
                -enemy.radius * 0.4,
                1,
                0,
                0,
                enemy.radius * 1.3
            );

            bodyGradient.addColorStop(0, "#ffffff");
            bodyGradient.addColorStop(0.15, enemy.color);
            bodyGradient.addColorStop(0.55, "#451d51");
            bodyGradient.addColorStop(1, "#120e28");

            ctx.fillStyle = bodyGradient;
            ctx.strokeStyle = enemy.color;
            ctx.lineWidth = 1.5;

            ctx.beginPath();

            for (let i = 0; i < enemy.sides; i++) {
                const angle =
                    (i / enemy.sides) * Math.PI * 2 - Math.PI / 2;

                const r = enemy.vertices[i];

                const x = Math.cos(angle) * r;
                const y = Math.sin(angle) * r;

                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }

            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Inner core
            ctx.shadowBlur = 9;
            ctx.fillStyle = enemy.color;
            ctx.globalAlpha = 0.8;

            ctx.beginPath();
            ctx.arc(
                0,
                0,
                enemy.radius * 0.21,
                0,
                Math.PI * 2
            );
            ctx.fill();

            ctx.globalAlpha = 1;
            ctx.restore();
        }

        // ------------------------------------------------------------
        // PARTICLES AND EXPLOSIONS
        // ------------------------------------------------------------

        function emitBurst(x, y, color, count = 18) {
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = randomBetween(50, 230);

                particles.push({
                    x,
                    y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: randomBetween(1.2, 3.4),
                    color,
                    life: randomBetween(0.3, 0.75),
                    maxLife: 0.75
                });
            }
        }

        function updateParticles(dt) {
            for (let i = particles.length - 1; i >= 0; i--) {
                const particle = particles[i];

                particle.x += particle.vx * dt;
                particle.y += particle.vy * dt;

                particle.vx *= Math.pow(0.35, dt);
                particle.vy *= Math.pow(0.35, dt);

                particle.life -= dt;

                if (particle.life <= 0) {
                    particles.splice(i, 1);
                }
            }
        }

        function drawParticles() {
            for (const particle of particles) {
                const alpha = clamp(
                    particle.life / particle.maxLife,
                    0,
                    1
                );

                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.fillStyle = particle.color;
                ctx.shadowColor = particle.color;
                ctx.shadowBlur = 12;

                ctx.beginPath();
                ctx.arc(
                    particle.x,
                    particle.y,
                    particle.radius * alpha,
                    0,
                    Math.PI * 2
                );
                ctx.fill();

                ctx.restore();
            }
        }

        // ------------------------------------------------------------
        // COLLISION DETECTION
        // ------------------------------------------------------------

        function checkCollision(enemy) {
            if (!player) {
                return false;
            }

            const dx = enemy.x - player.x;
            const dy = enemy.y - player.y;

            const combinedRadius =
                enemy.radius * 0.72 + player.collisionRadius;

            return (
                dx * dx + dy * dy <
                combinedRadius * combinedRadius
            );
        }

        // ------------------------------------------------------------
        // OVERLAY AND GAME STATE
        // ------------------------------------------------------------

        function showOverlay(
            state,
            kicker,
            title,
            description,
            buttonLabel,
            footnote
        ) {
            overlay.dataset.state = state;

            overlayKicker.textContent = kicker;
            overlayTitle.textContent = title;
            overlayDescription.textContent = description;
            primaryButton.textContent = buttonLabel;
            overlayFootnote.innerHTML = footnote;

            controlBox.hidden = state !== "ready";
            gameoverScore.hidden = state !== "gameover";

            overlay.classList.remove("hidden");
        }

        function hideOverlay() {
            overlay.classList.add("hidden");
        }

        function syncPauseButton() {
            const visible = mode === "running" || mode === "paused";

            pauseButton.hidden = !visible;
            pauseButton.disabled = !visible;
            pauseButton.textContent =
                mode === "paused" ? "RESUME" : "PAUSE";
        }

        function startGame() {
            initializeAudio();

            score = 0;
            elapsed = 0;
            spawnTimer = 0;
            nextMilestone = 100;

            enemies = [];
            particles = [];

            pressedKeys.clear();
            pointerTarget = null;
            activePointerId = null;

            player = createPlayer();

            mode = "running";

            syncPauseButton();
            updateHUD();
            hideOverlay();

            playStartSound();

            lastFrameTime = performance.now();

            try {
                canvas.focus({ preventScroll: true });
            } catch (error) {
                canvas.focus();
            }
        }

        function pauseGame() {
            if (mode !== "running") {
                return;
            }

            mode = "paused";

            pressedKeys.clear();
            pointerTarget = null;
            activePointerId = null;

            syncPauseButton();

            showOverlay(
                "pause",
                "PILOT ON STANDBY",
                "PAUSED",
                "Your ship is safe for now. Take a breath and prepare for the next wave.",
                "RESUME GAME",
                "PRESS ESC OR ENTER TO RESUME"
            );
        }

        function resumeGame() {
            if (mode !== "paused") {
                return;
            }

            initializeAudio();

            mode = "running";
            syncPauseButton();
            hideOverlay();

            lastFrameTime = performance.now();

            playTone(520, 0.08, "sine", 0.025);
        }

        function endGame() {
            if (mode !== "running") {
                return;
            }

            mode = "gameover";

            pressedKeys.clear();
            pointerTarget = null;
            activePointerId = null;

            const finalValue = Math.floor(score);

            if (finalValue > highScore) {
                highScore = finalValue;
                saveHighScore();
            }

            updateHUD();
            syncPauseButton();

            playCollisionSound();

            showOverlay(
                "gameover",
                "SIGNAL LOST",
                "GAME OVER",
                "Your spacecraft has been destroyed. Every run is another chance to beat your record.",
                "PLAY AGAIN",
                "PRESS ENTER OR SPACE TO TRY AGAIN"
            );

            finalScore.textContent = String(finalValue);
            finalBest.textContent = String(highScore);

            if (player) {
                emitBurst(
                    player.x,
                    player.y,
                    COLORS.cyan,
                    32
                );
            }
        }

        function primaryAction() {
            if (mode === "paused") {
                resumeGame();
            } else if (mode === "ready" || mode === "gameover") {
                startGame();
            }
        }

        primaryButton.addEventListener("click", primaryAction);

        pauseButton.addEventListener("click", () => {
            if (mode === "running") {
                pauseGame();
            } else if (mode === "paused") {
                resumeGame();
            }
        });

        // ------------------------------------------------------------
        // INPUT: KEYBOARD
        // ------------------------------------------------------------

        window.addEventListener("keydown", event => {
            const key = event.key.toLowerCase();

            if (
                key === " " ||
                key.startsWith("arrow")
            ) {
                event.preventDefault();
            }

            if (key === "escape") {
                if (mode === "running") {
                    pauseGame();
                } else if (mode === "paused") {
                    resumeGame();
                }

                return;
            }

            if (
                (key === "enter" || key === " ") &&
                mode !== "running"
            ) {
                if (!event.repeat) {
                    primaryAction();
                }

                return;
            }

            if (MOVEMENT_KEYS.has(key) && mode === "running") {
                pressedKeys.add(key);
            }
        });

        window.addEventListener("keyup", event => {
            pressedKeys.delete(event.key.toLowerCase());
        });

        window.addEventListener("blur", () => {
            if (mode === "running") {
                pauseGame();
            }

            pressedKeys.clear();
        });

        document.addEventListener("visibilitychange", () => {
            if (document.hidden && mode === "running") {
                pauseGame();
            }
        });

        // ------------------------------------------------------------
        // INPUT: MOUSE AND TOUCH
        // ------------------------------------------------------------

        function updatePointerTarget(event) {
            const rect = canvas.getBoundingClientRect();

            const pointerX =
                ((event.clientX - rect.left) / rect.width) * width;

            const pointerY =
                ((event.clientY - rect.top) / rect.height) * height;

            pointerTarget = {
                x: clamp(
                    pointerX,
                    player.size + 9,
                    width - player.size - 9
                ),
                y: clamp(
                    pointerY,
                    Math.max(height * 0.40, player.size + 16),
                    height - player.size - 18
                )
            };
        }

        canvas.addEventListener("pointerdown", event => {
            if (mode !== "running" || !player) {
                return;
            }

            activePointerId = event.pointerId;

            try {
                canvas.setPointerCapture(event.pointerId);
            } catch (error) {
                console.warn("Pointer capture is unavailable:", error);
            }

            updatePointerTarget(event);
        });

        canvas.addEventListener("pointermove", event => {
            if (
                mode === "running" &&
                activePointerId === event.pointerId &&
                player
            ) {
                updatePointerTarget(event);
            }
        });

        function releasePointer(event) {
            if (activePointerId === event.pointerId) {
                activePointerId = null;
                pointerTarget = null;
            }
        }

        canvas.addEventListener("pointerup", releasePointer);
        canvas.addEventListener("pointercancel", releasePointer);

        // ------------------------------------------------------------
        // GAME UPDATE
        // ------------------------------------------------------------

        function updateGame(dt) {
            updateStars(dt);
            updateParticles(dt);

            if (mode !== "running") {
                return;
            }

            elapsed += dt;
            score += dt * 10;

            updateHUD();

            if (score >= nextMilestone) {
                nextMilestone += 100;
                playMilestoneSound();
            }

            updatePlayer(dt);

            // Difficulty increases gradually over time.
            const spawnInterval = Math.max(
                0.36,
                1.02 - elapsed * 0.006
            );

            spawnTimer += dt;

            while (spawnTimer >= spawnInterval) {
                spawnTimer -= spawnInterval;
                spawnEnemy();
            }

            for (let i = enemies.length - 1; i >= 0; i--) {
                const enemy = enemies[i];

                enemy.y += enemy.speed * dt;
                enemy.rotation += enemy.spin * dt;

                if (checkCollision(enemy)) {
                    emitBurst(
                        enemy.x,
                        enemy.y,
                        enemy.color,
                        20
                    );

                    endGame();
                    return;
                }

                if (enemy.y > height + enemy.radius + 20) {
                    enemies.splice(i, 1);
                }
            }
        }

        // ------------------------------------------------------------
        // RENDERING
        // ------------------------------------------------------------

        function render(timestamp) {
            drawBackground(timestamp);

            for (const enemy of enemies) {
                drawEnemy(enemy);
            }

            drawParticles();
            drawPlayer(timestamp);
        }

        // ------------------------------------------------------------
        // MAIN GAME LOOP
        // ------------------------------------------------------------

        function gameLoop(timestamp) {
            const delta = lastFrameTime
                ? (timestamp - lastFrameTime) / 1000
                : 0;

            // Limit the delta to prevent large jumps after slow frames.
            const dt = clamp(delta, 0, 0.033);

            lastFrameTime = timestamp;

            updateGame(dt);
            render(timestamp);

            requestAnimationFrame(gameLoop);
        }

        // ------------------------------------------------------------
        // INITIALIZATION
        // ------------------------------------------------------------

        function initializeGame() {
            resizeCanvas();

            player = createPlayer();

            mode = "ready";

            updateMuteButton();
            updateHUD();
            syncPauseButton();

            showOverlay(
                "ready",
                "ARCADE SURVIVAL",
                "NEON DODGE",
                "Pilot your ship through a dangerous neon galaxy. Dodge incoming enemies, survive as long as possible, and beat your high score.",
                "START GAME",
                "PRESS ENTER OR SPACE TO BEGIN<br>AVOID EVERYTHING. TRUST NOTHING."
            );

            lastFrameTime = performance.now();

            requestAnimationFrame(gameLoop);
        }

        initializeGame();
    </script>
</body>
</html>
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>
```

```
<<<DEEPMIND:STATUS:START>>>
PROJECT: Neon-Dodge
MESSAGE: 1
STATE: COMPLETE
FILES_IN_THIS_MESSAGE: index.html
FILES_COMPLETED_TOTAL: 1
FILES_REMAINING: none
NOTES: Single-file implementation. No external dependencies or assets.
<<<DEEPMIND:STATUS:END>>>
```

### **Completeness report**

COMPLETE

**Repository:** `Neon-Dodge`

**Files generated:** 1

| File         | Status   |
| ------------ | -------- |
| `index.html` | Complete |

Every file listed in the repository tree has been output in full. No files were omitted.

**Implemented features:**

- HTML5 Canvas rendering with neon effects and animated space background.
- WASD and arrow-key movement.
- Mouse and touchscreen drag controls.
- Randomized falling enemies with progressively increasing difficulty.
- Collision detection and game-over state.
- Live score and persistent high score using local storage.
- Start, pause, resume and restart functionality.
- Web Audio sound effects and mute toggle.
- Automatic pause when the browser tab loses visibility or focus.
- Responsive layout for desktop and mobile screens.

**Running the game in Firefox**

1. Save the generated file as `index.html`.
2. Double-click it or select **Firefox → File → Open File**.
3. Press **START GAME**.

No installation, build, compilation, server, or dependency commands are required.

**Testing:** The implementation is provided as complete source code, but I have not executed it in a Firefox browser in this session.