// Maintenance (PROTOCOL.md sections 4.2 and 5), without any DOM: the challenge-response login, the settings commands, the
// crash report, reset and restart. The login belongs to the Bluetooth connection: it ends when the link drops, after 15 minutes
// without a command that needs it, when its hours run out, and at a restart.
import { Emitter, realClock, base64Decode, concatBytes } from './util.js';
import {
  phoneClock, respCheck, respNorm, loginErrorKey, validateTank, parseCapacity, validateSiteId, validLatLon, round6, resetPhraseOk, errText, clockInfo,
  fin, LEVEL_CAL_MIN_MM, LEVEL_CAL_MAX_MM, levelErrText, validateModbus, parseRoomTemp, tempcalErrText,
} from './core.js';
import { ProtocolError, DisconnectedError, TimeoutError } from './ble.js';
import { loadFillLog } from './fill.js';

export const IDLE_MS = 15 * 60 * 1000;
const tempcalOf = (r) => ({ calibrated: r.calibrated === true, room_c: r.room_c, temp_c: r.temp_c, source: r.source, accel: r.accel, esp32: r.esp32 });
const modbusOf = (r) => ({ slave_id: r.slave_id, baud: r.baud, parity: r.parity, stop_bits: r.stop_bits, data_bits: r.data_bits, state: r.state });

// maint_level with a dipstick value: firmware 4.0.9 and later answers after its installation (up to ~14 s in the worst case: its own waits).
export const LEVEL_SET_TIMEOUT_MS = 20000;

export class Maintenance extends Emitter {
  constructor({ client, clock = realClock, tzOffsetMin = () => new Date().getTimezoneOffset() }) {
    super();
    Object.assign(this, { client, clock, tzOffsetMin });
    this.session = null;            // {kind, grant, hoursAt, expAt}
    this.state = null;              // latest maint_state reply
    this.level = null;              // the fuel level calibration as last heard (the `level` of maint_state / maint_level; fw 4.0.1 and later), else null
    this.levelAt = 0;               // the clock time of that
    client.on('disconnected', () => this.endSession('connection'));
  }

  get active() { return !!this.session; }
  get grant() { return (this.session && this.session.grant) || {}; }
  get kind() { return this.session ? this.session.kind : ''; }
  // ms until the login ends: its hours or 15 minutes without use, whichever comes first
  sessionLeftMs() { return this.session ? Math.max(0, this.session.expAt - this.clock.now()) : 0; }
  touch() {
    const s = this.session;
    if (s) s.expAt = Math.min(s.hoursAt, this.clock.now() + IDLE_MS);
  }
  endSession(reason) {
    if (!this.session) return;
    this.session = null;
    this.state = null;
    this.level = null;
    this.levelAt = 0;
    this.emit('ended', reason);
  }
  _clock() { return phoneClock(this.clock.now(), this.tzOffsetMin()); }

  // ---- login
  async getChallenge({ isNew = false } = {}) {
    const r = await this.client.request('auth_challenge', { t: this._clock().t, new: isNew ? true : undefined });
    return { challenge: r.challenge, lockoutS: r.lockout_s || 0, newWaitS: r.new_wait_s || 0, mac: r.mac, fw: r.fw };
  }
  // text: what the operator pasted. Resolves {ok: true, grant, kind, expiresS} or {ok: false, key, ...}.
  async login(text) {
    const c = respCheck(text);
    if (!String(text || '').trim()) return { ok: false, key: 'respEmpty' };
    try {
      const r = await this.client.request('auth_response', { response: respNorm(c.code), t: this._clock().t });
      const now = this.clock.now();
      const hours = r.grant && Number.isFinite(r.grant.hours) ? r.grant.hours : 1;
      this.session = { kind: r.kind, grant: r.grant || {}, hoursAt: now + hours * 3600e3, expAt: now + (Number.isFinite(r.expires_s) ? r.expires_s : 900) * 1000 };
      this.emit('login', this.session);
      return { ok: true, kind: r.kind, grant: this.session.grant, expiresS: r.expires_s };
    } catch (e) {
      // No answer: the sensor may have accepted the reply code and logged this connection in (it uses the code up, so a second try with the
      // same reply says "no longer valid"). The same goes for that second try. Ask the sensor whether this connection holds a login.
      if (e instanceof TimeoutError || (e instanceof ProtocolError && e.code === 'no_challenge')) {
        const held = await this._adopt();
        if (held) return held;
      }
      if (!(e instanceof ProtocolError)) return { ok: false, key: 'errNet', text: errText(e) };
      const out = { ok: false, key: loginErrorKey(e.code), code: e.code };
      if (e.code === 'locked' || e.code === 'wrong') {
        try { out.lockS = (await this.getChallenge()).lockoutS; } catch (e2) { /* no countdown then */ }
      }
      return out;
    }
  }
  // The login this connection already holds on the sensor (maint_state needs one): taken over by the page, or null.
  async _adopt() {
    try {
      const r = await this.client.request('maint_state');
      const g = r.grant || {}, now = this.clock.now();
      const hours = Number.isFinite(g.hours) ? g.hours : 1;
      const left = r.session && Number.isFinite(r.session.expires_s) ? r.session.expires_s : 900;
      this.session = { kind: 'maintenance', grant: g, hoursAt: now + hours * 3600e3, expAt: now + left * 1000 };
      this.state = r;
      this._takeLevel(r.level);
      this.emit('login', this.session);
      return { ok: true, kind: 'maintenance', grant: g, expiresS: left };
    } catch (e) { return null; }
  }
  async logout() {
    if (this.session && this.client.connected) { try { await this.client.request('auth_logout', {}, { timeoutMs: 3000 }); } catch (e) { /* ends with the link anyway */ } }
    this.endSession('logout');
  }

