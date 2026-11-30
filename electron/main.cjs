const { app, BrowserWindow } = require('electron');
const path = require('path');

let steamClient = null;
try {
  const steamworks = require('steamworks.js');
  if (typeof steamworks.electronEnableSteamOverlay === 'function') {
    steamworks.electronEnableSteamOverlay();
  }
  steamClient = steamworks.init(480);
} catch (err) {
  console.warn('[Red Dirt] Running without active Steam client:', err.message);
}

app.commandLine.appendSwitch('enable-gamepad-extensions');

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#12100e',
    title: 'Red Dirt',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
