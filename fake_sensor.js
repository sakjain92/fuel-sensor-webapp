// An in-memory fuel sensor that speaks PROTOCOL.md (firmware 2.0), for the tests and for the ?demo=1 mode.
//
//   FakeSensor            the sensor's brain: bytes in (receive), notification pieces out (onNotify), commands, state
//   FakeSensorTransport   a Transport (see ble.js) wired to one FakeSensor: the UI cannot tell it from Bluetooth
//   createDemo(fast)      a sensor with human-friendly timing and a fixed login code
//
// It enforces what the real sensor enforces: 2048-byte lines, flat JSON, no backslash, the access rules of section 5,
// pieces of at most MTU-3 bytes in both directions, one phone at a time, a login that ends with the connection.
// It is NOT a copy of the firmware: levels, signatures and timings are simulated.
import { FakeInstall } from './fake_install.js';
import { realClock, utf8, utf8Decode, base64Decode, base64Encode } from './util.js';
import { ConnectError, DisconnectedError, MAX_LINE } from './ble.js';
import { RESCAL_NOM, RESCAL_PROBE_MAX, RESCAL_PROBE_MIN, rescalTol, verParse, LEVEL_CAL_MIN_MM, LEVEL_CAL_MAX_MM } from './core.js';
import { FakeFieldLog } from './fake_flog.js';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const DEMO_RESPONSE = 'DEM0'.repeat(26);               // 104 symbols
const DEFAULT_GRANT = { settings: true, firmware: true, calibration: false, older: false, service: false, hours: 1 };
const SLOT_BYTES = 1966080;
const INSTALL_FW = verParse('5.0.1');                           // firmware 5.0.1: the installation with a can (`maint_install`, hello.caps `install83`), 297 radar points
const LEVELCAL_FW = verParse('4.0.1');                          // firmware 4.0.1: the fuel level calibration (`maint_level`, hello.caps `levelcal`)
// the sentences of a refused `maint_level` (firmware core/levelcal.cpp)
const LEVEL_REFUSALS = {
  no_reading: 'The sensor has no steady reading yet. Wait a few seconds and try again.',
  moving: 'The fuel level is changing. Wait until filling or draining has stopped, then try again.',
  height: 'Mounting height out of range. Check the dipstick value and how the sensor is mounted.',
  store: 'Could not save to the device memory. Try again.',
  // firmware 4.0.9 (fuel level method 8.0, core/level8.cpp refusal_text): the sentences carry the numbers
  interrupted: 'The measurement was interrupted: the sensor needs 10 seconds of radar readings without a break. Keep the sensor powered, wait 10 seconds, then start the dipstick calibration again.',
  no_radar_calibration: 'The radar gave no calibration data to store. Switch the sensor off and on and try again. If it happens again, the sensor is faulty.',
  too_little_fuel: 'Too little fuel: 40 mm entered, at least 55 mm are needed. Add fuel and try again.',
  echoes_not_found: 'The sensor does not see the fuel surface and the tank floor clearly. Check that the sensor sits straight on the tank and nothing stands below it, then try again.',
  too_much_fuel: 'Too much fuel: the fuel surface is 12 mm too close to the sensor. Try again when the level is at least 12 mm lower.',
  fuel_moving: 'The fuel is not standing still: its surface moved 1.8 mm in 10 seconds. Stop filling or draining, wait until the fuel is calm, then try again.',
  dipstick_mismatch: 'The sensor sees about 94 mm of fuel, but 80 mm were entered. Read the dipstick again, check the number, then try again.',
};
// the refusal of `fill_start` on a sensor with the level calibration that is not calibrated (firmware core/commands.cpp, fw 4.0.1)
const NOT_CALIBRATED_FILL = 'The fuel level is not calibrated. A fill can be recorded after the fuel level calibration.';
// RS-485 Modbus (PROTOCOL.md 4.2 `maint_modbus`, fw 4.0.3): the lists and the defaults of firmware core/modbus_rtu.h
export const MODBUS_BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];
export const MODBUS_DEFAULT = { slave_id: 2, baud: 9600, parity: 'none', stop_bits: 1 };
// Temperature calibration (PROTOCOL.md 4.2 `maint_tempcal`, fw 4.0.4): the rules and numbers of firmware core/temp_cal.cpp, with C's rounding (lround: half away from zero)
const TEMP_ROOM_MIN_C = 0, TEMP_ROOM_MAX_C = 50, TEMP_ACCEL_OFF_MAX_C = 25, TEMP_DIE_OFF_MAX_C = 40, TEMP_REG_MIN_C = -128, TEMP_REG_MAX_C = 128;
const TEMP_ACCEL_MIN_C = -40, TEMP_ACCEL_MAX_C = 85, TEMP_DIE_MIN_C = -40, TEMP_DIE_MAX_C = 125;             // the working range of each part
const TEMP_ACCEL_NOT_READY = 'The accelerometer has no steady reading yet (it needs 1 minute after a start). Try again in a minute.';
const lround = (x) => (x < 0 ? -Math.round(-x) : Math.round(x)) + 0;       // (+ 0: never -0, as a C integer)
const hundredths = (v) => lround(v * 100) / 100;
// C's printf("%.<d>f"): the exact value of the double, an exact tie (only odd multiples of 1/2^(d+1)) to the even digit; toFixed takes the larger one
function cfix(x, d) {
  const m = x * 2 ** (d + 1);
  if (Number.isInteger(m) && Math.abs(m) % 2 === 1) {
    const lo = Math.floor(x * 10 ** d);
    return ((lo % 2 === 0 ? lo : lo + 1) / 10 ** d).toFixed(d);
  }
  return x.toFixed(d);
}
// A source is readable when it has a reading that is a number inside the part's working range (a stuck or broken part is no reading)
const accelReadable = (raw) => raw.accel_valid && Number.isFinite(raw.accel_c) && raw.accel_c >= TEMP_ACCEL_MIN_C && raw.accel_c <= TEMP_ACCEL_MAX_C;
const dieReadable = (raw) => raw.die_valid && Number.isFinite(raw.die_c) && raw.die_c >= TEMP_DIE_MIN_C && raw.die_c <= TEMP_DIE_MAX_C;
// The calibration from the room temperature, the readings now and the calibration so far (prev: {accel_off_c, die_off_c}; a source not readable now keeps its offset):
// {res: 'ok', cal} or {res: 'room_range' | 'no_reading' | 'accel_not_ready'} or {res: 'accel_offset' | 'die_offset', bad}
function tempCalCompute(room, raw, prev) {
  if (!Number.isFinite(room) || room < TEMP_ROOM_MIN_C || room > TEMP_ROOM_MAX_C) return { res: 'room_range' };
  const a = accelReadable(raw), d = dieReadable(raw);
  if ((raw.accel_fitted && !a) || (a && !raw.accel_settled)) return { res: 'accel_not_ready' };
  if (!a && !d) return { res: 'no_reading' };
  const cal = { room_c: hundredths(room), accel_off_c: prev.accel_off_c, die_off_c: prev.die_off_c };
  if (a) {
    const off = hundredths(cal.room_c - raw.accel_c);
    if (Math.abs(off) > TEMP_ACCEL_OFF_MAX_C) return { res: 'accel_offset', bad: off };
    cal.accel_off_c = off;
  }
  if (d) {
    const off = hundredths(cal.room_c - raw.die_c);
    if (Math.abs(off) > TEMP_DIE_OFF_MAX_C) return { res: 'die_offset', bad: off };
    cal.die_off_c = off;
  }
  return { res: 'ok', cal };
}
// The sensor temperature now in whole degrees (status temp_c, register 40002) and its source: the accelerometer first, else the ESP32; each with its offset (none: as read)
function tempWhole(raw, cal) {
  let src = null, v = 0;
  if (accelReadable(raw)) { src = 'accel'; v = raw.accel_c + (cal.accel_off_c === null ? 0 : cal.accel_off_c); }
  else if (dieReadable(raw)) { src = 'esp32'; v = raw.die_c + (cal.die_off_c === null ? 0 : cal.die_off_c); }
  if (!src) return null;
  v = Math.max(-1000, Math.min(1000, v));
  return { src, c: Math.max(TEMP_REG_MIN_C, Math.min(TEMP_REG_MAX_C, lround(hundredths(v)))) };
}
// Does the source in use have its offset? (none in use: is any offset stored?) False on a calibrated sensor = the source in use was not readable at the calibration.
function tempCalibrated(raw, cal) {
  const w = tempWhole(raw, cal);
  return w ? (w.src === 'accel' ? cal.accel_off_c !== null : cal.die_off_c !== null) : cal.accel_off_c !== null || cal.die_off_c !== null;
}
const STATUS_REG = ['steady', 'moving', 'checking', 'holding', 'starting', 'no_radar', 'safe_mode', 'not_calibrated', 'no_reading'];   // register 40025
const RAW_POINTS = 169, RAW_POINTS_83 = 297, RAW_STEP_M = 0.002502274001017213;      // the raw frame of PROTOCOL.md 9
const fmt5 = (x) => String(Number(x.toPrecision(5)));          // C's %.5g, as the firmware prints a limit
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// maint_time takes the phone's unix seconds from 2026-01-01 to 2099-12-31 (PROTOCOL.md 4.2); anything else is bad_input
export const CLOCK_MIN_S = Date.UTC(2026, 0, 1) / 1000;
export const CLOCK_MAX_S = Date.UTC(2100, 0, 1) / 1000 - 1;

class Err extends Error {
  constructor(code, msg) { super(msg || code); this.code = code; this.msg = msg || code; }
}
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const isUint = (x) => Number.isInteger(x) && x >= 0 && x <= 0xffffffff;
const pad2 = (n) => (n < 10 ? '0' : '') + n;
// A paged reply carries as many items as fit in a line (PROTOCOL.md 3.5: "as many items as fit"); this is the room for the items,
// counted in bytes, after the envelope and a margin.
const FILL_LOG_ROOM = MAX_LINE - 24;
const LOGS_ROOM = MAX_LINE - 124;