  // ---- every command that needs a login goes through here
  async _call(cmd, fields, opts) {
    try {
      const r = await this.client.request(cmd, fields, opts);
      this.touch();
      return r;
    } catch (e) {
      if (e instanceof ProtocolError && e.code === 'no_session') this.endSession('device');
      throw e;
    }
  }
  async _act(fn) {
    try { return { ok: true, ...(await fn()) }; } catch (e) {
      if (e instanceof ProtocolError || e instanceof DisconnectedError || e.name === 'TimeoutError') return { ok: false, error: e, text: errText(e), ended: e instanceof ProtocolError && e.code === 'no_session' };
      throw e;
    }
  }

  // maint_state: grant, tank, crash report, trial state. Its `expires_s` is the sensor's own count, so it replaces ours.
  async loadState() {
    const res = await this._act(async () => {
      const r = await this.client.request('maint_state');
      this.state = r;
      this._takeLevel(r.level);
      if (this.session) {
        if (r.grant) this.session.grant = r.grant;
        if (r.session && Number.isFinite(r.session.expires_s)) this.session.expAt = this.clock.now() + r.session.expires_s * 1000;
      }
      this.emit('state', r);
      return { state: r };
    });
    if (!res.ok && res.ended) this.endSession('device');
    return res;
  }

  async saveTank(l, w, h) {
    const v = validateTank(l, w, h);
    if (!v.ok) return { ok: false, err: 'input', v };
    return this._act(async () => ({ tank: (await this._call('maint_tank', { l_mm: v.l.v, w_mm: v.w.v, h_mm: v.h.v })).tank }));
  }
  async saveCapacity(text) {
    const v = parseCapacity(text);
    if (!v.ok) return { ok: false, err: 'input', v };
    return this._act(async () => ({ tank: (await this._call('maint_tank', { cap_l: v.v })).tank }));
  }
  // Resistive Sensor Emulation (`maint_output`, settings grant; a board with the resistive output): 'electronic' (10-200 ohm) or 'sam1' (10-180 ohm).
  async saveEmulation(emulation) {
    return this._act(async () => {
      const r = await this._call('maint_output', { emulation });
      return { output: { emulation: r.emulation, min_ohm: r.min_ohm, max_ohm: r.max_ohm } };
    });
  }
  // RS-485 (Modbus) settings (`maint_modbus`, settings grant; a board with the RS-485 port, hello.caps `modbus`). The values are checked here first, with the
  // firmware's lists: slave ID 1-247, baud 1200 ... 115200, parity none / even / odd, stop bits 1 / 2 (a bad one answers {ok: false, err: 'input', v}, nothing is
  // sent). The reply is what the sensor stored: {modbus: {slave_id, baud, parity, stop_bits, data_bits, state}}.
  async saveModbus({ slave_id, baud, parity, stop_bits } = {}) {
    const v = validateModbus({ slave_id, baud, parity, stop_bits });
    if (!v.ok) return { ok: false, err: 'input', v };
    return this._modbus(v.values);
  }
  // slave ID 2, 9600 baud, no parity, 1 stop bit
  useDefaultModbus() { return this._modbus({ default: true }); }
  async _modbus(fields) {
    const r = await this._act(async () => ({ modbus: modbusOf(await this._call('maint_modbus', fields)) }));
    if (r.ok) { if (this.state) this.state = { ...this.state, modbus: r.modbus }; }                     // (what the sensor stored is what the card shows from now on)
    else if (r.error && r.error.name === 'ProtocolError' && r.error.code === 'bad_input' && r.error.msg) r.text = r.error.msg;   // the sensor's own words: "slave_id: 1 to 247."
    return r;
  }
  // Temperature calibration (`maint_tempcal`, settings grant; hello.caps `tempcal`, fw 4.0.4): a one-time step at the factory. readTempCal() asks for the state only;
  // saveTempCal(text) takes the room temperature as typed (a number, 0 to 50, at most 2 decimals: checked here first, a wrong one answers {ok: false, err: 'input', v} and
  // nothing is sent). Both answer {ok, tempcal} with what the sensor says now ({calibrated, room_c, temp_c, source, accel, esp32}); a refusal answers the sensor's own
  // sentence in `text` and changes nothing. It replaces the whole earlier calibration.
  readTempCal() { return this._tempcal({}); }
  async saveTempCal(text) {
    const v = parseRoomTemp(text);
    if (!v.ok) return { ok: false, err: 'input', v };
    return this._tempcal({ room_c: v.v });
  }
  async _tempcal(fields) {
    const r = await this._act(async () => ({ tempcal: tempcalOf(await this._call('maint_tempcal', fields)) }));
    if (r.ok) { if (this.state) this.state = { ...this.state, tempcal: r.tempcal }; }              // (what the sensor says is what the card shows from now on)
    else if (r.error) r.text = tempcalErrText(r.error);
    return r;
  }
  async useDefaultTank() { return this._act(async () => ({ tank: (await this._call('maint_tank', { default: true })).tank })); }

