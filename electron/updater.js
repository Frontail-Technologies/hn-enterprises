// Auto-update for the Windows app, using only Node built-ins (the packaged app
// ships without node_modules). The update server hosts what `npm run dist`
// produces: latest.yml + HN-Enterprises-Setup-<version>.exe.
//
//   1. at start (and every few hours) read <feed>/latest.yml (version, file, sha512)
//   2. if newer than this app: download the installer to the temp folder and
//      verify its sha512 (a corrupt or tampered file is discarded)
//   3. the app shows it (banner + the Updates page, via the "update:*" IPC):
//      "Restart to update" runs the installer with its progress window and
//      reopens the app; otherwise it installs silently when the app is closed.
const { app, BrowserWindow, ipcMain } = require("electron");
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");

const FEED_URL = (process.env.HN_UPDATE_URL || "https://api.hnenterprises.org/desktop-updates/").replace(/\/?$/, "/");
const FIRST_CHECK_MS = 3_000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

let downloadedInstaller = null;
let checking = false;

/**
 * What the app shows: status idle | checking | up-to-date | downloading | ready | error;
 * latest = the server's version; progress = 0..100 while downloading.
 */
let state = { current: app.getVersion(), latest: null, status: "idle", progress: 0, error: null, checkedAt: null, installerUrl: null };

function setState(patch) {
  state = { ...state, ...patch };
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("update:state", state);
  }
}

function get(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const request = client.get(url, { headers: { "Cache-Control": "no-cache" }, timeout: 30_000 }, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirects > 0) {
        response.resume();
        resolve(get(new URL(response.headers.location, url).toString(), redirects - 1));
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`HTTP ${response.statusCode} for ${url}`));
        return;
      }
      resolve(response);
    });
    request.on("timeout", () => request.destroy(new Error("Update server timed out")));
    request.on("error", reject);
  });
}

async function getText(url) {
  const response = await get(url);
  const chunks = [];
  for await (const chunk of response) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/** The few fields we need from electron-builder's latest.yml. */
function parseLatestYml(text) {
  const field = (name) => (text.match(new RegExp(`^${name}:\\s*['"]?([^'"\\r\\n]+)`, "m")) || [])[1]?.trim();
  // Newer electron-builder versions list the installer only under `files:`
  // (`- url:` then `sha512:`); older ones also repeat top-level path/sha512.
  const firstFile = text.match(/^\s*-\s*url:\s*['"]?([^'"\r\n]+?)['"]?\s*[\r\n]+\s*sha512:\s*['"]?([^'"\r\n]+)/m);
  return {
    version: field("version"),
    file: field("path") || firstFile?.[1]?.trim(),
    sha512: field("sha512") || firstFile?.[2]?.trim(),
  };
}

function isNewer(candidate, current) {
  const a = String(candidate).split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
  const b = String(current).split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

async function download(url, destination, expectedSha512, onProgress = () => {}) {
  const partial = `${destination}.part`;
  const response = await get(url);
  const hash = crypto.createHash("sha512");
  const total = Number(response.headers["content-length"]) || 0;
  let received = 0;
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(partial);
    response.on("data", (chunk) => {
      hash.update(chunk);
      received += chunk.length;
      if (total) onProgress(Math.min(100, Math.round((received / total) * 100)));
    });
    response.on("error", reject);
    out.on("error", reject);
    out.on("finish", resolve);
    response.pipe(out);
  });
  if (hash.digest("base64") !== expectedSha512) {
    fs.rmSync(partial, { force: true });
    throw new Error("Downloaded update failed its checksum and was discarded");
  }
  fs.renameSync(partial, destination);
}

function runInstaller(reopen) {
  if (!downloadedInstaller) return;
  // "Restart now": the installer's own window shows the progress, and it opens the app when done
  // (one-click installer, runAfterFinish). "Later" (on quit): silent, nothing to watch.
  const args = reopen ? ["--updated"] : ["--updated", "/S"];
  spawn(downloadedInstaller, args, { detached: true, stdio: "ignore" }).unref();
  downloadedInstaller = null;
}

async function checkForUpdates() {
  if (checking) return;
  if (downloadedInstaller) {
    setState({ status: "ready" });
    return;
  }
  checking = true;
  setState({ status: "checking", error: null });
  try {
    const latest = parseLatestYml(await getText(`${FEED_URL}latest.yml`));
    if (!latest.version || !latest.file || !latest.sha512) throw new Error("The update server has no installer listed");
    const installerUrl = `${FEED_URL}${encodeURIComponent(latest.file)}`;
    setState({ latest: latest.version, installerUrl, checkedAt: new Date().toISOString() });
    if (!isNewer(latest.version, app.getVersion())) {
      setState({ status: "up-to-date" });
      return;
    }

    const destination = path.join(app.getPath("temp"), `hn-enterprises-update-${latest.version}.exe`);
    setState({ status: "downloading", progress: 0 });
    await download(installerUrl, destination, latest.sha512, (progress) => {
      if (progress !== state.progress) setState({ progress });
    });
    downloadedInstaller = destination;
    console.log(`[updater] ${latest.version} downloaded`);
    setState({ status: "ready", progress: 100 });
  } catch (error) {
    // Offline or no update server: shown on the Updates page; tried again at the next interval.
    const message = error && error.message ? error.message : String(error);
    console.warn("[updater]", message);
    setState({ status: "error", error: message, checkedAt: new Date().toISOString() });
  } finally {
    checking = false;
  }
}

/** Start checking for updates (packaged Windows builds only); the page asks and acts over IPC. */
function startAutoUpdates() {
  ipcMain.handle("update:get", () => state);
  ipcMain.handle("update:check", async () => {
    await checkForUpdates();
    return state;
  });
  ipcMain.handle("update:install", () => {
    if (!downloadedInstaller) return false;
    runInstaller(true);
    app.quit();
    return true;
  });
  if (!app.isPackaged || process.platform !== "win32") {
    setState({ status: "error", error: "Updates work in the installed Windows app only" });
    return;
  }
  setTimeout(() => void checkForUpdates(), FIRST_CHECK_MS);
  setInterval(() => void checkForUpdates(), CHECK_EVERY_MS);
  // Not restarted from the banner: install silently when the app closes; it opens updated next time.
  app.on("will-quit", () => runInstaller(false));
}

module.exports = { startAutoUpdates, parseLatestYml, isNewer, getText, download };
