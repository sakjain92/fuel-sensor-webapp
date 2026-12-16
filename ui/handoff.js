// The last step of the two Download buttons on Home (Download sensor data: ui/datafile.js; Download fuel fill report: ui/fillfile.js): a made file
// is handed to the operator. ONE implementation for both, so both behave and read the same.
//
// Why two taps: navigator.share() only works straight from a tap (Chrome's transient user activation lasts about 5 seconds), and making the file
// can take longer than that (minutes for the sensor data), so the tap that started it may be used up. When the file is ready the block shows
// "The file ... is ready." and "Share now"; that second tap opens the share sheet, where the operator picks WhatsApp. "Save to Downloads instead"
// saves it here. A browser that cannot share files, and a file over the share limit, get the file in Downloads at once.
//
// Elements, by prefix p ('df', 'ff'): <p>Ready (the ready state), <p>ReadyT (its text), b<P>Share (Share now), b<P>ToDl (Save to Downloads instead),
// <p>Msg (the end message).
import { STR, t } from '../core.js';
import { downloadBlob } from '../export.js';
import { $, msg } from './dom.js';

// Can the share sheet take this File? (desktop, an old Chrome: no)
export function shareable(file) {
  try { return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && !!navigator.canShare({ files: [file] }); } catch (e) { return false; }
}

// One File, made once (File is a Blob: the share sheet and the download both take it); the bytes it was made from can be let go after this.
export function fileOf(bytes, name, mime) {
  return typeof File === 'function' ? new File([bytes], name, { type: mime }) : new Blob([bytes], { type: mime });
}

// shareMax(): the largest file the share sheet is given. onChange(): called when the ready file goes (shared, saved, cleared).
export function fileHandoff(p, { shareMax, onChange = () => {} }) {
  const P = p.charAt(0).toUpperCase() + p.slice(1);
  const ids = { ready: p + 'Ready', readyT: p + 'ReadyT', share: 'b' + P + 'Share', toDl: 'b' + P + 'ToDl', msg: p + 'Msg' };
  // The file that waits for Share now: {name, file (the one File), size, kind ('ok' | 'warn'), readyText, doneText, tooBigText, ...the caller's own}.
  let ready = null;

  // tooBig: the file is over what the share sheet takes, so it is saved here at once and the message says why
  function saveToDownloads(f, tooBig = false) {
    downloadBlob(f.file, f.name);
    msg(ids.msg, tooBig ? f.tooBigText : f.doneText, tooBig ? 'warn' : f.kind);
  }

  // A file is made: share sheet later (Share now), or Downloads now.
  function offer(f) {
    if (f.size > shareMax()) saveToDownloads(f, true);
    else if (shareable(f.file)) {
      ready = f;
      $(ids.readyT).textContent = f.readyText;
      $(ids.readyT).className = 'msg ' + f.kind;
      $(ids.share).disabled = false;                    // (a share that is still open for an earlier file leaves its hidden button as it is)
    } else saveToDownloads(f);
    $(ids.ready).hidden = !ready;
  }
  function clear() { ready = null; $(ids.ready).hidden = true; }

  // Share now: navigator.share is called straight from this tap. The sheet closed without a choice (AbortError) is not an error: the file stays and
  // Share now stays. A share that ends after the file was saved to Downloads, made again or dropped changes nothing: the button is hidden and stays as it is.
  $(ids.share).addEventListener('click', () => {
    const f = ready;
    if (!f) return;
    msg(ids.msg, '', '');
    $(ids.share).disabled = true;
    let pr;
    try { pr = Promise.resolve(navigator.share({ files: [f.file], title: f.name })); } catch (e) { pr = Promise.reject(e); }
    pr.then(() => {
      if (ready !== f) return;
      clear();
      msg(ids.msg, STR.dfShared, 'ok');
      onChange();
    }, (e) => {
      if (ready !== f) return;
      $(ids.share).disabled = false;
      if (e && e.name === 'AbortError') return;
      msg(ids.msg, t('dfShareFail', { e: (e && (e.message || e.name)) || 'error' }), 'warn');
    });
  });
  $(ids.toDl).addEventListener('click', () => {
    const f = ready;
    if (!f) return;
    clear();
    saveToDownloads(f);
    onChange();
  });

  return { offer, clear, get ready() { return ready; } };
}
