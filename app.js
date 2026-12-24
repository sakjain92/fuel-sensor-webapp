// MRM fuel sensor phone app: start-up, connection, routing between the screens.
// Everything the screens need hangs off `ctx`; the screens never touch Web Bluetooth (they talk to ctx.client).
import { STR, t, parseQuery, browserSupport, hasCap } from './core.js';
import { JsonLinesClient, WebBluetoothTransport, requestEscort, escortOpen, escortClose } from './ble.js';
import { Maintenance } from './maint.js';
import { FillFlow } from './fill.js';
import { LinkControl } from './link.js';
import { browserGeo } from './geo.js';
import { makeStorage } from './storage.js';
import { realClock, Emitter } from './util.js';
import { $, applyStrings, busy } from './ui/dom.js';
import { initConnect } from './ui/connect.js';
import { initHome } from './ui/home.js';
import { initFill } from './ui/fill.js';
import { initDataFile } from './ui/datafile.js';
import { initFillFile } from './ui/fillfile.js';
import { initLogin } from './ui/login.js';
import { initMaint } from './ui/maint.js';
import { initFw } from './ui/fw.js';
import { initRescal } from './ui/rescal.js';
import { initRegs } from './ui/regs.js';
import { initLogs } from './ui/logs.js';
import { initViz } from './ui/viz.js';
import { initFieldLog } from './ui/fieldlog.js';
import { Recorder } from './recorder.js';
import { BUILD } from './build.js';
import { RawFeed } from './rawfeed.js';
import { LazyRecStore } from './recstore.js';
import { FieldLog } from './fieldlog.js';
import { LazyFlogStore } from './flogstore.js';
import { initWait } from './ui/wait.js';
import { Installation } from './install.js';
import { initInstall } from './ui/install.js';

const PAGES = ['pUnsupported', 'pConnect', 'pHome', 'pLogin', 'pMaint', 'pFw', 'pRes', 'pInst', 'pRegs', 'pLogs', 'pFlog', 'pViz', 'pWait'];

