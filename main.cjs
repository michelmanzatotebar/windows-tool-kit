const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { StringDecoder } = require('node:string_decoder');

const cp850HighBytes = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´≡±‗¾¶§÷¸°¨·¹³²■ ';

function decodeChunk(decoder, chunk, final = false) {
  const text = final ? decoder.end(chunk) : decoder.write(chunk);
  if (!text.includes('\uFFFD') || !chunk || chunk.length === 0) return text;
  return Array.from(chunk, (byte) => byte < 0x80 ? String.fromCharCode(byte) : cp850HighBytes[byte - 0x80]).join('');
}

const allowedScripts = new Set([
  'Aplicar scripts/1-Executar-todos-os-scripts.bat',
  'Papel de parede/0-Definir-papel-de-parede-padrao.bat',
  'Aplicar scripts/2-bloquear-Wifi.bat',
  'Aplicar scripts/3-bloqueio-tela-personalizacao-e-tela-contas.bat',
  'Aplicar scripts/4-Bloquear-microsoft-store.bat',
  'Aplicar scripts/5-Aplicar-Control-de-senha.bat',
  'Aplicar scripts/6-Desativar-Arquivos-offline-e-backup.bat',
  'lixeira limpar/ExecLimparLixeira.bat',
  'limpeza arquivos temporarios/LimparTemporarios.bat',
  'Especificacoes CPU/Especificacoes CPU.bat',
  'Especificacoes CPU/Resumo Especificacoes CPU.bat',
  'reparar sistema/RepararWindows.bat',
  'config de rede/ipReset.bat',
  'config de rede/Configurar-IP.bat',
  'Reverter scripts/Reativar-Desbloquear-todos-scripts.bat',
  'Reverter scripts/1-Desbloquear-wifi.bat',
  'Reverter scripts/2-Desbloquear-tela-personalizacao-e-tela-contas.bat',
  'Reverter scripts/3-Desbloquear-microsoft-store.bat',
  'Reverter scripts/4-Desbloquear-controle-de-senhas.bat',
  'Reverter scripts/5-Reativar-Arquivos-offline.bat'
]);
const nonCancellableScripts = new Set([
  'reparar sistema/RepararWindows.bat'
]);

let activeProcess = null;
let mainWindow = null;
let consoleWindow = null;

function getScriptsRoot() {
  return app.isPackaged ? process.resourcesPath : app.getAppPath();
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 760,
    minHeight: 600,
    backgroundColor: '#080a12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow = window;
  window.on('closed', () => { if (mainWindow === window) mainWindow = null; });

  const allowedExternalUrls = new Set([
    'https://github.com/michelmanzatotebar',
    'https://www.linkedin.com/in/michel-manzato-tebar/'
  ]);
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (allowedExternalUrls.has(url)) {
      shell.openExternal(url).catch((error) => console.error('N\u00e3o foi poss\u00edvel abrir o link externo:', error));
    }
    return { action: 'deny' };
  });

  window.on('close', (event) => {
    if (!activeProcess || activeProcess.sender !== window.webContents || !activeProcess.nonCancellable) return;
    event.preventDefault();
    window.webContents.send('repair:close-blocked');
  });

  window.loadFile(path.join(__dirname, 'src', 'index.html'));
}

function sendOutput(sender, stream, decoder, chunk, final = false) {
  let text = decodeChunk(decoder, chunk, final);
  text = text.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\0/g, '')
    .replace(/\r(?!\n)/g, '\n')
    .replace(/\x08/g, '');
  if (!text) return;
  const output = { stream, text };
  sender.send('bat:output', output);
  if (activeProcess && activeProcess.sender === sender) activeProcess.outputHistory.push(output);
  if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.webContents.send('bat:output', output);
}

function sendConsoleState() {
  const state = activeProcess
    ? { running: true, name: activeProcess.name, nonCancellable: activeProcess.nonCancellable }
    : { running: false };
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('console:detached-state', Boolean(consoleWindow));
  if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.webContents.send('console:state', state);
}