function crockfordFrom(seedText, groups) {
  let h = 2166136261 >>> 0, out = '';
  for (let g = 0; g < groups; g++) {
    let grp = '';
    for (let i = 0; i < 5; i++) {
      for (const ch of seedText + g + ':' + i) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
      grp += CROCKFORD[h % 32];
    }
    out += (g ? '-' : '') + grp;
  }
  return out;
}
function normalizeCode(s) {
  return String(s || '').toUpperCase().replace(/[-\s]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export class FakeSensor {
  constructor(o = {}) {
    this.clock = o.clock || realClock;
    this.mac = o.mac || 'A1B2C3D4E5F6';
    this.variant = o.variant || 'production';
    this.chip = o.chip || 'esp32c3';
    this.mtu = o.mtu || 247;                       // negotiated ATT MTU: pieces of mtu-3 bytes
    this.coded = o.coded !== false;                // the phone's radio can do Long Range
    // The radio mode `auto` and `fast` give (`link.phy`): '1M' = the firmware from 4.0.5 on (no 2M any more), '2M' = older firmware. The app must work with
    // both: the link line reads "fast (2M)" or "standard (1M)", and a firmware update only needs long range to be off.
    this.fastPhy = o.phy === '2M' ? '2M' : '1M';
    this.grant = { ...DEFAULT_GRANT, ...(o.grant || {}) };
    this.loginCode = o.loginCode || DEMO_RESPONSE;
    this.statusMs = o.statusMs || 1000;
    this.rawMs = o.rawMs || 100;                   // one raw frame (debug builds, after raw_start)
    this.settleMinS = o.settleMinS || 75;
    this.settleMaxS = o.settleMaxS || 300;
    this.pourLps = o.pourLps || 1.2;               // litres per second while the stage is "filling"
    this.burnLps = o.burnLps || 0;                 // litres per second drawn by the engine (demo)
    this.rebootMs = o.rebootMs === undefined ? 6000 : o.rebootMs;
    this.trialMs = o.trialMs === undefined ? 90000 : o.trialMs;
    this.linkSwitchMs = o.linkSwitchMs === undefined ? 1500 : o.linkSwitchMs;
    this.fillEnabled = o.fillEnabled !== false;
    this.slotBytes = o.slotBytes || SLOT_BYTES;            // the size of the update area (maint_state.ota.slot_bytes)
    this.strictPackage = !!o.strictPackage;        // check the .fwpkg header like the real sensor; demo accepts any file
    this.latencyMs = o.latencyMs || 0;
    this.otaFail = o.otaFail || null;              // {afterBytes, err, msg}: refuse the package with ota_err
    this.endFail = o.endFail || null;              // ota_end answers this error code
    this.rssi = o.rssi === undefined ? -58 : o.rssi;
    this.regsMap = o.regsMap === undefined ? 2 : o.regsMap;     // the register map version of `regs`: 2 = 41 words with tilt; 1 = 38 words (older firmware); null = no `map` key (older still)
    this.flogOpt = o.flog || null;                 // the field log (fw 3.0.3: hello cap `flog`, commands flog_*): true, or {demo, sectors, id, boot} for FakeFieldLog
    this._flog = null;
    this.rtc = !!o.rtc;                            // a battery-backed clock chip is fitted: the sensor knows the time from the start
    // The fuel level calibration of firmware 4.0.1 (PROTOCOL.md `maint_level`, caps `levelcal`, status `calibrated` / `warn`): on for a fake whose firmware
    // is 4.0.1 or later, or when a test asks for it (levelcal: true). Off, the fake is an older firmware: it never mentions any of it. On and not calibrated
    // (calibrated: true in the options starts it calibrated), the sensor shows NO level: source `none`, level 0, status `not_calibrated`.
    this.levelcal = o.levelcal !== undefined ? !!o.levelcal : verParse(o.fw || '2.0.0') >= LEVELCAL_FW;
    this.install83 = o.install83 !== undefined ? !!o.install83 : verParse(o.fw || '2.0.0') >= INSTALL_FW;
    this.installPlan = o.installPlan || {};         // what the installation finds (fake_install.js)
    this._inst = null;
    this.s = {
      fw: o.fw || '2.0.0',
      boots: 12, powerInterruptions: 9, changes: 2,
      tank: { l_mm: 1755, w_mm: 790, h_mm: 190, custom: false, cap_l: 240 },
      level_mm: o.level_mm === undefined ? 123.45 : o.level_mm,
      calibrated: !!o.calibrated, warn: o.warn || 0,                      // fuel level calibration (the options also say entered_mm, floor_off_mm)
      entered_mm: o.entered_mm === undefined ? (o.calibrated ? (o.level_mm === undefined ? 123.45 : o.level_mm) : null) : o.entered_mm,
      floor_off_mm: o.floor_off_mm === undefined ? (o.calibrated ? 0.4 : null) : o.floor_off_mm,
      site_id: o.site_id === undefined ? 'BLR-0042' : o.site_id,
      tilt: o.tilt === undefined ? { tilt_deg: 0.8, tilt_x_deg: -0.3, tilt_y_deg: 0.7 } : o.tilt,   // the optional tilt keys of the status; null = older firmware (none)
      site_lat: o.site_lat === undefined ? 12.971599 : o.site_lat,
      site_lon: o.site_lon === undefined ? 77.594566 : o.site_lon,
      fuel: { filled_l: 1452.29, drained_l: 678.93, fills: 12, drains: 5, active: 'none', pending_l: 0 },
      coredump: o.coredump ? new Uint8Array(o.coredump).map((_, i) => (i * 7 + 3) & 255) : null,
      serial: o.serial === undefined ? 11 : o.serial, sinceReset: 2, reports: [],
      tokens: 6, tokenAt: 0,
      clockOffsetMs: o.rtc ? (o.rtcOffsetS || 0) * 1000 : null,     // sensor UTC = this clock + offset; null = the sensor does not know the time
      trialUntil: 0, rolledBack: false,
      link: { mode: 'auto', phy: this.fastPhy, pending: false },
      res: { open: false, on: 0, raw: new Array(14).fill(0), probe: null, saved: new Array(14).fill(0), lastMs: 0 },
      emulation: 'electronic',                                       // Resistive Sensor Emulation (set back to electronic by Reset to defaults)   // resistive output calibration
      modbus: { ...MODBUS_DEFAULT },                                 // RS-485 Modbus settings (a board with the port; set back by Reset to defaults)
      // the two temperature sources as they read now (null = cannot be read; the accelerometer is fitted on the C3 board only) and the factory temperature
      // calibration (offsets in degrees, null = none; room_c = the value entered): it is factory data, "Reset to defaults" never touches it
      // accel_fitted: the board has the part (the C3 board; false = a board whose accelerometer was not found); settle_s: the accelerometer has a steady reading
      // (a full minute of readings, which a calibration needs) that many seconds after the sensor starts (0: at once; Infinity: never, for a test)
      tempRaw: { accel_c: o.accel_c === undefined ? 27.0 : o.accel_c, die_c: o.die_c === undefined ? 48.4 : o.die_c, accel_fitted: o.accel_fitted !== false, settle_s: o.accel_settle_s === undefined ? 0 : o.accel_settle_s },
      tempCal: { room_c: null, accel_off_c: null, die_off_c: null },
      bootMs: this.clock.now(),
    };
    this.fill = { stage: 'idle' };
    this.online = true;
    this.out = null;                               // the transport that is connected right now
    this.notifying = false;
    this._timers = new Set();
    this._regsSeq = 100;
    this._logSeq = 1;
    this._logs = [];
    this._resetConn();
    this._challenge = this._newChallenge();
    this._newAt = -1e12;
    this.fails = 0;
    this.lockUntil = 0;
    this.sent = [];                                // every line sent to the phone (for tests); cleared with .sent.length = 0
    this.received = [];                            // every request line received
    this.strays = 0;
    this.stats = { otaChunksOk: 0, otaGaps: 0, otaDups: 0, maxLead: 0 };
    this.lastOta = null;
    this.tickTimer = null;
    this.hooks = {};                               // test hooks: {dropNotifications, swallow:[cmd], delayReply...}; fuel level calibration: {levelRefuse:
                                                   // 'no_reading' | 'moving' | 'height' | 'store' (maint_level refuses; for `store` the real sensor undoes the entry it could not save, so here too nothing changes), noLevel: 'no_reading' | 'starting' |
                                                   // 'safe_mode' | 'no_radar' (no level now: source none and that status word), floorOffMm: number}; RS-485: {modbusState: 'silent' | 'no_level' | 'level' forces
                                                   // the `state` of maint_modbus (the first seconds after a start are 'silent' on the real sensor)}; temperature calibration: {tempcalStore: false} (maint_tempcal answers `store`), {tempcalBusy: true} (`busy`, and no tempcal in maint_state)
  }

  // ------------------------------------------------------------------ connection plumbing
  _timer(kind, fn, ms) {
    const id = this.clock[kind](fn, ms);
    if (id && id.unref) id.unref();
    this._timers.add({ kind, id });
    return id;
  }
  _clearTimers() {
    for (const t of this._timers) this.clock[t.kind === 'setInterval' ? 'clearInterval' : 'clearTimeout'](t.id);
    this._timers.clear();
  }
  _resetConn() {
    this._resEnd();
    this._rawEnd();
    this.subs = new Set();
    this.session = null;
    this.ota = null;
    this.asm = { parts: [], len: 0, skip: false };
    this.s.link = { ...this.s.link, mode: 'auto', pending: false };
    this.s.link.phy = this.fastPhy;
  }
  attach(transport) {
    if (!this.online) throw new Error('offline');
    if (this.out) throw new Error('busy');
    this.out = transport;
    this._resetConn();
  }
  detach(transport, reason) {
    if (this.out !== transport) return;
    this.out = null;
    this.notifying = false;
    if (this.tickTimer) { this.clock.clearInterval(this.tickTimer); this.tickTimer = null; }
    this._resetConn();
    if (transport.up) { transport.up = false; transport.onClose(reason || 'sensor'); }
  }
  enableNotifications() {
    this.notifying = true;
    this._send({ ev: 'hello', proto: 1, fw: this.s.fw, variant: this.variant, chip: this.chip, mac: this.mac, caps: this._caps(), min_app: 1 });
    if (this.tickTimer) this.clock.clearInterval(this.tickTimer);
    this.tickTimer = this._timer('setInterval', () => this._tick(), this.statusMs);
    this._ticks = 0;
  }
  stop() {
    this._clearTimers();
    if (this.tickTimer) { this.clock.clearInterval(this.tickTimer); this.tickTimer = null; }
    if (this.out) this.detach(this.out, 'stopped');
  }
  uptimeS() { return Math.max(0, Math.floor((this.clock.now() - this.s.bootMs) / 1000)); }

  _deliver(fn) {
    if (this.latencyMs > 0) this._timer('setTimeout', fn, this.latencyMs); else queueMicrotask(fn);
  }
  // One line to the phone, cut into pieces of MTU-3 bytes.
  _send(obj) {
    const bytes = utf8(JSON.stringify(obj) + '\n');
    if (bytes.length > MAX_LINE) throw new Error('fake sensor: line of ' + bytes.length + ' bytes (limit ' + MAX_LINE + '): ' + JSON.stringify(obj).slice(0, 80));
    this.sent.push(obj);
    if (this.sent.length > 3000) this.sent.splice(0, 1000);
    if (!this.notifying || !this.out) return;
    if (this.hooks.dropNotifications > 0 && obj.ev !== 'hello') { this.hooks.dropNotifications--; return; }
    if (obj.ev === 'ota' && this.hooks.dropOtaEvents > 0) { this.hooks.dropOtaEvents--; return; }
    const size = this.mtu - 3;
    for (let i = 0; i < bytes.length; i += size) {
      const piece = bytes.slice(i, i + size);
      const tr = this.out;
      this._deliver(() => { if (this.out === tr && tr.up) tr.onData(piece); });
    }
  }
  _reply(id, fields) { this._send({ id, ok: true, ...fields }); }
  _fail(id, code, msg) { this._send({ id, ok: false, err: code, msg: msg || code }); }

  // ------------------------------------------------------------------ incoming bytes
  receive(piece) {
    let start = 0;
    for (;;) {
      const nl = piece.indexOf(10, start);
      const end = nl < 0 ? piece.length : nl;
      const a = this.asm;
      if (!a.skip) {
        a.len += end - start;
        if (a.len + 1 > MAX_LINE) { a.skip = true; a.parts = []; }     // the newline counts: 2048 bytes in all
        else a.parts.push(piece.slice(start, end));
      }
      if (nl < 0) break;
      const done = this.asm;
      this.asm = { parts: [], len: 0, skip: false };
      if (done.skip) this._fail(null, 'line_too_long', 'line longer than ' + MAX_LINE + ' bytes');
      else {
        let n = 0;
        for (const p of done.parts) n += p.length;
        const buf = new Uint8Array(n);
        let o = 0;
        for (const p of done.parts) { buf.set(p, o); o += p.length; }
        let e2 = buf.length;
        if (e2 && buf[e2 - 1] === 13) e2--;
        if (e2) this._line(utf8Decode(buf.subarray(0, e2)));
      }
      start = nl + 1;
      if (start >= piece.length) break;
    }
  }
  _line(text) {
    this.received.push(text);
    let req;
    try { req = JSON.parse(text); } catch (e) { this._fail(null, 'bad_request', 'not JSON'); return; }
    if (!req || typeof req !== 'object' || Array.isArray(req)) { this._fail(null, 'bad_request', 'not an object'); return; }
    if (text.includes('\\')) { this._fail(isUint(req.id) ? req.id : null, 'bad_request', 'backslash in request'); return; }
    for (const [k, v] of Object.entries(req)) {
      if (v !== null && typeof v === 'object' && !(Array.isArray(v) && k === 'topics')) { this._fail(isUint(req.id) ? req.id : null, 'bad_request', 'requests are flat'); return; }
    }
    if (req.cmd === 'ota' && req.id === undefined) { this._otaChunk(req); return; }
    if (!isUint(req.id) || typeof req.cmd !== 'string' || !req.cmd) { this._fail(isUint(req.id) ? req.id : null, 'bad_request', 'id or cmd missing'); return; }
    if (this.hooks.swallow && this.hooks.swallow.includes(req.cmd)) return;       // never answers (timeout tests)
    const h = this['cmd_' + req.cmd];
    if (typeof h !== 'function' || (['debug', 'raw_start', 'raw_stop'].includes(req.cmd) && this.variant !== 'debug')) {
      this._fail(req.id, 'unknown_cmd', 'unknown command'); return;
    }
    const run = () => {
      try {
        const r = h.call(this, req);
        if (r !== undefined) this._reply(req.id, r);
      } catch (e) {
        if (e instanceof Err) this._fail(req.id, e.code, e.msg);
        else throw e;
      }
    };
    if (this.hooks.replyDelayMs) this._timer('setTimeout', run, this.hooks.replyDelayMs); else run();
  }

  // ------------------------------------------------------------------ access control (PROTOCOL.md section 5)
  _need(level) {
    const s = this.session;
    if (!s) throw new Err('no_session', 'login needed');
    const left = this._sessionLeftS();
    if (left <= 0) { this.session = null; throw new Err('no_session', 'login ended'); }
    if (level === 'any') { /* any login */ }
    else if (level === 'maintenance') { if (s.kind !== 'maintenance' || !(s.grant.settings || s.grant.firmware || s.grant.calibration)) throw new Err('grant', 'no maintenance grant'); }
    else if (level === 'settings') { if (s.kind !== 'maintenance' || !s.grant.settings) throw new Err('grant', 'no settings grant'); }
    else if (level === 'firmware') { if (s.kind !== 'maintenance' || !s.grant.firmware) throw new Err('grant', 'no firmware grant'); }
    else if (level === 'calibration') { if (s.kind !== 'maintenance' || !s.grant.calibration) throw new Err('grant', 'no calibration grant'); }
    else if (level === 'service') { if (s.kind !== 'service') throw new Err('grant', 'needs a service login'); }
    s.lastMs = this.clock.now();
    return s;
  }
  _sessionLeftS() {
    const s = this.session;
    if (!s) return 0;
    const now = this.clock.now();
    return Math.max(0, Math.min(s.startMs + s.grant.hours * 3600e3 - now, s.lastMs + 900e3 - now) / 1000);
  }

  // ------------------------------------------------------------------ views
  _lpmm() { return this.s.tank.l_mm * this.s.tank.w_mm / 1e6; }
  // The level at which the capacity is reached (firmware status.h tank_full_mm, fw 4.0.1): capacity / litres per mm; the height when the capacity
  // or the tank area is not above 0. The level SHOWN never goes beyond it, so the level in mm, the litres and the fill percentage reach their end
  // together (the capacity is 100 %).
  _full() {
    const t = this.s.tank, lp = this._lpmm();
    return lp > 0 && t.cap_l > 0 ? t.cap_l / lp : t.h_mm;
  }
  // The top of the tank, for the "level outside the tank" warning ONLY (firmware status.h tank_top_mm): the height or the capacity level, whichever
  // is higher (the two are entered separately and need not agree). Fuel between the capacity level and the height is shown as full and raises no warning.
  _top() {
    const f = this._full(), h = this.s.tank.h_mm;
    return f > h ? f : h;
  }
  // The level the sensor SHOWS. From firmware 4.0.1 it is clamped to 0 .. the capacity level (an entered or tracked level beyond it is shown as
  // that); an older firmware shows what it has.
  _mm() { return this.levelcal ? clamp(this.s.level_mm, 0, this._full()) : this.s.level_mm; }
  // Warning bit 4, "level outside the tank": raised once the level, before the clamp, is more than 5 mm above the top of the tank (the higher of the
  // height and the capacity level; and kept, like every warning bit, until the next calibration). The device raises it at its next reading; here
  // every look at the state does.
  _rangeWarn() {
    const s = this.s;
    if (this.levelcal && s.calibrated && this._noLevelWord() === null && !(s.warn & 4) && s.level_mm > this._top() + 5) s.warn |= 4;
  }
  _litres() { return this._mm() * this._lpmm(); }
  _capacity() { return this.s.tank.cap_l; }
  _pct() { return Math.max(0, Math.min(100, 100 * this._litres() / this._capacity())); }
  _statusWord() {
    if (this.s.fuel.active === 'fill' || this.s.fuel.active === 'drain') return 'moving';
    return 'steady';
  }
  // The status word while the sensor shows NO level (source `none`), else null: not calibrated (firmware 4.0.1), or a test's hooks.noLevel.
  _noLevelWord() {
    if (this.hooks.noLevel) return this.hooks.noLevel;
    if (this.install83 && this.inst.running) return 'not_calibrated';
    return this.levelcal && !this.s.calibrated ? 'not_calibrated' : null;
  }
  _word() { return this._noLevelWord() || this._statusWord(); }
  // The `level` object of maint_state and maint_level (PROTOCOL.md 4.2)
  _levelObj() {
    const s = this.s, valid = this._noLevelWord() === null;
    this._rangeWarn();
    const o = { calibrated: s.calibrated, valid, level_mm: valid ? r2(this._mm()) : null };
    if (s.calibrated) Object.assign(o, { entered_mm: r2(s.entered_mm), floor_off_mm: r2(s.floor_off_mm), warn: s.warn, ...(this.install83 ? { finished: s.finished !== false, notes: this.installPlan.notes || 0, info: this.installPlan.info || 0 } : {}) });
    return o;
  }
  _tank() {
    const t = this.s.tank;
    return { l_mm: r1(t.l_mm), w_mm: r1(t.w_mm), h_mm: r1(t.h_mm), lpmm: r5(this._lpmm()), custom: t.custom, cap_l: r1(t.cap_l) };
  }
  statusObject() {
    this._rangeWarn();
    const s = this.s, lit = this._litres(), cap = this._capacity();
    const o = {
      fw: s.fw, variant: this.variant, chip: this.chip, mac: this.mac,
      level_mm: r2(this._mm()), litres: r2(lit), capacity_l: r1(cap), fill_pct: r1(this._pct()),
      raw_adc: clamp(Math.round(lit * 4095 / cap), 0, 4095),
      source: 'estimate', status: this._statusWord(), age_s: 0.3, temp_c: this._tempC(),
      uptime_s: this.uptimeS(), boots: s.boots, power_interruptions: s.powerInterruptions, changes: s.changes,
      site_id: s.site_id, site_lat: s.site_lat, site_lon: s.site_lon,
      tank: this._tank(), radar: { link: 'ok' },
      fuel: { filled_l: r2(s.fuel.filled_l), drained_l: r2(s.fuel.drained_l), fills: s.fuel.fills, drains: s.fuel.drains, active: s.fuel.active, pending_l: r2(s.fuel.pending_l),
        // fw 4.0.11 (below the measurable level): only when a test or the demo sets them, as older firmware sends none
        ...(s.fuel.below_n !== undefined ? { below: !!s.fuel.below, below_n: s.fuel.below_n } : {}), ...(s.fuel.below_last ? { below_last: s.fuel.below_last } : {}) },
      health: { safe_mode: false, trial: this.clock.now() < s.trialUntil, reset_reason: 'poweron', coredump: !!s.coredump },
    };
    if (s.tilt) Object.assign(o, s.tilt);
    const none = this._noLevelWord();
    if (none) Object.assign(o, { level_mm: 0, litres: 0, fill_pct: 0, raw_adc: 0, source: 'none', status: none });     // no level: the numbers read 0 (PROTOCOL.md 2)
    if (this.levelcal) Object.assign(o, { calibrated: s.calibrated, warn: s.warn });
    if (this.install83) Object.assign(o, { fill_now: !none && this._mm() <= 25, install: this.inst.running ? 'running' : s.calibrated && s.finished === false ? 'unfinished' : '' });
    if (this.variant === 'debug') Object.assign(o, { tracker: 'v6.11', calibration: '0x4242', state: 'confirmed', moving: this._statusWord() === 'moving' });
    return o;
  }
  linkObject() {
    const l = this.s.link;
    return { mode: l.mode, phy: l.phy, rssi: this.rssi, pending: l.pending, mtu: this.mtu };
  }
  regsWords() {
    const s = this.s, w = new Array(this.regsMap === 1 || this.regsMap === null ? 38 : 41).fill(0), lit = this._litres(), cap = this._capacity();
    const u32 = (i, v) => { v = Math.max(0, Math.min(0xfffffffe, Math.round(v))); w[i] = (v >>> 16) & 0xffff; w[i + 1] = v & 0xffff; };
    const s32 = (i, v) => { const x = v | 0; w[i] = (x >>> 16) & 0xffff; w[i + 1] = x & 0xffff; };
    const none = this._noLevelWord();                              // no level: raw level 0, level / volume / percent invalid, `level valid` clear
    w[0] = none ? 0xffff : clamp(Math.round(lit * 4095 / cap), 0, 4095);          // fw 4.0.3: 0xFFFF = no valid level (before, 0)
    const tw = this._tempWhole();
    w[1] = tw ? tw.c & 0xffff : 0x8000;                          // 40002: whole degrees (s16), 0x8000 = neither source can be read
    w[2] = none ? 0xffff : clamp(Math.round(this._mm() * 10), 0, 0xfffe);
    if (none) { w[3] = 0xffff; w[4] = 0xffff; } else u32(3, lit * 100);
    for (let i = 0; i < 3; i++) w[5 + i] = parseInt(this.mac.substr(i * 4, 4), 16);
    const sid = s.site_id || '';
    for (let i = 0; i < 8; i++) w[8 + i] = ((sid.charCodeAt(2 * i) || 0) << 8) | (sid.charCodeAt(2 * i + 1) || 0);
    if (s.site_lat === null) s32(16, 0x7fffffff); else s32(16, Math.round(s.site_lat * 1e6));
    if (s.site_lon === null) s32(18, 0x7fffffff); else s32(18, Math.round(s.site_lon * 1e6));
    w[20] = Math.round(s.tank.l_mm); w[21] = Math.round(s.tank.w_mm); w[22] = Math.round(s.tank.h_mm);
    w[23] = Math.min(65535, s.changes);
    w[24] = STATUS_REG.indexOf(this._word());
    w[25] = (none ? 0 : 1 | 2) | (none === 'no_reading' || none === 'no_radar' ? 0 : 4) | (none === 'safe_mode' ? 8 : 0) | (s.fuel.active === 'none' ? 0 : 16);
    u32(26, s.fuel.filled_l * 100); u32(28, s.fuel.drained_l * 100);
    w[30] = s.fuel.fills; w[31] = s.fuel.drains; w[32] = s.powerInterruptions;
    u32(33, this.uptimeS());
    const [ma, mi, pa] = s.fw.split('.').map(Number);
    w[35] = ma * 2048 + mi * 32 + pa;
    w[36] = 0;
    w[37] = none ? 0xffff : Math.round(this._pct() * 10);
    if (w.length > 38) {                                         // map 2: tilt (0.1 deg); 0xFFFF / 0x8000 while there is no reading or no accelerometer
      const t = s.tilt || {}, tenth = (v, lim) => clamp(Math.round(v * 10), -lim, lim);
      w[38] = t.tilt_deg == null ? 0xffff : tenth(Math.abs(t.tilt_deg), 900);
      w[39] = t.tilt_x_deg == null ? 0x8000 : tenth(t.tilt_x_deg, 900) & 0xffff;
      w[40] = t.tilt_y_deg == null ? 0x8000 : tenth(t.tilt_y_deg, 900) & 0xffff;
    }
    return w;
  }
  regsEvent() {
    const words = this.regsWords(), e = { ev: 'regs', map: this.regsMap, seq: this._regsSeq++ & 0xffff, first: 40001, count: words.length, words };
    if (this.regsMap === null) delete e.map;
    return e;
  }

  // ------------------------------------------------------------------ the periodic work (one tick = statusMs)
  _tick() {
    if (!this.out) return;
    this._ticks++;
    const dt = this.statusMs / 1000, s = this.s;
    const lpmm = this._lpmm();
    if (this.fill.stage === 'filling') {
      const dL = this.pourLps * dt;
      // (fw 4.0.1: a pour ends where the capacity is reached, the level the sensor shows as full; a level already beyond it, entered by an installer,
      // is left as it is)
      s.level_mm = this.levelcal ? Math.max(s.level_mm, Math.min(s.level_mm + dL / lpmm, this._full())) : s.level_mm + dL / lpmm;
      s.fuel.filled_l += dL;
      s.fuel.active = 'fill';
      s.fuel.pending_l = (this._mm() - this.fill.levelBefore) * lpmm;
    } else if (this.burnLps > 0 && this.fill.stage === 'idle') {
      const dL = this.burnLps * dt;
      s.level_mm = Math.max(5, s.level_mm - dL / lpmm);
      s.fuel.drained_l += dL;
      s.fuel.active = 'slow_drain';
    } else {
      s.fuel.active = 'none';
      s.fuel.pending_l = 0;
    }
    if (this.fill.stage === 'filling') { /* pending stays */ }
    if (this.subs.has('status')) this._send({ ev: 'status', ...this.statusObject() });
    if (this.subs.has('regs')) this._send(this.regsEvent());
    if (this.subs.has('link') && this._ticks % 2 === 0) this._send({ ev: 'link', ...this.linkObject() });
    if (this.variant === 'debug') {
      this._addLog('I', 'level ' + r2(s.level_mm) + ' mm, state confirmed');
      if (this._ticks % 2 === 0) this._addLog('D', 'estimate ' + this._ticks + ' took 812 us');
    }
  }
  _addLog(l, m) {
    const line = { s: this._logSeq++, t: this.uptimeS() * 1000, l, m };
    this._logs.push(line);
    if (this._logs.length > 200) this._logs.shift();
    if (this.subs.has('log')) this._send({ ev: 'log', ...line });
  }

  // ------------------------------------------------------------------ commands: general and login
  cmd_hello() { return { proto: 1, fw: this.s.fw, variant: this.variant, chip: this.chip, mac: this.mac, caps: this._caps(), min_app: 1 }; }
  // firmware 4.0.7 and later answers fill_log without a login and says so in hello.caps (`fill_log_open`); older firmware keeps no_session
  _fillLogOpen() { const v = String(this.s.fw).split('.').map(Number); return v[0] > 4 || (v[0] === 4 && (v[1] > 0 || v[2] >= 7)); }
  _caps() { return ['status', 'fill', 'maint', 'ota', 'link', 'regs', 'clock', 'capacity'].concat(this.chip === 'esp32c3' ? ['rescal', 'modbus', 'range'] : [], this.levelcal ? ['levelcal'] : [], this.install83 ? ['install83'] : [], ['tempcal'], this.variant === 'debug' ? ['logs', 'raw'] : [], this.flogOpt ? ['flog'] : [], this._fillLogOpen() ? ['fill_log_open'] : []); }
  cmd_ping() { return {}; }

  // ------------------------------------------------------------------ the field log (FIELDLOG.md 7; open, no login)
  get flog() { if (!this.flogOpt) throw new Err('unknown_cmd', 'unknown command'); if (!this._flog) this._flog = new FakeFieldLog({ clock: this.clock, ...(typeof this.flogOpt === 'object' ? this.flogOpt : {}) }); return this._flog; }
  cmd_flog_info() { return this.flog.info(); }
  cmd_flog_read(req) {
    const f = this.flog;
    if (!isUint(req.pos)) throw new Err('bad_input', 'pos');
    const r = f.ring.read(req.pos, 42);
    this.flogReads = (this.flogReads || 0) + 1;
    const reply = { pos: r.pos, n: r.n, next: r.next, head: r.head, oldest: r.oldest, d: base64Encode(r.d) };
    if (this.hooks.flogDropAfter > 0 && this.flogReads >= this.hooks.flogDropAfter) {          // test hook: the link goes away in the middle of this page's answer
      this.hooks.flogDropAfter = 0;
      this._reply(req.id, reply);
      if (this.out) this.detach(this.out, 'sensor');
      return undefined;
    }
    return reply;
  }
  cmd_flog_sync(req) {
    const f = this.flog;
    if (!isUint(req.t) || !Number.isInteger(req.tz) || req.tz < -840 || req.tz > 840) throw new Err('bad_input', 't/tz');
    f.sync(req.t, req.tz);
    return {};
  }
  cmd_flog_note(req) {
    const f = this.flog;
    if (![1, 2, 3].includes(req.kind) || typeof req.mm !== 'number' || typeof req.litres !== 'number' || !isUint(req.t)) throw new Err('bad_input', 'kind/mm/litres/t');
    f.note(req.kind, req.mm, req.litres, req.t);
    return {};
  }
  cmd_status() { return this.statusObject(); }
  cmd_subscribe(req) {
    const ok = ['status', 'log', 'link', 'regs'];
    if (!Array.isArray(req.topics) || req.topics.some((t) => !ok.includes(t))) throw new Err('bad_input', 'topics');
    if (req.topics.includes('log') && this.variant !== 'debug') this._need('service');
    req.topics.forEach((t) => this.subs.add(t));
    return { topics: [...this.subs] };
  }
  cmd_unsubscribe(req) {
    if (!Array.isArray(req.topics)) throw new Err('bad_input', 'topics');
    req.topics.forEach((t) => this.subs.delete(t));
    return { topics: [...this.subs] };
  }
  _newChallenge() { return 'FS-' + crockfordFrom(this.mac + ':' + (this._chalN = (this._chalN || 0) + 1), 8).replace(/-/g, '-').slice(0, 47); }
  cmd_auth_challenge(req) {
    const now = this.clock.now();
    if (req.new === true && now - this._newAt >= 600e3) { this._challenge = this._newChallenge(); this._newAt = now; }
    return {
      challenge: this._challenge, lockout_s: Math.max(0, Math.ceil((this.lockUntil - now) / 1000)),
      new_wait_s: Math.max(0, Math.ceil((this._newAt + 600e3 - now) / 1000)), mac: this.mac, fw: this.s.fw,
    };
  }
  cmd_auth_response(req) {
    const now = this.clock.now();
    if (!this._challenge) throw new Err('no_challenge', 'call auth_challenge first');
    const code = normalizeCode(req.response);
    if (code.length !== 104 || /[^0-9A-HJKMNP-TV-Z]/.test(code)) throw new Err('format', 'not a valid code');
    if (code !== normalizeCode(this.loginCode)) {                     // a correct response is always accepted, even when locked
      if (now < this.lockUntil) throw new Err('locked', 'locked out');
      if (++this.fails >= 5) this.lockUntil = now + 15 * 60e3;
      throw new Err('wrong', 'signature does not match');
    }
    this.fails = 0;
    this.session = { kind: 'maintenance', grant: { ...this.grant }, startMs: now, lastMs: now };
    this._challenge = this._newChallenge();
    return { kind: 'maintenance', grant: { ...this.grant }, expires_s: Math.round(this._sessionLeftS()) };
  }
  cmd_auth_logout() { this._need('any'); this.session = null; return {}; }

  // ------------------------------------------------------------------ maintenance
  _tankReply() { return { tank: this._tank() }; }
  cmd_maint_state() {
    this._need('maintenance');
    const s = this.s;
    return {
      build: { fw: s.fw, variant: this.variant, chip: this.chip, mac: this.mac },
      session: { expires_s: Math.round(this._sessionLeftS()), idle_s: 0 },
      grant: { ...this.session.grant },
      coredump: { present: !!s.coredump, size: s.coredump ? s.coredump.length : 0 },
      tank: this._tank(),
      ...(this.chip === 'esp32c3' ? { output: this._emuReply(), modbus: this._modbusReply() } : {}),
      ...(this.levelcal ? { level: this._levelObj() } : {}),
      ...(this.hooks.tempcalBusy ? {} : { tempcal: this._tempcalReply() }),                 // (the readings could not be taken: no object)
      ota: { trial: this.clock.now() < s.trialUntil, trial_remaining_s: Math.max(0, Math.round((s.trialUntil - this.clock.now()) / 1000)), rolled_back: s.rolledBack, rejected_version: '', slot_bytes: this.slotBytes },
    };
  }
  _emuReply() { return { emulation: this.s.emulation, min_ohm: 10, max_ohm: this.s.emulation === 'sam1' ? 180 : 200 }; }
  // Resistive Sensor Emulation (PROTOCOL.md 4.2 `maint_output`): 'electronic' (10-200 ohm) or 'sam1' (10-180 ohm); choosing the same again changes and counts nothing.
  cmd_maint_output(req) {
    this._need('settings');
    if (this.chip !== 'esp32c3') throw new Err('bad_input', 'This sensor has no resistive output.');
    if (req.emulation !== 'electronic' && req.emulation !== 'sam1') throw new Err('bad_input', 'emulation: electronic or sam1.');
    if (req.emulation !== this.s.emulation) { this.s.emulation = req.emulation; this.s.changes++; }
    return this._emuReply();
  }
  // What the RS-485 bus gets now (core/modbus_policy.h): 'silent' while the fuel level calibration is not done, 'no_level' (answers, register 40001 = 0xFFFF) while
  // the sensor shows no level, else 'level'. (The real sensor is also silent for the first seconds after a start: hooks.modbusState.)
  _modbusState() {
    if (this.hooks.modbusState) return this.hooks.modbusState;
    const none = this._noLevelWord();
    return none === 'not_calibrated' ? 'silent' : none ? 'no_level' : 'level';
  }
  _modbusReply() { const m = this.s.modbus; return { slave_id: m.slave_id, baud: m.baud, parity: m.parity, stop_bits: m.stop_bits, data_bits: 8, state: this._modbusState() }; }
  // RS-485 (Modbus) line settings (PROTOCOL.md 4.2 `maint_modbus`, settings grant; a board with the port): any of slave_id (1-247), baud, parity (none / even / odd),
  // stop_bits (1 / 2), data_bits (only 8); {default: true} = ID 2, 9600, none, 1 (the other fields are then ignored, as in the firmware). What is not sent stays.
  // The fields are checked in this order, the first wrong one is refused and nothing changes; the same values again change and count nothing.
  cmd_maint_modbus(req) {
    this._need('settings');
    if (this.chip !== 'esp32c3') throw new Err('bad_input', 'This sensor has no RS-485 port.');
    const now = this.s.modbus;
    let m = { ...now };
    const uint = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
    if (req.default === true) m = { ...MODBUS_DEFAULT };
    else {
      if (req.slave_id !== undefined) {
        if (!uint(req.slave_id) || req.slave_id < 1 || req.slave_id > 247) throw new Err('bad_input', 'slave_id: 1 to 247.');
        m.slave_id = req.slave_id;
      }
      if (req.baud !== undefined) {
        if (!uint(req.baud) || !MODBUS_BAUDS.includes(req.baud)) throw new Err('bad_input', 'baud: 1200, 2400, 4800, 9600, 19200, 38400, 57600 or 115200.');
        m.baud = req.baud;
      }
      if (req.parity !== undefined) {
        if (req.parity !== 'none' && req.parity !== 'even' && req.parity !== 'odd') throw new Err('bad_input', 'parity: none, even or odd.');
        m.parity = req.parity;
      }
      if (req.stop_bits !== undefined) {
        if (!uint(req.stop_bits) || (req.stop_bits !== 1 && req.stop_bits !== 2)) throw new Err('bad_input', 'stop_bits: 1 or 2.');
        m.stop_bits = req.stop_bits;
      }
      if (req.data_bits !== undefined && (!uint(req.data_bits) || req.data_bits !== 8)) throw new Err('bad_input', 'data_bits: always 8.');
    }
    if (m.slave_id !== now.slave_id || m.baud !== now.baud || m.parity !== now.parity || m.stop_bits !== now.stop_bits) { this.s.modbus = m; this.s.changes++; }
    return this._modbusReply();
  }
  // ---- temperature calibration (PROTOCOL.md 4.2 `maint_tempcal`, settings grant; both boards: the ESP32-WROVER has no accelerometer, so there only the ESP32 source)
  _tempRaw() {
    const r = this.s.tempRaw, ok = (v) => typeof v === 'number' && Number.isFinite(v);
    const fitted = this.chip === 'esp32c3' && r.accel_fitted !== false, arrived = fitted && ok(r.accel_c);
    return {
      accel_fitted: fitted, accel_settled: arrived && (this.clock.now() - this.s.bootMs) / 1000 >= (r.settle_s === undefined ? 0 : r.settle_s),
      accel_valid: arrived, accel_c: r.accel_c, die_valid: ok(r.die_c), die_c: r.die_c,
    };
  }
  _tempWhole() { return tempWhole(this._tempRaw(), this.s.tempCal); }
  _tempC() { const w = this._tempWhole(); return w ? w.c : null; }
  // the `tempcal` object (maint_tempcal, maint_state): `valid` = usable now (a reading inside the part's working range), `settled` (accelerometer) = a full minute of readings,
  // raw_c = what the part reads (shown even outside its range), offset_c = the stored offset
  _tempcalReply() {
    const raw = this._tempRaw(), cal = this.s.tempCal, w = tempWhole(raw, cal), a = accelReadable(raw), d = dieReadable(raw);
    const num = (arrived, c) => (arrived && Number.isFinite(c) ? Number(cfix(c, 2)) : null);
    return {
      calibrated: tempCalibrated(raw, cal), room_c: cal.room_c, temp_c: w ? w.c : null, source: w ? w.src : 'none',
      accel: { valid: a, settled: a && raw.accel_settled, raw_c: num(raw.accel_valid, raw.accel_c), offset_c: cal.accel_off_c },
      esp32: { valid: d, raw_c: num(raw.die_valid, raw.die_c), offset_c: cal.die_off_c },
    };
  }
  // {room_c: 0..50}: every source readable now gets the offset room - its reading (rounded to 0.01), a source not readable now keeps its earlier offset, it is used at once and
  // counts nothing (factory data). Without room_c only the state. A refusal changes nothing: bad_input (the room value is not a number of 0 to 50, or a source reads further
  // from it than its limit: the text gives the numbers), no_reading (neither source can be read, or the fitted accelerometer has no steady minute of readings yet),
  // busy (hooks.tempcalBusy: the readings could not be taken), store (hooks.tempcalStore = false).
  cmd_maint_tempcal(req) {
    this._need('settings');
    if (this.hooks.tempcalBusy) throw new Err('busy', 'The sensor is busy. Try again.');
    if (Object.prototype.hasOwnProperty.call(req, 'room_c')) {
      const raw = this._tempRaw();
      const c = tempCalCompute(typeof req.room_c === 'number' ? req.room_c : NaN, raw, this.s.tempCal);
      if (c.res === 'room_range') throw new Err('bad_input', 'room_c: the room temperature, 0 to 50 C.');
      if (c.res === 'no_reading') throw new Err('no_reading', 'No temperature reading yet. Wait a few seconds and try again.');
      if (c.res === 'accel_not_ready') throw new Err('no_reading', TEMP_ACCEL_NOT_READY);
      if (c.res === 'accel_offset') throw new Err('bad_input', `The accelerometer reads ${cfix(raw.accel_c, 1)} C, ${cfix(Math.abs(c.bad), 1)} C from the room value (at most ${TEMP_ACCEL_OFF_MAX_C}): check it.`);
      if (c.res === 'die_offset') throw new Err('bad_input', `The ESP32 reads ${cfix(raw.die_c, 1)} C, ${cfix(Math.abs(c.bad), 1)} C from the room value (at most ${TEMP_DIE_OFF_MAX_C}): check it.`);
      if (this.hooks.tempcalStore === false) throw new Err('store', 'Could not save to the device memory.');
      this.s.tempCal = c.cal;
    }
    return this._tempcalReply();
  }

  // The fuel level calibration (PROTOCOL.md 4.2 `maint_level`, calibration grant): without `mm` only the state; with `mm` (the dipstick level, 0 to 400,
  // hundredths kept) the sensor takes that as the level it shows, clears `warn`, and counts one settings change. A refusal changes nothing:
  // no_reading (hooks.noLevel while calibrating), moving (fuel being added or drawn), height and store (hooks.levelRefuse). `store` is the case
  // where the sensor accepted the entry but could not save the calibration record: it undoes the entry (fw 4.0.1), so the level shown stays what it was.
  cmd_maint_level(req) {
    if (!this.levelcal) throw new Err('unknown_cmd', 'unknown command');       // an older firmware has no such command
    this._need('calibration');
    if (req.mm === undefined) return { level: this._levelObj() };
    if (this.install83) throw new Err('bad_input', 'This sensor needs the new installation. Reload this page.');
    if (typeof req.mm !== 'number' || !Number.isFinite(req.mm) || req.mm < LEVEL_CAL_MIN_MM || req.mm > LEVEL_CAL_MAX_MM) throw new Err('bad_input', 'The fuel level must be between 0 and 400 mm.');
    const mm = Math.round(req.mm * 100) / 100, s = this.s;
    let why = this.hooks.levelRefuse || null;
    if (!why && this.hooks.noLevel) why = 'no_reading';
    if (!why && (s.fuel.active === 'fill' || s.fuel.active === 'drain')) why = 'moving';
    if (why) throw new Err(why, LEVEL_REFUSALS[why]);
    s.level_mm = mm; s.entered_mm = mm; s.calibrated = true; s.warn = 0;
    s.floor_off_mm = this.hooks.floorOffMm === undefined ? 0.4 : this.hooks.floorOffMm;
    s.changes++;
    return { level: this._levelObj() };
  }
  // The installation with one can of fuel (PROTOCOL.md 4.2 `maint_install`): the state is open; `begin` needs the calibration approval; the rest needs the visit's number.
  get inst() {
    if (!this._inst) {
      const s = this.s;
      this._inst = new FakeInstall({ now: () => this.clock.now(), plan: this.installPlan, onMounted: () => { s.calibrated = false; },
        onDone: (mm, finished) => { s.level_mm = mm; s.entered_mm = mm; s.floor_off_mm = null; s.calibrated = true; s.finished = finished; s.warn = 0; s.changes++; } });
    }
    return this._inst;
  }
  cmd_maint_install(req) {
    if (!this.install83) throw new Err('unknown_cmd', 'unknown command');
    const v = this.inst, t = this.s.tank;
    if (req.op === 'begin') {
      this._need('calibration');
      if (!t.custom) throw new Err('bad_input', 'Type the inside size of the tank first.');
      if (this.hooks.installRefuse) throw new Err(this.hooks.installRefuse, 'The radar does not measure. Wait a minute and try again.');
      if (v.running && this.clock.now() - v.heard < 10000) throw new Err('busy', 'The sensor is busy. Try again.');      // (its phone silent for 10 s: a new one ends it)
      const visit = v.begin(t.l_mm * t.w_mm / 1e6, t.h_mm);
      return { visit, install: v.object(true) };
    }
    const mine = !!v.visit && req.visit === v.visit;
    if (mine) v.contact();
    if (req.op === undefined) return { install: v.object(mine) };
    if (!mine) throw new Err('visit', 'Another phone runs the installation, or it is over.');
    if (req.op === 'size') {
      if (![req.l_mm, req.w_mm].every((x) => typeof x === 'number' && x >= 10 && x <= 10000)) throw new Err('bad_input', 'Each size must be between 10 and 10000 mm.');
      if (v.running && v.step === 'area' && req.step === 'area') Object.assign(t, { l_mm: req.l_mm, w_mm: req.w_mm });
    }
    if (req.op === 'mm' && req.mm !== null && !(typeof req.mm === 'number' && req.mm >= 0 && req.mm <= 400)) throw new Err('bad_input', 'The fuel level must be between 0 and 400 mm.');
    if (req.op === 'answer' && typeof req.yes !== 'boolean') throw new Err('bad_input', 'yes is true or false.');
    const e = v.ask(req.op, req.step, req.op === 'mm' ? req.mm : req.yes);
    if (e) throw new Err(e, { step: 'This step is over.', busy: 'The sensor is busy. Try again.', visit: 'Another phone runs the installation, or it is over.' }[e] || 'Check the value.');
    return { install: v.object(true) };
  }
  cmd_maint_tank(req) {
    this._need('settings');
    if (req.default === true) { this.s.tank = { l_mm: 1755, w_mm: 790, h_mm: 190, custom: false, cap_l: this.s.tank.cap_l }; this.s.changes++; return this._tankReply(); }
    const ok = (v) => typeof v === 'number' && v >= 10 && v <= 10000;
    const hasDim = ['l_mm', 'w_mm', 'h_mm'].some((k) => req[k] !== undefined), hasCap = req.cap_l !== undefined;
    if (hasDim || !hasCap) {
      if (!ok(req.l_mm) || !ok(req.w_mm) || !ok(req.h_mm)) throw new Err('bad_input', 'l_mm, w_mm, h_mm must be 10 to 10000');
      Object.assign(this.s.tank, { l_mm: req.l_mm, w_mm: req.w_mm, h_mm: req.h_mm, custom: true });
    }
    if (hasCap) {
      if (!(typeof req.cap_l === 'number' && req.cap_l >= 10 && req.cap_l <= 5000)) throw new Err('bad_input', 'cap_l must be 10 to 5000');
      this.s.tank.cap_l = Math.round(req.cap_l * 10) / 10;
    }
    this.s.changes++;
    return this._tankReply();
  }
  cmd_maint_site(req) {
    this._need('settings');
    // 1 to 16 characters, letters digits space and - _ . /, the first a letter or digit, the last not a space (core/site.cpp site_id_valid)
    if (typeof req.site_id !== 'string' || (req.site_id !== '' && !/^[A-Za-z0-9](?:[A-Za-z0-9 _.\/-]{0,14}[A-Za-z0-9_.\/-])?$/.test(req.site_id))) throw new Err('bad_input', 'site_id');
    this.s.site_id = req.site_id === '' ? null : req.site_id;
    this.s.changes++;
    return { site_id: this.s.site_id };
  }
  cmd_maint_location(req) {
    this._need('settings');
    const okNum = (v, lim) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
    if (!okNum(req.lat, 90) || !okNum(req.lon, 180)) throw new Err('bad_input', 'lat/lon');
    if (req.acc_m !== undefined && !okNum(req.acc_m, 1e7)) throw new Err('bad_input', 'acc_m');
    this.s.site_lat = r6(req.lat); this.s.site_lon = r6(req.lon);
    this.s.changes++;
    return { site_lat: this.s.site_lat, site_lon: this.s.site_lon };
  }
  // ---- the sensor clock (PROTOCOL.md 4.2 and 4.5)
  // Unix seconds UTC, or null while the sensor does not know the time. With a clock chip the time is there from the start and survives
  // a restart; without one a phone sets it with maint_time and a restart loses it.
  _utc() { const o = this.s.clockOffsetMs; return o === null ? null : Math.floor((this.clock.now() + o) / 1000); }
  _clockReply() {
    const utc = this._utc();
    // `valid`: the sensor knows the time (PROTOCOL.md 4.5; the envelope's own `ok` is always true here). hooks.clockNoValid leaves it out,
    // like a firmware from before the field.
    const r = { valid: utc !== null, utc, src: utc === null ? 'none' : this.rtc ? 'rtc' : 'phone', rtc: this.rtc };
    if (this.hooks.clockNoValid) delete r.valid;
    return r;
  }
  cmd_clock() { return this._clockReply(); }
  cmd_maint_time(req) {
    this._need('settings');
    if (!Number.isInteger(req.t) || req.t < CLOCK_MIN_S || req.t > CLOCK_MAX_S) throw new Err('bad_input', 't must be unix seconds from 2026-01-01 to 2099-12-31');
    this.s.clockOffsetMs = req.t * 1000 - this.clock.now();
    this.s.changes++;
    return this._clockReply();
  }
  cmd_maint_reset(req) {
    this._need('settings');
    if (req.confirm !== 'RESET') throw new Err('confirm', 'send "confirm":"RESET"');
    if (this.ota || this.clock.now() < this.s.trialUntil) throw new Err('busy', 'update in progress');
    this._timer('setTimeout', () => this._reboot({ reset: true }), 2000);
    return { items: 253, restart_in_s: 2 };                     // tank 1, totals 4, level 8, reports 16, site 32, sensor type 64, Modbus 128
  }
  // ---- resistive output calibration and output test (PROTOCOL.md 4.2 `maint_rescal`; the rules of firmware core/outputs.cpp). A reading is probes + branch;
  // the probes' own resistance is read first and taken off the others. The saved values are the corrected ones.
  _resEnd() {
    const r = this.s && this.s.res;
    if (!r) return;
    r.open = false; r.on = 0; r.raw = new Array(14).fill(0); r.probe = null;
  }
  _resReply(withNom) {
    const r = this.s.res;
    const o = { open: r.open, n: 14, on: r.on, done: r.raw.filter((v) => v > 0).length, probe: r.probe === null ? null : Math.round(r.probe * 1000) / 1000, saved: r.saved.filter((v) => v > 0).length };
    if (withNom) o.nom = RESCAL_NOM.slice();
    return o;
  }
  // The branch combination (a bit mask) whose parallel value is closest to `ohm`, from the saved values (nominal where none); and its value.
  _resBest(ohm) {
    const b = RESCAL_NOM.map((nom, i) => (this.s.res.saved[i] > 0.5 ? this.s.res.saved[i] : nom));
    let best = 1, bestErr = Infinity, bestOhm = 0;
    for (let mask = 1; mask < 1 << 14; mask++) {
      let g = 0;
      for (let i = 0; i < 14; i++) if (mask & (1 << i)) g += 1 / b[i];
      const e = Math.abs(1 / g - ohm);
      if (e < bestErr) { bestErr = e; best = mask; bestOhm = 1 / g; }
    }
    return { mask: best, ohm: bestOhm };
  }
  cmd_maint_rescal(req) {
    this._need('settings');
    if (this.chip !== 'esp32c3') throw new Err('bad_input', 'This sensor has no resistive output.');
    const r = this.s.res, now = this.clock.now();
    if (r.open && now - r.lastMs > 600000) this._resEnd();                       // ten minutes without a command
    const ops = 'op: state, start, probe, on, set, test, save, cancel or clear.';
    if (typeof req.op !== 'string') throw new Err('bad_input', ops);
    if (req.op === 'state') return this._resReply(true);
    if (!['start', 'probe', 'on', 'set', 'test', 'save', 'cancel', 'clear'].includes(req.op)) throw new Err('bad_input', ops);
    r.lastMs = now;
    if (req.op === 'cancel') { this._resEnd(); return this._resReply(false); }
    if (req.op === 'clear') { r.saved = new Array(14).fill(0); this._resEnd(); return this._resReply(false); }
    if (req.op === 'start') {
      if (this.clock.now() < this.s.trialUntil || this.ota) throw new Err('busy', 'Wait until the firmware update has finished.');
      this._resEnd(); r.open = true;
      return this._resReply(true);
    }
    if (!r.open) throw new Err('bad_input', 'Start the calibration first.');
    const branchNo = () => { if (!Number.isInteger(req.n) || req.n < 1 || req.n > 14) throw new Err('bad_input', 'n: the branch, 1 to 14.'); return req.n; };
    if (req.op === 'probe') {
      if (typeof req.ohm !== 'number' || !isFinite(req.ohm)) throw new Err('bad_input', 'ohm: the meter reading with the probes touching, in ohms.');
      if (!(req.ohm >= RESCAL_PROBE_MIN && req.ohm <= RESCAL_PROBE_MAX)) throw new Err('bad_input', `Probes touching: 0 to ${RESCAL_PROBE_MAX} ohm expected.`);
      r.probe = req.ohm;
      return this._resReply(false);
    }
    if (req.op === 'test') {
      if (typeof req.ohm !== 'number' || !isFinite(req.ohm) || req.ohm < 10 || req.ohm > 200) throw new Err('bad_input', 'ohm: the output to test, 10 to 200.');
      const best = this._resBest(req.ohm);
      r.on = 0;
      return Object.assign(this._resReply(false), { target: req.ohm, calc: Math.round(best.ohm * 1000) / 1000, mask: best.mask });
    }
    if (req.op === 'on') { r.on = branchNo(); return this._resReply(false); }
    if (req.op === 'set') {
      const n = branchNo(), i = n - 1;
      if (typeof req.ohm !== 'number' || !isFinite(req.ohm)) throw new Err('bad_input', 'ohm: the measured resistance in ohms.');
      if (r.probe === null) throw new Err('bad_input', 'Read the meter with the probes touching first.');
      const lo = RESCAL_NOM[i] - rescalTol(RESCAL_NOM[i]) + r.probe, hi = RESCAL_NOM[i] + rescalTol(RESCAL_NOM[i]) + r.probe;
      if (!(req.ohm >= lo && req.ohm <= hi)) throw new Err('bad_input', `Branch ${n}: ${fmt5(lo)} to ${fmt5(hi)} ohm expected.`);
      r.raw[i] = req.ohm;
      return this._resReply(false);
    }
    // save: every reading checked again with the probes off
    if (r.probe === null) throw new Err('bad_input', 'Read the meter with the probes touching first.');
    const out = [];
    for (let i = 0; i < 14; i++) {
      if (!(r.raw[i] > 0)) throw new Err('bad_input', `Branch ${i + 1} is not measured yet.`);
      const v = r.raw[i] - r.probe, lo = RESCAL_NOM[i] - rescalTol(RESCAL_NOM[i]), hi = RESCAL_NOM[i] + rescalTol(RESCAL_NOM[i]);
      if (!(v >= lo && v <= hi)) throw new Err('bad_input', `Branch ${i + 1}: ${fmt5(lo + r.probe)} to ${fmt5(hi + r.probe)} ohm expected.`);
      out.push(v);
    }
    r.saved = out;
    this._resEnd();
    return this._resReply(false);
  }
  cmd_maint_restart() {
    this._need('maintenance');
    this._timer('setTimeout', () => this._reboot({}), 2000);
    return { restart_in_s: 2 };
  }
  cmd_coredump_read(req) {
    this._need('any');
    const d = this.s.coredump;
    if (!d) throw new Err('no_dump', 'no crash report');
    const off = req.off === undefined ? 0 : req.off, len = Math.min(512, req.len === undefined ? 512 : req.len);
    if (!isUint(off) || !isUint(len) || off > d.length) throw new Err('bad_input', 'off/len');
    const n = Math.min(len, d.length - off);
    return { size: d.length, off, len: n, d: base64Encode(d.subarray(off, off + n)) };
  }
  cmd_coredump_erase() { this._need('maintenance'); this.s.coredump = null; return {}; }

  _reboot({ reset = false, version = null }) {
    const s = this.s;
    if (!this.rtc) s.clockOffsetMs = null;                       // without a clock chip the time set by a phone is lost at a restart
    if (reset) {
      s.tank = { l_mm: 1755, w_mm: 790, h_mm: 190, custom: false, cap_l: 240 };
      s.fuel = { filled_l: 0, drained_l: 0, fills: 0, drains: 0, active: 'none', pending_l: 0 };
      s.reports = []; s.sinceReset = 0; s.changes++;
      s.site_id = null; s.site_lat = null; s.site_lon = null;               // the site ID and location are cleared too
      s.emulation = 'electronic';                                           // and the sensor type; the factory calibration (s.res.saved) stays
      s.modbus = { ...MODBUS_DEFAULT };                                     // and the RS-485 Modbus settings (items = 253)
      s.calibrated = false; s.warn = 0; s.entered_mm = null; s.floor_off_mm = null;      // the fuel level calibration is cleared (fw 4.0.1)
      this.fill = { stage: 'idle' };
    }
    const prev = s.fw;
    if (version) { s.fw = version; s.changes++; }                // an installed firmware update counts as a settings change
    const tr = this.out;
    if (tr) this.detach(tr, 'reboot');
    this.online = false;
    this._timer('setTimeout', () => {
      this.online = true;
      s.boots++;
      s.bootMs = this.clock.now();
      this._inst = null;                           // (an installation does not survive a restart; the firmware may be another one now)
      if (version) {
        const now83 = verParse(s.fw) >= INSTALL_FW;
        if (now83 !== this.install83) s.calibrated = false;                     // the other method's calibration does not count
        this.install83 = now83;
        this.levelcal = this.levelcal || now83;
      }
      this._logs = [];
      this._logSeq = 1;
      if (version) {
        s.trialUntil = this.clock.now() + this.trialMs;
        if (this.hooks.rollback) {                    // the new firmware fails its own check and the old one comes back
          this._timer('setTimeout', () => { s.fw = prev; s.rolledBack = true; s.trialUntil = 0; this._reboot({}); }, Math.floor(this.trialMs / 2));
        }
      }
    }, this.rebootMs);
  }
  // Test helper: the sensor loses power for a moment.
  powerCycle() { this._reboot({}); }

  // ------------------------------------------------------------------ logs (debug builds; service login on production)
  cmd_logs(req) {
    if (this.variant !== 'debug') this._need('service');
    const since = req.since === undefined ? 0 : req.since;
    if (!isUint(since)) throw new Err('bad_input', 'since');
    const showDebug = req.debug === true;
    const first = this._logs.length ? this._logs[0].s : this._logSeq;
    const lost = Math.max(0, first - since);
    const lines = [];
    const newest = this._logSeq;                                   // (like the firmware: a reader from before a restart starts at what is held)
    let size = 150, next = Math.min(Math.max(since, first), newest);
    for (const l of this._logs) {
      if (l.s < since) continue;
      if (l.l === 'D' && !showDebug) { next = l.s + 1; continue; }
      const sz = utf8(JSON.stringify(l)).length + 1;
      if (size + sz > LOGS_ROOM) break;
      lines.push(l); size += sz; next = l.s + 1;
    }
    return { first, lost: since === 0 ? 0 : lost, uptime_ms: this.uptimeS() * 1000, debug: showDebug, lines, next };
  }
  // The level algorithm's internals (core/commands_debug.cpp): made-up but shaped like the firmware's reply.
  cmd_debug() {
    const level = this.s.level_mm, st = this.hooks.estimateState || 'confirmed';
    return {
      have_estimate: true, t_s: r2((this._rawSeq || 0) / 10), h_mm: r2(level), state: st, cycle: 'anchored', channel: 'surface', uncertain: st !== 'confirmed', stable: true,
      verifying: false, recheck: false, doubt: false, disturbed: false, hb: r2(level), hs: r2(level), b: r2(232.77 + 0.462 * level), s: r2(232.77 - level),
      b_env: r2(232.9 + 0.462 * level), s_env: r2(232.5 - level), pstd: 2.5, n: 1.46229, c0_s: 0.12, leak_mm: 0.01, gap_mm: 0.05,
      stack_free_tracker: 3100, stack_free_radar: 2400, heap_free: 90000,
    };
  }
  // The debug raw stream (PROTOCOL.md 9): 10 `raw` frames a second and a level `estimate` every 4th frame. The echo is made up: the
  // chip's own leakage at the start, the fuel surface and the tank floor (the floor appears (n-1) x level farther away under fuel).
  cmd_raw_start() {
    if (this.s.link.mode === 'range') throw new Err('link_mode', 'Switch the link to fast first (send link with "mode":"fast").');
    this._rawEnd();
    this._rawSeq = 0;
    this._rawTimer = this._timer('setInterval', () => this._rawFrame(), this.rawMs);
    return {
      radar: { start_point: -8, num_points: this.install83 ? RAW_POINTS_83 : RAW_POINTS, step_length: 1, hwaas: 183, sweeps_per_frame: 1, profile: 1, prf: 'PRF_19_5_MHz',
        receiver_gain: 10, frame_rate_hz: 10, base_step_length_m: RAW_STEP_M },
      tick_hz: 1000,
    };
  }
  cmd_raw_stop() { this._rawEnd(); return {}; }
  _rawEnd() {
    if (this._rawTimer) { this.clock.clearInterval(this._rawTimer); this._rawTimer = null; }
  }
  _rawFrame() {
    if (!this.out || !this.notifying) return;
    const seq = this._rawSeq++;
    const level = this.s.level_mm;
    const floor = 232.77 + 0.462 * level, surface = 232.77 - level;
    const pts = this.install83 ? RAW_POINTS_83 : RAW_POINTS;
    const bytes = new Uint8Array(pts * 4), v = new DataView(bytes.buffer);
    for (let i = 0; i < pts; i++) {
      const d = (-8 + i) * RAW_STEP_M * 1000;
      let a = d >= -12.5 ? 22000 * Math.exp(-(d + 12.5) / 12) : 22000 * Math.exp((d + 12.5) / 6);          // the chip's own leakage
      a += 5700 * Math.exp(-0.5 * ((d - floor) / 17) ** 2);                                          // the tank floor
      if (level > 12) a += 420 * Math.exp(-0.5 * ((d - surface) / 10) ** 2);                          // the fuel surface
      const ph = (4 * Math.PI * d) / 4.96;
      const re = a * Math.cos(ph) + (this._rand() - 0.5) * 30, im = a * Math.sin(ph) + (this._rand() - 0.5) * 30;
      v.setInt16(4 * i, Math.max(-32768, Math.min(32767, Math.round(re))), true);
      v.setInt16(4 * i + 2, Math.max(-32768, Math.min(32767, Math.round(im))), true);
    }
    const now = this.clock.now();
    this._send({ ev: 'raw', seq, tick: now % 4294967296, rx: now % 4294967296, temp: 38, flags: this.hooks.rawFlags || 0, iq: base64Encode(bytes) });
    if (seq % 4 === 0) this._send({ ev: 'estimate', seq, t: seq / 10, h: r2(level), out: r2(level), state: this.hooks.estimateState || 'confirmed', cycle: 'anchored', src: 'estimate', flags: this.hooks.estimateFlags || [] });
  }

  // ------------------------------------------------------------------ fill reports (section 6)
  _fillStage() {
    const f = this.fill;
    if (f.stage === 'measuring' && this.clock.now() - f.endMs >= this.settleMinS * 1000) f.stage = 'ready';
    return f.stage;
  }
  // fill_state, fill_start and fill_end (PROTOCOL.md 4.4): the stage and, always last, `last`: the newest report the sensor holds (public, no
  // login) or null. The history, fill_log, needs a login.
  _fillState() {
    if (!this.fillEnabled) return { enabled: false, stage: 'idle', last: null };
    const f = this.fill, stage = this._fillStage(), now = this.clock.now();
    const o = { enabled: true, stage };
    if (stage !== 'idle') {
      o.phone_start = f.phone_start; o.phone_end = f.phone_end || 0; o.tz_min = f.tz_min;
      o.since_start_s = Math.floor((now - f.startMs) / 1000); o.restarted = !!f.restarted;
      if (stage === 'measuring' || stage === 'ready') {
        o.since_end_s = Math.floor((now - f.endMs) / 1000); o.settle_min_s = this.settleMinS; o.settle_max_s = this.settleMaxS;
      }
    }
    o.last = this.s.reports.length ? this.s.reports[0] : null;
    return o;
  }
  _fillOn() { if (!this.fillEnabled) throw new Err('off', 'fill reports are not enabled'); }
  cmd_fill_state() { return this._fillState(); }
  cmd_fill_start(req) {
    this._fillOn();
    const now = this.clock.now();
    if (!isUint(req.t) || !Number.isInteger(req.tz_min) || req.tz_min < -840 || req.tz_min > 840) throw new Err('bad_input', 't/tz_min');
    const hasLat = req.lat !== undefined, hasLon = req.lon !== undefined;
    if (hasLat !== hasLon) throw new Err('bad_input', 'lat and lon come together');
    if (hasLat && (typeof req.lat !== 'number' || typeof req.lon !== 'number' || Math.abs(req.lat) > 90 || Math.abs(req.lon) > 180)) throw new Err('bad_input', 'lat/lon');
    // fw 4.0.1: no report without a level (it would be signed as "sensor 0 L"); only a sensor that has the level calibration, and before `busy`
    if (this.levelcal && !this.s.calibrated) throw new Err('not_calibrated', NOT_CALIBRATED_FILL);
    if (this._fillStage() !== 'idle') throw new Err('busy', 'a fill report is already open');
    this._refillTokens();
    if (this.s.tokens < 1) throw new Err('rate_limited', 'too many fill reports');
    this.fill = { stage: 'filling', phone_start: req.t, tz_min: req.tz_min, startMs: now, levelBefore: this._mm(),
      lat: hasLat ? r6(req.lat) : null, lon: hasLat ? r6(req.lon) : null, restarted: false, devStart: this._utc(),
      flowing: this.s.fuel.active === 'fill' || this.s.fuel.active === 'drain' };      // a fill or a drain was open at Start (flag bit 8)
    return this._fillState();
  }
  cmd_fill_end(req) {
    this._fillOn();
    if (!isUint(req.t)) throw new Err('bad_input', 't');
    if (this._fillStage() !== 'filling') throw new Err('not_open', 'no open fill report');
    Object.assign(this.fill, { stage: 'measuring', phone_end: req.t, endMs: this.clock.now(), devEnd: this._utc() });
    this.s.fuel.active = 'none';
    return this._fillState();
  }
  _refillTokens() {
    const now = this.clock.now();
    if (this.s.tokens < 6 && now - this.s.tokenAt >= 600e3) { this.s.tokens = Math.min(6, this.s.tokens + Math.floor((now - this.s.tokenAt) / 600e3)); this.s.tokenAt = now; }
  }
  cmd_fill_confirm(req) {
    this._fillOn();
    const st = this._fillStage();
    if (st === 'idle') throw new Err('not_open', 'no open fill report');
    if (st === 'filling') throw new Err('not_ready', 'end the fill first');
    if (st === 'measuring') throw new Err('measuring', 'still measuring');
    if (typeof req.litres !== 'number' || !(req.litres >= 0 && req.litres <= 100000)) throw new Err('bad_input', 'litres');
    if (req.moved_m !== undefined && !(Number.isInteger(req.moved_m) && req.moved_m >= 0)) throw new Err('bad_input', 'moved_m');
    const f = this.fill, s = this.s, lpmm = this._lpmm();
    const after = this._mm();
    const sensorL = Math.max(0, (after - f.levelBefore) * lpmm);
    s.serial++; s.sinceReset++;
    s.tokens = Math.max(0, s.tokens - 1); if (!s.tokenAt) s.tokenAt = this.clock.now();
    const tz = f.tz_min, loc = (u) => { const d = new Date((u + tz * 60) * 1000); return { day: d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()], hm: pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) }; };
    const a = f.phone_start > 0 ? loc(f.phone_start) : null, b = f.phone_end > 0 ? loc(f.phone_end) : null;
    const when = a ? a.day + ' ' + a.hm + (b ? '–' + b.hm : '') : 'time unknown';
    const moved = req.moved_m === undefined ? null : req.moved_m;
    const report = {
      serial: s.serial, since_reset: s.sinceReset,
      line: 'Fill report #' + s.serial + ' · PROCOM-SENSOR-' + this.mac + ' · ' + when + ' · operator ' + req.litres.toFixed(1) + ' L · sensor ' + sensorL.toFixed(1) + ' L',
      code: 'FR-' + crockfordFrom(this.mac + s.serial + ':' + req.litres, 24),
      operator_l: r2(req.litres), sensor_l: r2(sensorL), drained_l: 0,
      level_before_mm: r2(f.levelBefore), level_after_mm: r2(after), lpmm: r6(lpmm),
      phone_start: f.phone_start, phone_end: f.phone_end, tz_min: f.tz_min,
      duration_s: Math.floor((f.endMs - f.startMs) / 1000), lookback_s: 0, gen: 1, settings_changes: s.changes,
      flags: (f.restarted ? 1 : 0) | (moved !== null && moved > 100 ? 128 : 0) | (f.flowing ? 256 : 0),
      site_id: s.site_id, site_lat: s.site_lat, site_lon: s.site_lon,
      op_lat: f.lat, op_lon: f.lon, moved_m: moved,
      dev_utc_start: f.devStart === undefined ? null : f.devStart, dev_utc_end: f.devEnd === undefined ? null : f.devEnd,   // the sensor's own clock; null = it was not set
    };
    s.reports.unshift(report);
    if (s.reports.length > 50) s.reports.length = 50;
    s.fuel.fills++;
    this.fill = { stage: 'idle' };
    return { report };
  }
  // Test helper: n finished fill reports, newest first, as if the operator had confirmed them (litres, litres + 1, ...).
  seedReports(n, litres = 40) {
    const s = this.s;
    for (let i = 0; i < n; i++) {
      s.serial++; s.sinceReset++;
      const l = litres + i;
      s.reports.unshift({
        serial: s.serial, since_reset: s.sinceReset,
        line: 'Fill report #' + s.serial + ' · PROCOM-SENSOR-' + this.mac + ' · time unknown · operator ' + l.toFixed(1) + ' L · sensor ' + l.toFixed(1) + ' L',
        code: 'FR-' + crockfordFrom(this.mac + s.serial + ':' + l, 24),
        operator_l: l, sensor_l: l, drained_l: 0, level_before_mm: 100, level_after_mm: 200, lpmm: r6(l / 100),
        phone_start: 0, phone_end: 0, tz_min: 330, duration_s: 60, lookback_s: 0, gen: 1, settings_changes: s.changes, flags: 0,
        site_id: s.site_id, site_lat: s.site_lat, site_lon: s.site_lon, op_lat: null, op_lon: null, moved_m: null, dev_utc_start: null, dev_utc_end: null,
      });
      if (s.reports.length > 50) s.reports.length = 50;
    }
  }
  // The history of the newest 50 reports (litres, times, the site, the operator's position): any login, maintenance or service. Without one
  // it answers no_session (firmware before 4.0.7); the newest report alone is public (fill_state `last`).
  cmd_fill_log(req) {
    if (!this._fillLogOpen()) this._need('any');                       // (fw 4.0.7: open)
    const from = req.from === undefined ? 0 : req.from;
    if (!isUint(from)) throw new Err('bad_input', 'from');
    const all = this.s.reports, reports = [];
    let size = 80;
    for (let i = from; i < all.length; i++) {
      const sz = utf8(JSON.stringify(all[i])).length + 1;
      if (reports.length && size + sz > FILL_LOG_ROOM) break;
      reports.push(all[i]); size += sz;
    }
    return { count: all.length, from, reports };
  }

  // ------------------------------------------------------------------ link and registers (section 4.5)
  cmd_link(req) {
    const l = this.s.link;
    if (req.mode !== undefined) {
      if (!['auto', 'fast', 'range'].includes(req.mode)) throw new Err('bad_input', 'mode');
      l.mode = req.mode;
      l.pending = true;
      this._timer('setTimeout', () => {
        l.pending = false;
        l.phy = req.mode === 'range' && this.coded ? 'coded' : this.fastPhy;
        if (this.out && this.subs.has('link')) this._send({ ev: 'link', ...this.linkObject() });
      }, this.linkSwitchMs);
    }
    return this.linkObject();
  }
  cmd_regs() { const e = this.regsEvent(); delete e.ev; return e; }

  // ------------------------------------------------------------------ firmware update (section 7)
  cmd_ota_begin(req) {
    this._need('firmware');
    if (this.ota || this.clock.now() < this.s.trialUntil) throw new Err('busy', 'an update is in progress or in its trial');
    if (this.install83 && this.inst.running) throw new Err('busy', 'An installation is running.');
    if (this.s.link.mode === 'range') throw new Err('link_mode', 'switch the link to fast first');
    if (!isUint(req.size)) throw new Err('bad_input', 'size');
    if (req.size > this.slotBytes) throw new Err('big', 'larger than the update area');
    if (req.size < 192 + 16) throw new Err('format', 'too small for a package');
    this.ota = { total: req.size, expected: 0, bytes: 0, head: new Uint8Array(192), failed: false, parts: [], lastEventN: 0, chunkLen: 0 };
    return {};
  }
  _rand() { this._seed = (Math.imul(this._seed || 12345, 1103515245) + 12345) >>> 0; return this._seed / 4294967296; }
  _otaChunk(req) {
    const o = this.ota, h = this.hooks;
    if (!o || !this.session) { this.strays++; return; }
    if (!Number.isInteger(req.n) || typeof req.d !== 'string') { this.strays++; return; }
    this.stats.maxLead = Math.max(this.stats.maxLead, req.n - (o.lastEventN || 0));
    // test hooks: lose or repeat a chunk on its way (first transmission only for the explicit sets)
    if (h.dropChunks && h.dropChunks.has(req.n)) { h.dropChunks.delete(req.n); return; }
    if (h.lossRate && this._rand() < h.lossRate) return;
    const again = (h.dupChunks && h.dupChunks.has(req.n)) || (h.dupRate && this._rand() < h.dupRate);
    if (h.dupChunks) h.dupChunks.delete(req.n);
    if (h.noTransferAt !== undefined && req.n === h.noTransferAt) {                      // the sensor lost the transfer (said once)
      h.noTransferAt = undefined;
      this._send({ ev: 'ota_err', err: 'no_transfer', msg: 'no transfer in progress', fatal: false, n: 0, bytes: 0, total: o.total });
      this.ota = null;
      return;
    }
    if (h.shortChunks && h.shortChunks.has(req.n) && req.n === o.expected && req.d.length > 40) {   // a write lost inside a line that spans several
      h.shortChunks.delete(req.n);                                                                // writes: the text is shorter, still valid Base64
      req = { ...req, d: req.d.slice(0, 8) + req.d.slice(28) };
    }
    if (h.softErrChunks && h.softErrChunks.has(req.n) && req.n === o.expected) {         // refused, but the transfer goes on
      h.softErrChunks.delete(req.n);
      this._send({ ev: 'ota_err', err: 'write', msg: 'chunk not stored', fatal: false, n: o.expected, bytes: o.bytes, total: o.total });
      return;
    }
    this._otaChunk1(req);
    if (again && this.ota) this._otaChunk1(req);
  }
  _otaEvent(o) { o.lastEventN = o.expected; this._send({ ev: 'ota', n: o.expected, bytes: o.bytes, total: o.total }); }
  _otaChunk1(req) {
    const o = this.ota;
    if (req.n !== o.expected) {                       // a gap or a repeat: tell the phone which chunk is next
      if (req.n > o.expected) this.stats.otaGaps++; else this.stats.otaDups++;
      this._otaEvent(o);
      return;
    }
    let raw;
    try { raw = base64Decode(req.d); } catch (e) { raw = null; }
    if (!raw || raw.length === 0) {                                              // not strict Base64: refused, the transfer goes on
      this._send({ ev: 'ota_err', err: 'bad_base64', msg: 'The chunk data is not valid base64.', n: o.expected, bytes: o.bytes, total: o.total, fatal: false });
      return;
    }
    // one chunk size for the whole file: a chunk that stops short of the end of the package must be as long as chunk 0
    if (o.expected > 0 && raw.length !== o.chunkLen && o.bytes + raw.length < o.total) {
      this._send({ ev: 'ota_err', err: 'bad_size', msg: 'The chunk is not as long as the first one. Send it again.', n: o.expected, bytes: o.bytes, total: o.total, fatal: false });
      return;
    }
    if (o.expected === 0) o.chunkLen = raw.length;
    for (let i = 0; i < raw.length && o.bytes + i < 192; i++) o.head[o.bytes + i] = raw[i];
    o.parts.push(raw);
    o.bytes += raw.length; o.expected++; this.stats.otaChunksOk++;
    if (o.bytes > o.total) { this._otaFatal('format', 'more data than announced'); return; }
    if (this.otaFail && !o.failed && o.bytes >= this.otaFail.afterBytes) { o.failed = true; this._otaFatal(this.otaFail.err, this.otaFail.msg || 'refused'); return; }
    if (this.strictPackage && o.bytes >= 192 && !o.checked) {
      o.checked = true;
      const magic = utf8Decode(o.head.subarray(0, 8));
      if (magic !== 'MRMFWPK1') { this._otaFatal('format', 'not a firmware package'); return; }
    }
    if (o.expected % 8 === 0 || o.bytes === o.total) this._otaEvent(o);
  }
  _otaFatal(err, msg) {
    const o = this.ota;
    this._send({ ev: 'ota_err', err, msg, fatal: true, n: o.expected, bytes: o.bytes, total: o.total });
    this.ota = null;
  }
  cmd_ota_end() {
    this._need('firmware');
    const o = this.ota;
    if (!o) throw new Err('format', 'no transfer');
    if (this.endFail) { this.ota = null; throw new Err(this.endFail, 'refused at the end'); }
    if (o.bytes !== o.total) throw new Err('format', 'incomplete: ' + o.bytes + ' of ' + o.total);
    let version;
    if (utf8Decode(o.head.subarray(0, 8)) === 'MRMFWPK1') {
      const u = (o.head[32] | o.head[33] << 8 | o.head[34] << 16 | o.head[35] << 24) >>> 0;
      version = (u >>> 16) + '.' + ((u >>> 8) & 255) + '.' + (u & 255);
    } else {
      const p = this.s.fw.split('.').map(Number); version = p[0] + '.' + p[1] + '.' + (p[2] + 1);
    }
    let all = new Uint8Array(o.bytes), at = 0;
    for (const p of o.parts) { all.set(p, at); at += p.length; }
    this.lastOta = all;
    this.ota = null;
    this._timer('setTimeout', () => this._reboot({ version }), 2000);
    return { version, restart_in_s: 2 };
  }
  cmd_ota_abort() { this._need('firmware'); this.ota = null; return {}; }
}

