const {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  screen,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { Button, Key, Point, keyboard, mouse } = require('@nut-tree-fork/nut-js');

mouse.config.autoDelayMs = 0;
keyboard.config.autoDelayMs = 0;

let mainWindow = null;
let controlGranted = false;
let activeDisplayBounds = null;

function loadDefaultConfig() {
  try {
    const cfgPath = path.join(__dirname, 'config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { serverUrl: 'http://localhost:3000' };
  }
}

function mapButton(btn) {
  if (btn === 'right') return Button.RIGHT;
  if (btn === 'middle') return Button.MIDDLE;
  return Button.LEFT;
}

const KEY_MAP = {
  Enter: Key.Enter,
  Return: Key.Return,
  Escape: Key.Escape,
  Esc: Key.Escape,
  Backspace: Key.Backspace,
  Tab: Key.Tab,
  ' ': Key.Space,
  Space: Key.Space,
  Delete: Key.Delete,
  Insert: Key.Insert,
  Home: Key.Home,
  End: Key.End,
  PageUp: Key.PageUp,
  PageDown: Key.PageDown,
  ArrowUp: Key.Up,
  ArrowDown: Key.Down,
  ArrowLeft: Key.Left,
  ArrowRight: Key.Right,
  CapsLock: Key.CapsLock,
  Shift: Key.LeftShift,
  Control: Key.LeftControl,
  Alt: Key.LeftAlt,
  Meta: Key.LeftSuper,
  F1: Key.F1,
  F2: Key.F2,
  F3: Key.F3,
  F4: Key.F4,
  F5: Key.F5,
  F6: Key.F6,
  F7: Key.F7,
  F8: Key.F8,
  F9: Key.F9,
  F10: Key.F10,
  F11: Key.F11,
  F12: Key.F12,
  '-': Key.Minus,
  '=': Key.Equal,
  '[': Key.LeftBracket,
  ']': Key.RightBracket,
  '\\': Key.Backslash,
  ';': Key.Semicolon,
  "'": Key.Quote,
  ',': Key.Comma,
  '.': Key.Period,
  '/': Key.Slash,
  '`': Key.Grave,
};

const CODE_MAP = {
  ShiftLeft: Key.LeftShift,
  ShiftRight: Key.RightShift,
  ControlLeft: Key.LeftControl,
  ControlRight: Key.RightControl,
  AltLeft: Key.LeftAlt,
  AltRight: Key.RightAlt,
  MetaLeft: Key.LeftSuper,
  MetaRight: Key.RightSuper,
  Minus: Key.Minus,
  Equal: Key.Equal,
  BracketLeft: Key.LeftBracket,
  BracketRight: Key.RightBracket,
  Backslash: Key.Backslash,
  Semicolon: Key.Semicolon,
  Quote: Key.Quote,
  Comma: Key.Comma,
  Period: Key.Period,
  Slash: Key.Slash,
  Backquote: Key.Grave,
  Space: Key.Space,
};

function resolveNutKey(keyStr, codeStr) {
  if (codeStr) {
    if (CODE_MAP[codeStr]) return CODE_MAP[codeStr];
    if (codeStr.startsWith('Key') && codeStr.length === 4) {
      const letter = codeStr.slice(3).toUpperCase();
      if (Key[letter]) return Key[letter];
    }
    if (codeStr.startsWith('Digit') && codeStr.length === 6) {
      const digit = codeStr.slice(5);
      if (Key[`Num${digit}`]) return Key[`Num${digit}`];
    }
    if (codeStr.startsWith('Numpad')) {
      const numDigit = codeStr.replace('Numpad', '');
      if (Key[`NumPad${numDigit}`]) return Key[`NumPad${numDigit}`];
    }
  }

  if (!keyStr) return null;
  if (KEY_MAP[keyStr]) return KEY_MAP[keyStr];

  if (keyStr.length === 1) {
    const upper = keyStr.toUpperCase();
    if (upper >= 'A' && upper <= 'Z' && Key[upper]) {
      return Key[upper];
    }
    if (keyStr >= '0' && keyStr <= '9' && Key[`Num${keyStr}`]) {
      return Key[`Num${keyStr}`];
    }
  }

  return null;
}

async function releaseAllInputs() {
  const modifiersToRelease = [
    Key.LeftShift,
    Key.RightShift,
    Key.LeftControl,
    Key.RightControl,
    Key.LeftAlt,
    Key.RightAlt,
    Key.LeftSuper,
    Key.RightSuper,
  ];
  for (const mod of modifiersToRelease) {
    try {
      await keyboard.releaseKey(mod);
    } catch {}
  }
  for (const btn of [Button.LEFT, Button.RIGHT, Button.MIDDLE]) {
    try {
      await mouse.releaseButton(btn);
    } catch {}
  }
}

function getTargetBounds() {
  if (activeDisplayBounds) return activeDisplayBounds;
  return screen.getPrimaryDisplay().bounds;
}

async function executeInputEvent(evt) {
  if (!controlGranted || !evt || !evt.type) return;

  const bounds = getTargetBounds();
  const px = Math.round(bounds.x + Math.max(0, Math.min(1, evt.x || 0)) * bounds.width);
  const py = Math.round(bounds.y + Math.max(0, Math.min(1, evt.y || 0)) * bounds.height);

  try {
    switch (evt.type) {
      case 'mousemove': {
        await mouse.setPosition(new Point(px, py));
        break;
      }
      case 'mousedown': {
        await mouse.setPosition(new Point(px, py));
        await mouse.pressButton(mapButton(evt.button));
        break;
      }
      case 'mouseup': {
        await mouse.setPosition(new Point(px, py));
        await mouse.releaseButton(mapButton(evt.button));
        break;
      }
      case 'dblclick': {
        await mouse.setPosition(new Point(px, py));
        await mouse.doubleClick(mapButton(evt.button));
        break;
      }
      case 'wheel': {
        const dy = Number(evt.deltaY) || 0;
        const dx = Number(evt.deltaX) || 0;
        const stepsY = Math.max(1, Math.min(8, Math.round(Math.abs(dy) / 40)));
        const stepsX = Math.max(1, Math.min(8, Math.round(Math.abs(dx) / 40)));
        if (dy > 0) await mouse.scrollDown(stepsY * 30);
        else if (dy < 0) await mouse.scrollUp(stepsY * 30);
        if (dx > 0) await mouse.scrollRight(stepsX * 30);
        else if (dx < 0) await mouse.scrollLeft(stepsX * 30);
        break;
      }
      case 'keydown': {
        const nutKey = resolveNutKey(evt.key, evt.code);
        if (nutKey) {
          await keyboard.pressKey(nutKey);
        } else if (typeof evt.key === 'string' && evt.key.length === 1) {
          await keyboard.type(evt.key);
        }
        break;
      }
      case 'keyup': {
        const nutKey = resolveNutKey(evt.key, evt.code);
        if (nutKey) {
          await keyboard.releaseKey(nutKey);
        }
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error('[DesktopAgent Input]', err?.message || err);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 740,
    minWidth: 720,
    minHeight: 620,
    title: 'RelayDesk Desktop Agent',
    backgroundColor: '#0B1021',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  // Emergency global shortcut so customer can revoke remote control instantly
  globalShortcut.register('CommandOrControl+Shift+X', () => {
    if (controlGranted) {
      controlGranted = false;
      releaseAllInputs();
      mainWindow?.webContents.send('agent:emergency-revoke');
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('agent:get-config', () => {
  return loadDefaultConfig();
});

ipcMain.handle('agent:get-sources', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 320, height: 180 },
  });
  const displays = screen.getAllDisplays();
  return sources.map((src, idx) => {
    const matchedDisplay =
      displays.find((d) => String(d.id) === String(src.display_id)) ||
      displays[idx] ||
      screen.getPrimaryDisplay();
    return {
      id: src.id,
      name: src.name,
      displayId: src.display_id,
      bounds: matchedDisplay.bounds,
      thumbnailDataUrl: src.thumbnail.toDataURL(),
    };
  });
});

ipcMain.handle('agent:set-active-display', (_event, bounds) => {
  if (bounds && typeof bounds.width === 'number' && typeof bounds.height === 'number') {
    activeDisplayBounds = bounds;
  }
  return true;
});

ipcMain.handle('agent:set-control-consent', (_event, granted) => {
  controlGranted = Boolean(granted);
  if (!controlGranted) {
    releaseAllInputs();
  }
  return controlGranted;
});

ipcMain.on('agent:execute-input', (_event, payload) => {
  executeInputEvent(payload);
});