function openConsoleWindow() {
  if (consoleWindow && !consoleWindow.isDestroyed()) {
    consoleWindow.show();
    consoleWindow.focus();
    return;
  }
  consoleWindow = new BrowserWindow({
    width: 900,
    height: 640,
    minWidth: 560,
    minHeight: 360,
    title: 'Console - Windows Toolkit',
    backgroundColor: '#080a12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  const detachedWindow = consoleWindow;
  detachedWindow.loadFile(path.join(__dirname, 'src', 'console.html'));
  detachedWindow.on('closed', () => {
    if (consoleWindow !== detachedWindow) return;
    consoleWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('console:detached-state', false);
      mainWindow.webContents.send('console:state', activeProcess
        ? { running: true, name: activeProcess.name, nonCancellable: activeProcess.nonCancellable }
        : { running: false });
    }
  });
  detachedWindow.webContents.once('did-finish-load', () => {
    if (activeProcess) activeProcess.outputHistory.forEach((output) => detachedWindow.webContents.send('bat:output', output));
    detachedWindow.webContents.send('console:state', activeProcess
      ? { running: true, name: activeProcess.name, nonCancellable: activeProcess.nonCancellable }
      : { running: false });
  });
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('console:detached-state', true);
}

ipcMain.handle('console:open', (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error('Apenas a janela principal pode destacar o console.');
  openConsoleWindow();
  return { detached: true };
});

ipcMain.on('console:window-action', (event, action) => {
  if (!consoleWindow || event.sender !== consoleWindow.webContents) return;
  if (action === 'attach') return consoleWindow.close();
  if (action === 'minimize') return consoleWindow.minimize();
  if (action === 'maximize') return consoleWindow.isMaximized() ? consoleWindow.unmaximize() : consoleWindow.maximize();
  if (action === 'restore') {
    consoleWindow.setFullScreen(false);
    consoleWindow.unmaximize();
    consoleWindow.setSize(900, 640);
    consoleWindow.center();
  }
  if (action === 'fullscreen') return consoleWindow.setFullScreen(!consoleWindow.isFullScreen());
});

function terminateProcessTree(child) {
  if (!child || !child.pid) return Promise.resolve();
  if (process.platform !== 'win32') {
    child.kill();
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let finished = false;
    const finish = (fallback = false) => {
      if (finished) return;
      finished = true;
      if (fallback) child.kill();
      resolve();
    };

    const killer = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore'
    });
    killer.once('error', () => finish(true));
    killer.once('close', () => finish());
  });
}

ipcMain.handle('folder:open-wallpaper', async () => {
  const scriptsRoot = getScriptsRoot();
  const folderPath = path.resolve(scriptsRoot, 'Papel de parede', 'wallpaper');
  if (!folderPath.startsWith(`${scriptsRoot}${path.sep}`) || !fs.existsSync(folderPath)) {
    throw new Error('Pasta wallpaper não encontrada.');
  }
  const error = await shell.openPath(folderPath);
  if (error) throw new Error(error);
  return { opened: true };
});

