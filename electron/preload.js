// Runs in the page before its scripts. Marks the document as the desktop app so
// CSS can enable window-chrome behaviour (drag regions, title-bar padding) that
// must not apply in a normal browser.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("hnDesktop", {
  isDesktop: true,
  platform: process.platform,
  // Display size (page zoom factor, e.g. 1.1 = 110%). Saved by the main process.
  getDisplayScale: () => ipcRenderer.invoke("display-scale:get"),
  setDisplayScale: (scale) => ipcRenderer.invoke("display-scale:set", scale),
  onDisplayScaleChange: (callback) => {
    const listener = (_event, scale) => callback(scale);
    ipcRenderer.on("display-scale:changed", listener);
    return () => ipcRenderer.removeListener("display-scale:changed", listener);
  },
  // A Windows font file's bytes (only the fonts the client's Excel bills use), or null.
  systemFont: (file) => ipcRenderer.invoke("system-font:read", file),
  // App updates (electron/updater.js): state, check now, restart to install, and changes.
  update: {
    get: () => ipcRenderer.invoke("update:get"),
    check: () => ipcRenderer.invoke("update:check"),
    install: () => ipcRenderer.invoke("update:install"),
    onChange: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on("update:state", listener);
      return () => ipcRenderer.removeListener("update:state", listener);
    },
  },
});

function markDesktop() {
  document.documentElement.dataset.desktop = process.platform;
}

if (document.documentElement) markDesktop();
else window.addEventListener("DOMContentLoaded", markDesktop, { once: true });
