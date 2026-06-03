const { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut, Notification, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow;
let overlayWindow = null;
let hudWindow = null;
let launcherWindow = null;
let tray;
let isQuitting = false;

const tasksFilePath = path.join(app.getPath('userData'), 'tasks.json');
const settingsFilePath = path.join(app.getPath('userData'), 'settings.json');

// Ensure storage files exist
function initStorage() {
  const dir = app.getPath('userData');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(tasksFilePath)) {
    fs.writeFileSync(tasksFilePath, JSON.stringify([]));
  }
  if (!fs.existsSync(settingsFilePath)) {
    fs.writeFileSync(settingsFilePath, JSON.stringify({ autoStart: false }));
  }
}

function loadTasks() {
  try {
    const data = fs.readFileSync(tasksFilePath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error loading tasks:', err);
    return [];
  }
}

function saveTasks(tasks) {
  try {
    fs.writeFileSync(tasksFilePath, JSON.stringify(tasks, null, 2));
    return true;
  } catch (err) {
    console.error('Error saving tasks:', err);
    return false;
  }
}

function loadSettings() {
  try {
    const data = fs.readFileSync(settingsFilePath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error loading settings:', err);
    return { autoStart: false };
  }
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(settingsFilePath, JSON.stringify(settings, null, 2));
    
    // Auto start setting logic for Windows
    const appFolder = path.dirname(process.execPath);
    const updateExe = path.resolve(appFolder, '..', 'Update.exe');
    const exeName = path.basename(process.execPath);

    // Only apply login item settings in packaged app
    if (app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: settings.autoStart,
        path: updateExe,
        args: [
          '--processStart',
          `"${exeName}"`,
          '--process-start-args',
          '"--hidden"'
        ]
      });
    } else {
      app.setLoginItemSettings({
        openAtLogin: settings.autoStart,
        path: process.execPath,
        args: [
          path.join(app.getAppPath()),
          '--hidden'
        ]
      });
    }
    return true;
  } catch (err) {
    console.error('Error saving settings:', err);
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 820,
    height: 640,
    frame: false, // frameless window
    transparent: true, // transparent window for glassmorphism
    resizable: false,
    maximizable: false,
    show: false,
    skipTaskbar: true, // Don't show in standard Windows taskbar when running in tray
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile('index.html');
  mainWindow.webContents.openDevTools({ mode: 'detach' });

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    require('electron').shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('show', () => {
    mainWindow.webContents.send('window-show');
  });
}

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function createTray() {
  const iconPath = path.join(__dirname, 'icon.png');
  tray = new Tray(iconPath);
  
  const settings = loadSettings();

  const contextMenu = Menu.buildFromTemplate([
    { 
      label: 'Show To-Do List', 
      click: () => { 
        if (mainWindow) {
          mainWindow.show(); 
          mainWindow.focus(); 
        }
      } 
    },
    { 
      label: 'Add Quick Task', 
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('focus-input');
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Start with Windows',
      type: 'checkbox',
      checked: settings.autoStart,
      click: (menuItem) => {
        const currentSettings = loadSettings();
        currentSettings.autoStart = menuItem.checked;
        saveSettings(currentSettings);
        
        // Notify the frontend settings interface
        if (mainWindow) {
          mainWindow.webContents.send('settings-changed', currentSettings);
        }
      }
    },
    { type: 'separator' },
    { 
      label: 'Quit', 
      click: () => {
        isQuitting = true;
        app.quit();
      } 
    }
  ]);

  tray.setToolTip('doList - Background Task Manager');
  tray.setContextMenu(contextMenu);

  // Left click toggles window
  tray.on('click', () => {
    toggleWindow();
  });
}

function registerShortcuts() {
  // Toggle shortcut Ctrl+Alt+T
  globalShortcut.register('Ctrl+Alt+T', () => {
    toggleWindow();
  });

  // Launcher shortcut Ctrl+Alt+Space
  globalShortcut.register('Ctrl+Alt+Space', () => {
    toggleLauncherWindow();
  });

  // HUD Interactive toggle Ctrl+Alt+H
  globalShortcut.register('Ctrl+Alt+H', () => {
    toggleHudInteractivity();
  });
}

let hudInteractive = false;
function toggleHudInteractivity() {
  if (!hudWindow) return;
  hudInteractive = !hudInteractive;
  if (hudInteractive) {
    hudWindow.setIgnoreMouseEvents(false);
    hudWindow.webContents.send('hud-interactive-changed', true);
  } else {
    hudWindow.setIgnoreMouseEvents(true, { forward: true });
    hudWindow.webContents.send('hud-interactive-changed', false);
  }
}

// Single instance lock to prevent duplicate app windows running
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    initStorage();
    createWindow();
    createTray();
    registerShortcuts();
    createHudWindow();

    // Check if app was launched minimized/hidden (e.g. at Windows startup)
    const args = process.argv || [];
    const isHidden = args.includes('--hidden');

    if (!isHidden) {
      mainWindow.once('ready-to-show', () => {
        mainWindow.show();
      });
    }
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handler Implementations
ipcMain.handle('get-tasks', () => loadTasks());
ipcMain.handle('save-tasks', (event, tasks) => saveTasks(tasks));
ipcMain.handle('get-settings', () => loadSettings());
ipcMain.handle('save-settings', (event, settings) => saveSettings(settings));

ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.hide();
});

ipcMain.on('show-notification', (event, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({
      title,
      body,
      icon: path.join(__dirname, 'icon.png')
    }).show();
  }
});

