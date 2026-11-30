// tools/cdp.js: minimal Chrome DevTools Protocol driver (no deps; Node ≥22 WebSocket) for headless browser tests. Exports: launch(name, profile, opts) → {open(url), kill(), close(), send}.
'use strict';
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');

const EXE = {
  chrome: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'],
  edge: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'],
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exeFor = name => (EXE[name] || []).find(p => fs.existsSync(p));

async function launch(name, profile, opts = {}) {
  const exe = exeFor(name);
  if (!exe) throw new Error('browser not found: ' + name);
  const portFile = path.join(profile, 'DevToolsActivePort');
  try { fs.unlinkSync(portFile); } catch { /* first run */ }
  const proc = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(100);
  await sleep(100);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  ws.onerror = () => {};
  const send = (method, params = {}, sessionId) => new Promise(res => {
    const i = ++id; pending.set(i, res);
    try { ws.send(JSON.stringify({ id: i, method, params, sessionId })); } catch { res({ error: 'closed' }); }
  });
  if (opts.downloads) await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: opts.downloads });

  async function open(url) {
    const { result: { targetId } } = await send('Target.createTarget', { url });
    const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
    // File chooser dialogs are swallowed; tests set the files directly with setFiles().
    await send('Page.enable', {}, sessionId);
    await send('Page.setInterceptFileChooserDialog', { enabled: true }, sessionId);
    const ev = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
      if (r.error) throw new Error(JSON.stringify(r.error));
      if (r.result.exceptionDetails) throw new Error('page: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
      return r.result.result.value;
    };
    ev.waitFor = async (expr, ms = 5000) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await ev(expr).catch(() => false)) return true;
      throw new Error('timeout waiting for: ' + expr);
    };
    /** PNG of the page at width × height (for looking at a screen in a review). */
    ev.screenshot = async (file, width = 1280, height = 900) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
      const { result } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
      require('fs').writeFileSync(file, Buffer.from(result.data, 'base64'));
    };
    /** 'print' renders the page as the printer would see it ('' = back to screen). */
    ev.media = media => send('Emulation.setEmulatedMedia', { media }, sessionId);
    ev.setFiles = async (selector, files) => {
      const { result: { root } } = await send('DOM.getDocument', {}, sessionId);
      const { result: { nodeId } } = await send('DOM.querySelector', { nodeId: root.nodeId, selector }, sessionId);
      await send('DOM.setFileInputFiles', { nodeId, files }, sessionId);
    };
    await ev.waitFor('document.readyState === "complete"');
    return ev;
  }
  /** Hard kill (like a crash / power cut): no unload handlers run. */
  function kill() {
    try { ws.close(); } catch { /* gone */ }
    spawnSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore' });
    return new Promise(r => { if (proc.exitCode != null) r(); else proc.on('exit', r); }).then(() => sleep(500));
  }
  async function close() { await send('Browser.close'); await new Promise(r => proc.exitCode != null ? r() : proc.on('exit', r)); await sleep(300); }
  return { open, kill, close, send };
}

module.exports = { launch, exeFor, sleep };