  async saveSite(text) {
    const v = validateSiteId(text);
    if (!v.ok) return { ok: false, err: 'input', v };
    if (v.empty) return { ok: false, err: 'empty' };                 // clearing is a separate, deliberate button
    return this._act(async () => ({ site_id: (await this._call('maint_site', { site_id: v.value })).site_id }));
  }
  async clearSite() { return this._act(async () => ({ site_id: (await this._call('maint_site', { site_id: '' })).site_id })); }

  async saveLocation({ lat, lon, acc }) {
    if (!validLatLon(lat, lon)) return { ok: false, err: 'input' };
    const acc_m = Number.isFinite(acc) && acc >= 0 ? Math.min(100000, Math.round(acc)) : undefined;
    return this._act(async () => {
      const r = await this._call('maint_location', { lat: round6(lat), lon: round6(lon), acc_m });
      return { site_lat: r.site_lat, site_lon: r.site_lon };
    });
  }

  // The history of the newest 50 fill reports -> {ok, log: {reports, count}}. fill_log needs a login of any kind (PROTOCOL.md 4.4, 5): it goes
  // through the session like the settings commands, so that a login the sensor has ended is noticed (no_session ends it here too).
  async readFillLog(opts) {
    return this._act(async () => ({ log: await loadFillLog({ request: (cmd, fields, o) => this._call(cmd, fields, o) }, opts) }));
  }

  // The sensor's clock (PROTOCOL.md 4.5: `clock` needs no login) compared with this phone's -> {ok, clock: {set, utc, src, rtc, diffS}}
  async readClock() {
    return this._act(async () => {
      const t0 = this.clock.now();
      const r = await this.client.request('clock');
      return { clock: clockInfo(r, (t0 + this.clock.now()) / 2) };
    });
  }
  // maint_time: the sensor takes this phone's unix seconds (settings grant; counts as a settings change). The reply is the clock reply.
  async setClockFromPhone() {
    return this._act(async () => {
      const r = await this._call('maint_time', { t: Math.floor(this.clock.now() / 1000) });
      return { clock: clockInfo(r, this.clock.now()) };
    });
  }