function showOverlayAlert(task) {
  if (overlayWindow) {
    overlayWindow.webContents.send('display-task', { task, settings: loadSettings() });
    return;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.workArea;
  const winWidth = 400;
  const winHeight = 135;
  const winX = x + width - winWidth - 20;
  const winY = y + height - winHeight - 20;

  overlayWindow = new BrowserWindow({
    x: winX,
    y: winY,
    width: winWidth,
    height: winHeight,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    focusable: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  overlayWindow.loadFile('overlay.html');

  overlayWindow.once('ready-to-show', () => {
    overlayWindow.showInactive();
  });

  overlayWindow.webContents.on('did-finish-load', () => {
    overlayWindow.webContents.send('display-task', { task, settings: loadSettings() });
  });

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
}

ipcMain.on('trigger-overlay', (event, task) => {
  showOverlayAlert(task);
});

ipcMain.on('close-overlay', () => {
  if (overlayWindow) {
    overlayWindow.close();
  }
});

let currentActiveTask = null;

function createHudWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.workArea;
  const hudWidth = 280;
  const hudHeight = 95;
  const hudX = x + width - hudWidth - 20;
  const hudY = y + 20;

  hudWindow = new BrowserWindow({
    x: hudX,
    y: hudY,
    width: hudWidth,
    height: hudHeight,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    focusable: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  hudWindow.setIgnoreMouseEvents(true, { forward: true });
  hudWindow.loadFile('hud.html');

  const settings = loadSettings();
  const showHud = settings.hudEnabled !== false;

  hudWindow.once('ready-to-show', () => {
    if (showHud) {
      hudWindow.showInactive();
    }
  });

  hudWindow.on('closed', () => {
    hudWindow = null;
  });
}

ipcMain.on('set-active-tasks', (event, tasks) => {
  currentActiveTask = tasks;
  if (hudWindow) {
    // Dynamically scale HUD height based on active tasks array count
    const activeCount = Array.isArray(tasks) ? tasks.length : (tasks ? 1 : 0);
    const primaryDisplay = screen.getPrimaryDisplay();
    const { x, y, width, height } = primaryDisplay.workArea;
    const hudWidth = 280;
    // Base 95px (no tasks / idle) + 26px per active task (up to 3 max, e.g. 173px)
    const hudHeight = 95 + Math.min(activeCount, 3) * 26;
    const hudX = x + width - hudWidth - 20;
    const hudY = y + 20;

    hudWindow.setBounds({
      x: hudX,
      y: hudY,
      width: hudWidth,
      height: hudHeight
    });

    hudWindow.webContents.send('active-task-updated', tasks);
  }
});

ipcMain.on('toggle-hud', (event, visible) => {
  const settings = loadSettings();
  settings.hudEnabled = visible;
  saveSettings(settings);

  if (visible) {
    if (!hudWindow) {
      createHudWindow();
    } else {
      hudWindow.showInactive();
      if (currentActiveTask) {
        hudWindow.webContents.send('active-task-updated', currentActiveTask);
      }
    }
  } else {
    if (hudWindow) {
      hudWindow.hide();
    }
  }
});

ipcMain.on('set-hud-ignore-mouse', (event, ignore) => {
  if (hudWindow) {
    if (ignore) {
      hudWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      hudWindow.setIgnoreMouseEvents(false);
    }
  }
});

ipcMain.on('hud-complete-active-task', (event, taskId) => {
  if (mainWindow) {
    mainWindow.webContents.send('complete-active-task', taskId);
  }
});

ipcMain.handle('get-active-tasks', () => currentActiveTask);

function createLauncherWindow() {
  launcherWindow = new BrowserWindow({
    width: 500,
    height: 120,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  launcherWindow.loadFile('launcher.html');

  launcherWindow.on('blur', () => {
    if (launcherWindow) {
      launcherWindow.hide();
    }
  });

  launcherWindow.on('closed', () => {
    launcherWindow = null;
  });
}

function toggleLauncherWindow() {
  if (!launcherWindow) {
    createLauncherWindow();
  }

  if (launcherWindow.isVisible()) {
    launcherWindow.hide();
  } else {
    launcherWindow.show();
    launcherWindow.focus();
  }
}

ipcMain.on('add-new-task', (event, taskInfo) => {
  if (mainWindow) {
    mainWindow.webContents.send('task-added', taskInfo);
  }
  if (launcherWindow) {
    launcherWindow.hide();
  }
});

ipcMain.on('run-system-cmd', (event, cmdString) => {
  try {
    const { exec } = require('child_process');
    exec(cmdString, (error) => {
      if (error) {
        console.error(`exec error for cmd "${cmdString}":`, error);
      }
    });
  } catch (err) {
    console.error('Failed to run system command:', err);
  }
});

ipcMain.handle('get-system-stats', async () => {
  try {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const ramUsage = Math.round(((totalMem - freeMem) / totalMem) * 100);
    const cpuUsage = await getCPUUsage();
    return { cpu: cpuUsage, ram: ramUsage };
  } catch (err) {
    console.error('Error fetching system stats:', err);
    return { cpu: 0, ram: 0 };
  }
});

function getCPUUsage() {
  return new Promise((resolve) => {
    const stats1 = getCPUInfo();
    setTimeout(() => {
      const stats2 = getCPUInfo();
      const idle = stats2.idle - stats1.idle;
      const total = stats2.total - stats1.total;
      if (total === 0) resolve(0);
      const pct = 100 - Math.round((100 * idle) / total);
      resolve(pct);
    }, 100);
  });
}

function getCPUInfo() {
  const cpus = os.cpus() || [];
  let user = 0, nice = 0, sys = 0, idle = 0, irq = 0;
  for (const cpu of cpus) {
    user += cpu.times.user;
    nice += cpu.times.nice;
    sys += cpu.times.sys;
    idle += cpu.times.idle;
    irq += cpu.times.irq;
  }
  const total = user + nice + sys + idle + irq;
  return { idle, total };
}



