const { app, BrowserWindow, session } = require("electron");
const path = require("node:path");
const index = path.join(__dirname, "dist/index.html");
const origin = require("node:url").pathToFileURL(index).href;
app.whenReady().then(() => {
  const win = new BrowserWindow({
    icon: path.join(__dirname, "build/icon.png"),
    width: 1240,
    height: 820,
    minWidth: 420,
    minHeight: 540,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      sandbox: true,
      contextIsolation: true,
    },
  });
  const trusted = (w) => w === win.webContents && w.getURL() === origin;
  session.defaultSession.setPermissionRequestHandler((w, p, answer, d) =>
    answer(
      trusted(w) &&
        ((p === "clipboard-sanitized-write" &&
          d.isMainFrame &&
          d.requestingUrl === origin) ||
          (p === "media" &&
            d.mediaTypes?.length === 1 &&
            d.mediaTypes[0] === "audio")),
    ),
  );
  session.defaultSession.setPermissionCheckHandler(
    (w, p, _origin, d) =>
      trusted(w) &&
      (p === "clipboard-sanitized-write" ||
        (p === "media" && d.mediaType === "audio")),
  );
  session.defaultSession.on("will-download", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  require("./vault.cjs")(win, origin);
  win.loadFile(index);
});
app.on("window-all-closed", () => app.quit());