// ---------------------------------------------------------------------- the transport
export class FakeSensorTransport {
  // maxWrite: what the "browser" reports as maxWriteWithoutResponseSize (null: it has none)
  constructor(sensor, { maxWrite = null, otaBytesPerS = 0, clock } = {}) {
    this.sensor = sensor;
    this.maxWrite = maxWrite;
    this.otaBytesPerS = otaBytesPerS;
    this.clock = clock || sensor.clock;
    this.up = false;
    this.picked = false;
    this.writes = [];                 // sizes of the writes, for tests
    this.onData = () => {};
    this.onClose = () => {};
    this.failNextConnects = 0;
  }
  async pick() { this.picked = true; return { name: 'PROCOM-SENSOR-' + this.sensor.mac }; }
  async connect() {
    if (this.failNextConnects > 0) { this.failNextConnects--; throw new ConnectError('ce_failed'); }
    if (!this.sensor.online) throw new ConnectError('ce_notfound');
    try { this.sensor.attach(this); } catch (e) { throw new ConnectError(e.message === 'busy' ? 'ce_notfound' : 'ce_failed'); }
    this.up = true;
    await Promise.resolve();
    this.sensor.enableNotifications();
  }
  async write(bytes, { noResponse = false } = {}) {
    if (!this.up) throw new DisconnectedError();
    if (bytes.length > this.sensor.mtu - 3) throw new Error('fake transport: a write of ' + bytes.length + ' bytes exceeds MTU-3 = ' + (this.sensor.mtu - 3));
    if (this.maxWrite && bytes.length > this.maxWrite) throw new Error('fake transport: write above maxWrite');
    this.writes.push(bytes.length);
    if (noResponse && this.otaBytesPerS > 0) {
      await new Promise((r) => this.clock.setTimeout(r, bytes.length * 1000 / this.otaBytesPerS));
      if (!this.up) throw new DisconnectedError();
    }
    this.sensor.receive(bytes.slice());
  }
  disconnect() {
    if (this.up) { this.up = false; this.sensor.detach(this, 'user'); }
  }
}

// A sensor with demo timing. fast: everything about ten times quicker, for tests and impatient people.
// rtc: the demo sensor has a clock chip that runs 23 s behind the phone (so the Sensor clock card has something to say); without it the
// sensor does not know the time until a phone sets it.
export function createDemo({ fast = false, fw, mac = 'A1B2C3D4E5F6', clock, variant = 'production', rtc = false, phy } = {}) {
  const k = fast ? 10 : 1;
  const sensor = new FakeSensor({
    fw, clock, mac, variant, rtc, phy, rtcOffsetS: -23, level_mm: 123.45, burnLps: 0.02 * k, pourLps: 1.5 * k,
    settleMinS: fast ? 2 : 8, settleMaxS: fast ? 6 : 20, rebootMs: fast ? 1500 : 4000, trialMs: fast ? 1500 : 8000,
    linkSwitchMs: fast ? 300 : 1200, coredump: 1500, flog: true,
  });
  const transport = new FakeSensorTransport(sensor, { maxWrite: 244, otaBytesPerS: fast ? 400000 : 12000, clock });
  return { sensor, transport, loginCode: DEMO_RESPONSE };
}