async function main() {
  applyStrings();
  registerServiceWorker();
  const q = parseQuery(location.search);
  const noop = { enter() {}, leave() {} };
  const screens = { pUnsupported: noop };
  const app = { page: '', status: null, statusAt: 0, link: null, lost: false, everConnected: false, reconnecting: false, wait: null, lockNav: false };

  function showPage(id) {
    if (app.page !== id) {
      const prev = screens[app.page];
      if (prev && prev.leave) prev.leave();
      window.scrollTo(0, 0);
    }
    app.page = id;
    for (const p of PAGES) $(p).hidden = p !== id;
    const s = screens[id];
    if (s && s.enter) s.enter();
  }

  const support = browserSupport({ navigator, isSecureContext: window.isSecureContext });
  if (!support.ok && !q.demo) {
    if (q.sensor) { $('unsId').textContent = t('unsupportedId', { id: q.sensor.mac }); $('unsId').hidden = false; }
    showPage('pUnsupported');
    return;
  }

  let demoKit = null, transport;
  if (q.demo) {
    const mod = await import('./fake_sensor.js');
    demoKit = mod.createDemo({ fast: q.demo === 'fast', mac: q.sensor ? q.sensor.mac : undefined, variant: q.debug ? 'debug' : 'production', rtc: q.rtc });
    window.__demo = demoKit;                       // demo mode only: lets the browser test look at the simulated sensor
    transport = demoKit.transport;
    $('demoTag').hidden = false;
  } else {
    transport = new WebBluetoothTransport({ bluetooth: navigator.bluetooth, sensorName: q.sensor ? q.sensor.name : null });
  }
  const clock = realClock;
  const bus = new Emitter();
  const client = new JsonLinesClient(transport, { clock });
  const maint = new Maintenance({ client, clock });
  const geo = browserGeo();
  const fill = new FillFlow({ client, geo, storage: makeStorage(), clock, mac: q.sensor ? q.sensor.mac : '', tech: () => !!q.verbose || !!maint.active });
  const link = new LinkControl({ client, clock });
  const storage = makeStorage();
  // the installation with one can of fuel (firmware 5.0.1 and later); its number outlives a closed page (the demo sensor does not)
  const inst = new Installation({ client, storage: q.demo ? storage : makeStorage(globalThis, 'localStorage'), clock });
  const feed = new RawFeed({ client });                          // the raw radar stream, shared by the live plot and the recorder
  const flog = new FieldLog({ client, store: new LazyFlogStore(), clock, app: { build: BUILD } });         // (the phone's database is only created when the field log is used)
  const recorder = new Recorder({ client, feed, store: new LazyRecStore(), clock, app: { build: BUILD, host: location.host, ua: navigator.userAgent, tzOffsetMin: new Date().getTimezoneOffset() } });

  // ---- navigation
  const nav = {
    go(h) {
      if (h === location.hash.replace(/^#/, '')) route(); else location.hash = h;
    },
  };
  // The technician pages (registers, device log, field log, recording) and the details on Home: only with ?verbose=1 in the address,
  // or while Maintenance is unlocked. Without them the site operator sees the operator view (README "Operator view").
  const tech = () => ctx.verbose || maint.active;
  function route() {
    if (app.wait) { showPage('pWait'); return; }
    if (!client.connected && !app.lost) { showPage('pConnect'); return; }
    const h = location.hash.replace(/^#/, '');
    if (app.lockNav && h !== 'fw') { location.hash = 'fw'; return; }
    if (h === 'maint') showPage(maint.active ? 'pMaint' : 'pLogin');
    else if (h === 'fw') {
      if ((maint.active && maint.grant.firmware) || screens.pFw.holdsResult) showPage('pFw'); else nav.go('maint');
    } else if (h === 'res') {
      if (maint.active && maint.grant.settings && hasCap(client.hello, 'rescal')) showPage('pRes'); else nav.go('maint');
    } else if (h === 'inst') {
      if (screens.pInst.open) showPage('pInst'); else nav.go('maint');
    } else if (h === 'regs' && tech()) showPage('pRegs');
    else if (h === 'logs' && tech() && ctx.variant === 'debug') showPage('pLogs');
    else if (h === 'flog' && tech() && hasCap(client.hello, 'flog')) showPage('pFlog');          // (any build: the sensor says it keeps a field log)
    else if (h === 'viz' && tech() && ctx.variant === 'debug' && hasCap(client.hello, 'raw')) showPage('pViz');
    else showPage('pHome');
  }

  // ---- connection
  async function onConnected() {
    app.everConnected = true;
    app.lost = false;
    ctx.variant = (client.hello && client.hello.variant) || '';
    if (client.hello && client.hello.mac) fill.forSensor(client.hello.mac);
    $('lostBar').hidden = true;
    try { await client.subscribe(['status', 'link']); } catch (e) { /* the status event follows, or the link is down again */ }
    fill.start();                                  // the first fill_state reply brings the newest report (`last`) for the card
    link.refresh();
    recorder.resume().catch(() => {});                   // a recording that waited for the link goes on
    // an installation of this phone goes on after a lost connection, a reload of the page or a power cut of the sensor (then it says so)
    if (!hasCap(client.hello, 'install83')) inst.leave();
    else if (await inst.resume(client.hello.mac) && location.hash !== '#inst') { bus.emit('connected'); nav.go('inst'); return; }
    bus.emit('connected');
    route();
  }
  async function reconnect() {
    if (app.reconnecting) return;
    app.reconnecting = true;
    busy($('bReconnect'), true, STR.bt_reconnecting);
    $('lostMsg').hidden = true;
    try {
      await client.connect();
      await onConnected();
    } catch (e) {
      $('lostMsg').textContent = (e && e.key && STR[e.key]) || STR.bt_reconnectFail;
      $('lostMsg').hidden = false;
    } finally {
      app.reconnecting = false;
      busy($('bReconnect'), false);
    }
  }
  function disconnect() {
    if (recorder.active) recorder.stop('user_disconnect');         // the data is kept; the person chose to leave
    fill.dispose();
    client.disconnect();
    app.everConnected = false;
    app.lost = false;
    app.status = null;
    $('lostBar').hidden = true;
    maint.endSession('user');
    if (location.hash) location.hash = ''; else route();
  }
  client.on('status', (st) => { app.status = st; app.statusAt = clock.now(); bus.emit('status', st); });
  client.on('link', (l) => { app.link = l; });
  client.on('connected', () => { app.link = client.link; });
  client.on('disconnected', (e) => {
    if (e.byUser || e.expected || app.wait || !e.wasConnected) return;
    app.lost = true;
    $('lostMsg').hidden = true;
    $('lostBar').hidden = false;
    bus.emit('lost');
    route();
  });
  maint.on('login', () => bus.emit('maint'));
  maint.on('ended', (reason) => {
    bus.emit('maint');
    if (reason === 'device') screens.pLogin.setMessage(STR.sessEnded);
    // the Maintenance pages, and the technician pages that only an unlocked Maintenance opened in the operator view (route() gates them on tech())
    if (['pMaint', 'pFw', 'pRes', 'pRegs', 'pFlog', 'pLogs', 'pViz'].includes(app.page)) route();
  });

  // ---- the context the screens use
  const ctx = {
    $, client, app, bus, clock, maint, fill, link, geo, nav, recorder, feed, flog, inst, storage, mode: q.demo ? 'demo' : 'ble', sensor: q.sensor, verbose: q.verbose,
    // the capacitive sensor's Bluetooth broadcast (capble.js)
    adv: { supported: !!navigator.bluetooth, canWatch: typeof BluetoothDevice === 'undefined' ? null : 'watchAdvertisements' in BluetoothDevice.prototype, choose: (o) => requestEscort(navigator.bluetooth, o), open: escortOpen, close: escortClose },
    demoCode: demoKit ? demoKit.loginCode : '', variant: '',
    dataSaving: false,                    // Download sensor data is running (ui/datafile.js): the Fill report card does not offer Start meanwhile
    pace: q.demo === 'fast' ? { firstTryMs: 1500, retryMs: 500, dropWaitMs: 8000, giveUpMs: 6500 } : { firstTryMs: 5000, retryMs: 3000 },
    onConnected,
    disconnect,
    async maintLoggedIn() { await maint.loadState(); route(); },
    async finishMaint() { await maint.logout(); nav.go(''); },
    startWait(kind, o = {}) {
      app.wait = { kind, ...o };
      app.lost = false;
      $('lostBar').hidden = true;
      route();
      screens.pWait.run(app.wait);
    },
    leaveWait(toConnect) {
      screens.pWait.cancel();
      app.wait = null;
      if (toConnect) { app.everConnected = false; client.disconnect(); }
      if (location.hash) location.hash = ''; else route();
    },
  };

  // TEMPORARY (16 Dec 2026, to be removed): 10 taps on the Procom logo in a row (each within 1.5 s of the last) switch this page to the
  // technician view, like ?verbose=1. Kept only in memory: a refresh, a restart or the home-screen icon starts in the operator view again.
  {
    let taps = 0, last = 0;
    document.querySelector('header.top .brand').addEventListener('click', () => {
      const t = Date.now();
      taps = t - last <= 1500 ? taps + 1 : 1;
      last = t;
      if (taps < 10 || ctx.verbose) return;
      q.verbose = true;
      ctx.verbose = true;
      bus.emit('maint');                      // the screens that differ for technicians draw again (as at a Maintenance login)
      route();
    });
  }

  screens.pConnect = initConnect(ctx);
  screens.pHome = initHome(ctx);
  const fillUi = initFill(ctx);
  initDataFile(ctx);
  initFillFile(ctx);
  screens.pLogin = initLogin(ctx);
  screens.pMaint = initMaint(ctx);
  screens.pFw = initFw(ctx);
  screens.pRes = initRescal(ctx);
  screens.pInst = initInstall(ctx);
  screens.pRegs = initRegs(ctx);
  screens.pLogs = initLogs(ctx);
  screens.pFlog = initFieldLog(ctx);
  screens.pViz = initViz(ctx);
  const recUi = screens.pViz.record;
  screens.pWait = initWait(ctx);

  // ---- wiring
  for (const el of document.querySelectorAll('[data-go]')) el.addEventListener('click', () => nav.go(el.getAttribute('data-go')));
  $('bReconnect').addEventListener('click', reconnect);
  // While a recording waits for the link (the sensor is being power-cycled, or the phone slept) try to reconnect by itself, for as long as it takes.
  // The same while an installation runs.
  let rcTimer = null;
  const wanted = () => recorder.state === 'waiting' || (inst.running && app.lost);
  function syncAutoReconnect() {
    if (wanted() && rcTimer === null) {
      setTimeout(() => { if (wanted() && !client.connected && !app.reconnecting && !app.wait) reconnect(); }, 2500);
      rcTimer = setInterval(() => { if (wanted() && !client.connected && !app.reconnecting && !app.wait) reconnect(); }, 6000);
    } else if (!wanted() && rcTimer !== null) { clearInterval(rcTimer); rcTimer = null; }
  }
  recorder.on('change', syncAutoReconnect);
  bus.on('lost', syncAutoReconnect);
  bus.on('connected', syncAutoReconnect);
  if (!q.demo) window.addEventListener('beforeunload', (e) => { if (recorder.active) { e.preventDefault(); e.returnValue = ''; } });   // (a slip that would close a recording of hours asks first)
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.lost && !app.reconnecting) reconnect(); });
  window.addEventListener('pagehide', () => { try { recorder.flushNow(); client.disconnect(); } catch (e) { /* closing anyway */ } });
  window.addEventListener('pageshow', (e) => { if (e.persisted) { app.everConnected = false; app.status = null; route(); } });   // back from the page cache: the link is gone
  setInterval(() => {
    const s = screens[app.page];
    if (s && s.tick) s.tick();
    if (app.page !== 'pViz') recUi.barTick();
    if (app.page === 'pHome') fillUi.tick();
  }, 1000);

  route();
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  const reg = () => navigator.serviceWorker.register('./sw.js').catch(() => { /* works without it, just not offline */ });
  if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
}

main();
