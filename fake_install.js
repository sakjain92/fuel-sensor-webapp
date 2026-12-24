// The simulated sensor's `maint_install` (firmware 5.0.1, PROTOCOL.md 4.2; the order of the steps is that of core/visit.cpp), for the demo and the tests.
// `plan` lets a test choose what the sensor finds: {pour: litres missing, lowCan: litres of the can with little fuel (0: none), own2 / own3: true (own hole read again), again: true (the first can moved too fast),
// usual3: true, area: true, notes, info, back: false, code: number (the outcome of the calculation), step: seconds of a still step and of `calc`}
const STILL_LOOKS = 20;
export const STOP_TEXT = {
  1: 'The installation was stopped.', 215: 'Too little fuel. Pour in more fuel.', 234: 'This tank is too large for this sensor. Call support.', 253: 'Type the depth of the tank.',
  345: 'The fuel moved too fast. Take it out slowly with a hose pump.', 347: 'The can took too long. Pour it back and do it again in under 8 minutes.',
  379: 'This sensor is not set for a tank this deep. Call support.', 417: 'The dipstick readings do not fit. Dry the stick and use the usual hole.',
  436: 'Can and tank size do not fit. Check the mark on the can and measure the tank inside.', 514: 'Something is under the sensor. Move the hose away. Foam? Wait 10 minutes.',
  537: 'There is water in the tank. Drain the water.', 549: 'The sensor has moved, or fuel was filled in. Tighten the sensor.',
  611: 'The measurement was interrupted. Pour the can back, then start again.', 612: 'The installation ended: no phone for 10 minutes. Pour the can back, then start again.',
  613: 'Could not save to the device memory. Try again.',
};
const NUMBER = ['water', 'own', 'own2', 'own3', 'usual', 'usual_full', 'usual2', 'usual3'];

export class FakeInstall {
  constructor({ now, plan = {}, onDone = () => {}, onMounted = () => {} }) {
    Object.assign(this, { now, plan, onDone, onMounted });
    this.phase = 'none';
    this.visit = '';
    this.n = 0;
  }
  get running() { this._run(); return this.phase === 'running'; }
  begin(area_m2 = 1.4, depth_mm = 190) {
    this.visit = ('00000000' + (++this.n)).slice(-8) + 'c0ffee83';
    Object.assign(this, { phase: 'running', attempt: 1, little: false, can: 20, litres: 0, level: null, asked: false, heard: this.now() });
    this.started = this.now();
    this.can = 20 / area_m2 > 25 ? 5 : 20;                              // (a small tank: 5 litres)
    this._to('water');
    if (area_m2 > 3) this.stop(234); else if (depth_mm > 400) this.stop(379);
    return this.visit;
  }
  _to(step) { this.step = step; this.at = this.now(); }
  stop(code) { this.phase = 'stopped'; this.code = code; }
  _secs() { return this.plan.step === undefined ? 10 : this.plan.step; }
  _run() {                                                             // what happens by itself: still steps, the calculation, the time limits
    if (this.phase !== 'running') return;
    const s = (this.now() - this.at) / 1000;
    if (this.now() - this.heard > 600000 || this.now() - this.started > 3600000) this.stop(612);
    else if (this.step === 'out' && s > 625) this.stop(347);
    else if (this.step === 'still1' && this.can === 0 && s >= this._secs()) this._to('calc');                 // (not even 5 litres can go out: the dipstick alone)
    else if (/^still/.test(this.step) && s >= this._secs()) this._to({ still1: 'out', still2: 'usual2', still3: 'calc' }[this.step]);
    else if (this.step === 'calc' && s >= this._secs()) this._result();
  }
  _result() {
    const p = this.plan;
    if (p.again && this.attempt === 1) { this.attempt = 2; this._to('usual'); return; }
    if (p.usual3 && !this.asked) { this.asked = true; this._to('usual3'); return; }
    if (p.area && !this.measured) { this._to('area'); return; }
    if (p.code) { this.stop(p.code); return; }
    this.phase = 'done';
    this.finished = !this.little;
    this.onDone(this.level, this.finished);
  }
  contact() { this.heard = this.now(); }
  // -> '' (taken) or the error code of the reply
  ask(op, step, v) {
    this._run();
    if (this.phase !== 'running') return 'visit';
    if (op === 'cancel') { this.stop(1); return ''; }
    if (this.step === 'calc') return 'busy';
    if (step !== this.step) return 'step';
    if (op === 'mm' && NUMBER.includes(step)) {
      if (v === null && step !== 'water' && step !== 'own') return 'bad_input';
      if (step === 'water') { if (v !== null && v >= 5) this.stop(537); else this._to('own'); }
      else if (step === 'own') { if (v !== null) this.onMounted(); this._to('usual'); }
      else if (step === 'usual2') { this._to('back'); }
      else {
        this.level = v;
        if (step === 'usual' && this.attempt === 1 && this.plan.own2) this._to('own2');
        else if (step === 'usual' && this.attempt === 1 && this.plan.pour) { this.litres = this.plan.pour; this._to('pour'); }
        else if (step === 'own2' && this.plan.own3) this._to('own3');
        else if (step === 'own2' || step === 'own3') { this.litres = this.plan.pour || 12; this._to('pour'); }
        else this._to(step === 'usual3' ? 'calc' : 'still1');
      }
    } else if (op === 'answer' && step === 'pour') {
      if (v) this._to('usual_full'); else { this.little = true; this.can = this.plan.lowCan === undefined ? 10 : this.plan.lowCan; this._to('still1'); }
    } else if (op === 'next' && step === 'out') this._to('still2');
    else if (op === 'next' && step === 'back') this._to('still3');
    else if (op === 'size' && step === 'area') { this.measured = true; this._to('calc'); }
    else return 'step';
    return '';
  }
  object(mine) {
    this._run();
    const s = (this.now() - this.at) / 1000, o = { phase: this.phase, mine };
    if (this.phase === 'running') {
      Object.assign(o, { step: this.step, can_l: this.can, litres: this.litres, looks: /^still/.test(this.step) ? Math.min(STILL_LOOKS, Math.floor(STILL_LOOKS * s / (this._secs() || 1))) : 0,
        left_s: this.step === 'out' ? Math.max(0, Math.round(625 - s)) : 0, attempt: this.attempt, little: this.little });
    } else if (this.phase === 'done') {
      Object.assign(o, { finished: this.finished, back_checked: this.plan.back !== false, notes: this.plan.notes || 0, info: this.plan.info || 0, level_mm: Math.round(this.level * 10) / 10 });
    } else if (this.phase === 'stopped') Object.assign(o, { code: this.code, msg: STOP_TEXT[this.code] || '' });
    return o;
  }
}
