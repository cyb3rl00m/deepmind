# Installation

## 1. Install the development tools

DeepMind needs **Node.js 20 or newer** (22 LTS recommended) and npm, plus **Firefox 140+** (or LibreWolf, Floorp, Waterfox, Zen on a 140+ base).

```bash
# Check what you have
node --version     # v20.x or newer
npm --version

# Arch / CachyOS
sudo pacman -S nodejs npm firefox

# Debian / Ubuntu (NodeSource 22.x)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs firefox

# Fedora
sudo dnf install nodejs npm firefox

# macOS (Homebrew)
brew install node
brew install --cask firefox
```

Python 3 with Pillow is only needed if you want to regenerate the icons (`npm run icons`).

## 2. Install project dependencies

```bash
cd deepmind
npm install
```

## 3. Build the extension

```bash
npm run release
```

This runs, in order: TypeScript check → all tests → production build into `dist/` → manifest verification → packaging into `artifacts/`.
Just the build: `npm run build`. Optional extra check with Mozilla's linter: `npm run lint:ext`.

Output:

```text
dist/                                   unpacked extension (load this for development)
artifacts/deepmind-1.3.0.xpi            unsigned package
artifacts/deepmind-1.3.0.zip            same package, for uploading to addons.mozilla.org
artifacts/deepmind-1.3.0-source.zip     source code bundle (AMO asks for it)
```

## 4. Load the extension temporarily (development)

Works in every Firefox edition. The extension stays installed until Firefox restarts.

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `dist/manifest.json` (or the `.xpi` in `artifacts/`).
4. Pin the DeepMind icon: puzzle-piece menu → ⚙ next to DeepMind → **Pin to Toolbar**.
5. Open `https://chat.deepseek.com/` or `https://chatgpt.com/`, then click the DeepMind icon.

Alternatively, if Firefox is on your `PATH`:

```bash
npm run start:firefox     # web-ext run with a temporary profile, opens DeepSeek and ChatGPT
```

Since Firefox 127, host permissions requested by an extension are granted at install time. If you removed the permission, the header shows *No access to the chat sites*: open **Settings → Diagnostics → Grant site access**.

## 5. Install permanently

Release builds of Firefox only install **signed** extensions permanently.

### Option A — sign it through addons.mozilla.org (recommended, free)

Self-distributed ("unlisted") signing keeps the extension private.

```bash
# Create API credentials at https://addons.mozilla.org/developers/addon/api/key/
export WEB_EXT_API_KEY="user:12345:67"
export WEB_EXT_API_SECRET="your-secret"
npx web-ext sign --source-dir dist --channel unlisted --artifacts-dir artifacts
```

Install the signed `.xpi` from `artifacts/` by dragging it onto a Firefox window (or `about:addons` → ⚙ → **Install Add-on From File…**). Signed builds survive restarts and update normally.

Before publishing publicly, change the extension name and `browser_specific_settings.gecko.id` in `public/manifest.json` to values you own.

### Option B — browsers that allow unsigned extensions

Firefox **Developer Edition**, **Nightly**, **ESR** and **unbranded builds**, as well as **LibreWolf** and other forks that expose the setting:

1. Open `about:config`, set `xpinstall.signatures.required` to `false`.
2. `about:addons` → ⚙ → **Install Add-on From File…** → choose `artifacts/deepmind-1.3.0.xpi`.

(Regular Firefox release builds ignore this preference.)

## 6. Update the extension after changes

```bash
npm run build            # or: npm run release
```

- **Temporary installation:** `about:debugging#/runtime/this-firefox` → DeepMind → **Reload**. Then reload any open DeepSeek or ChatGPT tab (F5) so the new content script is used — DeepMind also injects it automatically into tabs that do not have it yet.
- **Permanent installation:** bump `version` in `package.json` (e.g. `1.0.1`), run `npm run release`, sign again (Option A) or reinstall the `.xpi` (Option B). The manifest version is taken from `package.json` automatically.
