// The installation with one can of fuel (firmware 5.0.1 and later: hello.caps `install83`, PROTOCOL.md `maint_install`), without any DOM. The SENSOR
// owns the order of the steps; this app shows the step the sensor names and sends the answer to it. `begin` needs the calibration approval;
// it answers with the visit number, and with that number everything goes on after a lost connection, without a new login.
import { Emitter, realClock } from './util.js';
import { errText, fin, verParse } from './core.js';

export const INSTALL_FW = verParse('5.0.1');
export const POLL_MS = 1000;
export const DIP_AGREE_MM = 2;                       // every dipstick value: two readings that agree this well; the mean is sent
export const CAL83_FW = verParse('5.0.3');             // does not take over the calibration of 5.0.1 / 5.0.2 (nor they its own)
export const MAX_AREA_M2 = 3, MAX_DEPTH_MM = 400;
export const LATE_S = 175;                           // (the sensor allows almost 11 minutes for the can: remind after 8)

// Two typed readings of the dipstick -> {ok, mm, ask} or {ok: false, err: 'empty' | 'num' | 'range' | 'differ'}. ask: the value may have been typed
// in cm (every value typed in cm is at most a tenth of the depth; depth not known: under 40 mm): ask once more, never refuse.
export function twoDips(a, b, depth_mm) {
  const v = [];
  for (const s of [a, b]) {
    const x = String(s == null ? '' : s).trim().replace(',', '.');
    if (!x) return { ok: false, err: 'empty' };
    if (!/^(\d{1,4}(\.\d*)?|\.\d+)$/.test(x)) return { ok: false, err: 'num' };
    if (!(parseFloat(x) <= MAX_DEPTH_MM)) return { ok: false, err: 'range' };
    v.push(parseFloat(x));
  }
  if (Math.abs(v[0] - v[1]) > DIP_AGREE_MM) return { ok: false, err: 'differ' };
  const mm = Math.round((v[0] + v[1]) * 50) / 100;
  return { ok: true, mm, ask: depth_mm > 0 ? 10 * mm <= depth_mm : mm < 40 };
}

// Can this tank be installed at all? tank: the sensor's `tank` object. '' or 'size' (not typed yet) | 'large'
export function tankProblem(tank) {
  if (!tank || !tank.custom || !fin(tank.l_mm) || !fin(tank.w_mm) || !fin(tank.h_mm)) return 'size';
  return tank.l_mm * tank.w_mm / 1e6 > MAX_AREA_M2 || tank.h_mm > MAX_DEPTH_MM ? 'large' : '';
}

// Which calibration a firmware keeps: 0 below 5.0.1, 1 from 5.0.1, 2 from 5.0.3.
const calGen = (v) => (v >= CAL83_FW ? 2 : v >= INSTALL_FW ? 1 : 0);

// Before an upload: does this package take the sensor to a newer kind of calibration ('to'), or back to an older one ('back')? Both ways the
// sensor is not calibrated afterwards: its output is open and the generator does not run until somebody has calibrated it on site.
export function updateStopsGenerator(installed, target) {
  const a = verParse(installed), b = verParse(target);                 // (a < 0: not known: better one warning too many)
  if (b < 0) return '';
  return calGen(b) > calGen(a) ? 'to' : calGen(b) < calGen(a) ? 'back' : '';
}

const KEY = 'visit83:';
const KEEP_MS = 2 * 3600 * 1000;                     // (the sensor ends a visit after 60 minutes: an older number is of no use)
export class Installation extends Emitter {
  constructor({ client, storage, clock = realClock }) {
    super();
    Object.assign(this, { client, storage, clock });
    this.state = null;                             // the `install` object as last heard
    this.visit = '';                               // the number of the visit this phone runs
    this.mac = '';
    this.gone = false;                             // the sensor was switched off during the visit (it is over)
    this._timer = null;
    this._busy = false;
    client.on('disconnected', () => this._stop());
  }
  get running() { return !!this.visit && (!this.state || this.state.phase === 'running'); }
  // A sensor is connected: is there a visit of this phone to go on with? Resolves true when it runs.
  async resume(mac) {
    if (this.mac === mac && this.visit && this.state && this.state.phase !== 'running') return false;    // the outcome is still on the screen
    this.mac = mac || '';
    this.gone = false;
    const [number, since] = (this.storage.get(KEY + this.mac) || '').split(' ');
    const age = this.clock.now() - Number(since);
    this.visit = number && age >= 0 && age < KEEP_MS ? number : '';
    if (!this.visit) this._forget();
    this.state = null;
    if (!this.visit) return false;
    await this.poll();
    if (this.running) this._start();
    return !!this.visit || this.gone;
  }
  _forget() { this.visit = ''; this.storage.del(KEY + this.mac); }
  // Another sensor is connected, one without this installation. What is stored for the first one stays.
  leave() { this._stop(); this.visit = ''; this.state = null; this.gone = false; this.mac = ''; }
  // The outcome was read: the next installation starts from the beginning.
  dismiss() { this._stop(); this._forget(); this.state = null; this.gone = false; }
  _take(r) {
    if (r && r.install && typeof r.install === 'object') this.state = r.install;
    const s = this.state;
    if (s && s.phase !== 'running') this._stop();
    if (s && (s.phase === 'done' || s.phase === 'stopped')) this.storage.del(KEY + this.mac);       // it is over: a later restart of the sensor is no news
    if (s && this.visit && (s.phase === 'none' || s.mine === false)) {      // switched off meanwhile, or another phone has begun a new one
      this.gone = s.phase === 'none';
      this._stop();
      this._forget();
    }
    this.emit('change', this.state);
  }
  async _call(fields) {
    const asked = this.visit;
    try {
      const r = await this.client.request('maint_install', fields, { timeoutMs: 20000 });
      if (r.visit) { this.visit = r.visit; this.storage.set(KEY + this.mac, r.visit + ' ' + this.clock.now()); }
      else if (asked !== this.visit) return { ok: true };                 // (asked before this phone had its number: old news)
      this._take(r);
      return { ok: true };
    } catch (e) {
      return { ok: false, code: (e && e.code) || '', text: errText(e) };
    }
  }
  poll() { return this._call(this.visit ? { visit: this.visit } : {}); }
  async begin() {
    const r = await this._call({ op: 'begin' });
    if (r.ok) { this.gone = false; this._start(); }
    else if (r.code === 'busy') await this.poll();                        // (one may be running: this phone's own, whose number got lost, or another one's)
    return r;
  }
  // One answer to the step now shown. A step that is over in the meantime (a double tap, a lost reply) is no error: the state says how it goes on.
  async _answer(fields) {
    if (!this.visit || !this.state) return { ok: false, code: 'visit', text: '' };
    const r = await this._call({ visit: this.visit, step: this.state.step, ...fields });
    if (!r.ok && r.code === 'step') return this.poll();
    return r;
  }
  mm(v) { return this._answer({ op: 'mm', mm: v }); }                  // null: not measured
  yes(v) { return this._answer({ op: 'answer', yes: !!v }); }
  next() { return this._answer({ op: 'next' }); }
  size(l, w) { return this._answer({ op: 'size', l_mm: l, w_mm: w }); }
  cancel() { return this._call({ op: 'cancel', visit: this.visit }); }
  _start() {
    if (this._timer !== null) return;
    this._timer = this.clock.setInterval(async () => {                 // also tells the sensor that the phone is still here
      if (this._busy) return;
      this._busy = true;
      await this.poll();
      this._busy = false;
    }, POLL_MS);
  }
  _stop() { if (this._timer !== null) { this.clock.clearInterval(this._timer); this._timer = null; } }
}