ipcMain.handle('report:save', async (event, content) => {
  if (typeof content !== 'string' || content.length === 0 || content.length > 10_000_000) {
    throw new Error('Não há conteúdo válido para exportar.');
  }
  const reportDirectory = path.join(app.getPath('documents'), 'Sobre meu CPU');
  await fs.promises.mkdir(reportDirectory, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(reportDirectory, `Especificacoes-do-computador-${timestamp}.txt`);
  await fs.promises.writeFile(filePath, `\uFEFF${content}`, 'utf8');
  return { saved: true, filePath };
});

ipcMain.handle('report:open-folder', async () => {
  const reportDirectory = path.join(app.getPath('documents'), 'Sobre meu CPU');
  await fs.promises.mkdir(reportDirectory, { recursive: true });
  const error = await shell.openPath(reportDirectory);
  if (error) throw new Error(error);
  return { opened: true };
});

ipcMain.handle('bat:run', async (event, relativePath) => {
  if (activeProcess) throw new Error(`Aguarde a rotina "${activeProcess.name}" terminar antes de iniciar outra.`);
  if (typeof relativePath !== 'string' || !allowedScripts.has(relativePath)) {
    throw new Error('Script não autorizado.');
  }

  const scriptsRoot = getScriptsRoot();
  const batPath = path.resolve(scriptsRoot, relativePath);
  if (!batPath.startsWith(`${scriptsRoot}${path.sep}`) || !fs.existsSync(batPath)) {
    throw new Error(`Arquivo BAT não encontrado: ${relativePath}`);
  }

  // Com argumentos verbatim, o cmd recebe a chamada e o caminho entre aspas
  // exatamente como precisa, inclusive quando as pastas têm espaços.
  const command = `chcp 65001>nul & call "${batPath}"`;
  const child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', command], {
    cwd: path.dirname(batPath),
    // No Portable, o processo do Electron é extraído em uma pasta temporária.
    // A limpeza usa este caminho para preservar a pasta da instância atual.
    env: {
      ...process.env,
      WINDOWS_TOOLKIT_RUNTIME_DIR: app.isPackaged ? path.dirname(process.resourcesPath) : ''
    },
    windowsHide: true,
    windowsVerbatimArguments: true,
    stdio: ['pipe', 'pipe', 'pipe']
  });
  const stdoutDecoder = new StringDecoder('utf8');
  const stderrDecoder = new StringDecoder('utf8');
  const processState = {
    child,
    sender: event.sender,
    cancelled: false,
    nonCancellable: nonCancellableScripts.has(relativePath),
    name: path.basename(relativePath),
    outputHistory: []
  };
  activeProcess = processState;
  sendConsoleState();

  child.stdout.on('data', (chunk) => sendOutput(event.sender, 'stdout', stdoutDecoder, chunk));
  child.stderr.on('data', (chunk) => sendOutput(event.sender, 'stderr', stderrDecoder, chunk));

  return new Promise((resolve, reject) => {
    child.once('error', (error) => {
      if (activeProcess === processState) activeProcess = null;
      reject(error);
    });

    child.once('close', (code) => {
      sendOutput(event.sender, 'stdout', stdoutDecoder, undefined, true);
      sendOutput(event.sender, 'stderr', stderrDecoder, undefined, true);
      if (activeProcess === processState) activeProcess = null;
      const result = { code, cancelled: processState.cancelled };
      event.sender.send('bat:finished', result);
      sendConsoleState();
      resolve(result);
    });
  });
});

ipcMain.handle('bat:cancel', async (event) => {
  if (!activeProcess || (activeProcess.sender !== event.sender && (!consoleWindow || consoleWindow.webContents !== event.sender))) return { requested: false };
  if (activeProcess.nonCancellable) throw new Error('Esta rotina de reparacao nao pode ser cancelada pelo aplicativo.');
  if (activeProcess.cancelled) return { requested: true };

  activeProcess.cancelled = true;
  await terminateProcessTree(activeProcess.child);
  return { requested: true };
});

ipcMain.on('bat:input', (event, input) => {
  if (!activeProcess || (activeProcess.sender !== event.sender && (!consoleWindow || consoleWindow.webContents !== event.sender)) || typeof input !== 'string') return;
  activeProcess.child.stdin.write(`${input}\r\n`);
});

app.whenReady().then(createWindow);

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('before-quit', (event) => {
  if (!activeProcess) return;
  if (activeProcess.nonCancellable) {
    event.preventDefault();
    activeProcess.sender.send('repair:close-blocked');
    return;
  }
  terminateProcessTree(activeProcess.child);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