  // ---- fuel level calibration (`maint_level`, calibration grant; fw 4.0.1 and later, hello.caps `levelcal`). The installer's dipstick reading
  // becomes the level the sensor shows. Both calls answer {ok, level} with the sensor's `level` {calibrated, valid, level_mm (null while no level is
  // shown), and once calibrated entered_mm, floor_off_mm, warn}; a refusal changes nothing on the sensor and answers {ok: false, text}, where `text`
  // is the sensor's own sentence (no_reading, moving, height, store, bad_input; 4.0.9 and later also interrupted, no_radar_calibration,
  // too_little_fuel, echoes_not_found, too_much_fuel, fuel_moving, dipstick_mismatch) or an own one when it sent none.
  // Firmware 4.0.9 and later measures the installation before it answers (about a second, at most a few): the set call waits up to
  // LEVEL_SET_TIMEOUT_MS (older firmware answers at once, so nothing changes for it).
  _takeLevel(lv) {
    if (lv && typeof lv === 'object') { this.level = lv; this.levelAt = this.clock.now(); }
  }
  async _level(fields, opts) {
    const r = await this._act(async () => {
      const rep = await this._call('maint_level', fields, opts);
      this._takeLevel(rep.level);
      return { level: this.level };
    });
    if (!r.ok && r.error) r.text = levelErrText(r.error);
    return r;
  }
  levelState() { return this._level({}); }
  // mm: the dipstick reading, 0 to 400 (hundredths kept). The confirmation ("Set the fuel level to 87.5 mm?") is the screen's job, before this call.
  async levelSet(mm) {
    if (!fin(mm) || mm < LEVEL_CAL_MIN_MM || mm > LEVEL_CAL_MAX_MM) return { ok: false, err: 'input' };
    return this._level({ mm: Math.round(mm * 100) / 100 }, { timeoutMs: LEVEL_SET_TIMEOUT_MS });
  }

  // typed: what the operator typed into the confirmation box (it must read RESET)
  async resetDefaults(typed) {
    if (!resetPhraseOk(typed)) return { ok: false, err: 'phrase' };
    return this._act(async () => {
      const r = await this._call('maint_reset', { confirm: 'RESET' });
      this.client.expectClose();
      this.endSession('reset');
      return { restartInS: r.restart_in_s, items: r.items };
    });
  }
  async restart() {
    return this._act(async () => {
      const r = await this._call('maint_restart');
      this.client.expectClose();
      this.endSession('restart');
      return { restartInS: r.restart_in_s };
    });
  }

  // ---- resistive output calibration (`maint_rescal`, settings grant; a proof of concept: production does it over the UART). Each call answers
  // {ok, state} with the sensor's reply: open, n, on, done, probe (ohm or null), saved (values in the device memory), nom (start and state); `test` also
  // target, calc (the ohms the sensor calculates for it) and mask.
  async _rescal(fields) {
    const r = await this._act(async () => ({ state: await this._call('maint_rescal', fields) }));
    // the sensor's own words are the useful ones here (which branch, which limits): "Branch 12: 74.25 to 78.75 ohm expected."
    if (!r.ok && r.error && r.error.name === 'ProtocolError' && (r.error.code === 'bad_input' || r.error.code === 'busy') && r.error.msg) r.text = r.error.msg;
    return r;
  }
  rescalState() { return this._rescal({ op: 'state' }); }
  rescalStart() { return this._rescal({ op: 'start' }); }
  rescalOn(n) { return this._rescal({ op: 'on', n }); }
  rescalProbe(ohm) { return this._rescal({ op: 'probe', ohm }); }
  rescalTest(ohm) { return this._rescal({ op: 'test', ohm }); }
  rescalSet(n, ohm) { return this._rescal({ op: 'set', n, ohm }); }
  rescalSave() { return this._rescal({ op: 'save' }); }
  rescalCancel() { return this._rescal({ op: 'cancel' }); }
  rescalClear() { return this._rescal({ op: 'clear' }); }

  // The crash report in pages of up to 512 bytes. onProgress(0..1); shouldCancel() -> true stops.
  async readCoredump({ onProgress, shouldCancel } = {}) {
    return this._act(async () => {
      const parts = [];
      let off = 0, size = Infinity, pages = 0;
      while (off < size) {
        if (shouldCancel && shouldCancel()) return { cancelled: true };
        if (++pages > 8192) throw new ProtocolError('too_big', 'crash report is too large');
        const r = await this._call('coredump_read', { off, len: 512 });
        const part = base64Decode(r.d || '');
        if (r.off !== off || part.length !== r.len || (part.length === 0 && off < r.size)) throw new ProtocolError('bad_request', 'unexpected crash report page');
        size = r.size;
        parts.push(part);
        off += part.length;
        if (onProgress) onProgress(size ? Math.min(1, off / size) : 1);
      }
      return { bytes: concatBytes(...parts), size };
    });
  }
  async eraseCoredump() { return this._act(async () => { await this._call('coredump_erase'); return {}; }); }
}
