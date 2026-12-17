import { useRef, useState } from 'react';
import { deleteSigns, login, logout, saveSign } from '../firebase.js';
import { isMovingSign, makeFeature, motionVector } from '../utils/classifier.js';
import { useHandTracker } from '../utils/handTracker.js';
import { normalizeLabel } from '../utils/signGroups.js';
import CameraStage from './CameraStage.jsx';
import ABCTrainer from './ABCTrainer.jsx';

const SAMPLE_COUNT = 15;
const CAPTURE_INTERVAL = 1000 / (SAMPLE_COUNT - 1);


export default function AdminTrainer({ signs, user, adminUid, configured }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [showML, setShowML] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deleteMessage, setDeleteMessage] = useState('');
  const [samples, setSamples] = useState([]);
  const [signType, setSignType] = useState('still');
  const [handCount, setHandCount] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const captureRef = useRef(null);
  const isAdmin = Boolean(user && adminUid && user.uid === adminUid);
  const [target, setTarget] = useState(null);
  const recorder = useRef(null);
  const duplicate = word.trim() ? signs.find((sign) => normalizeLabel(sign.word) === normalizeLabel(word)) : null;
  const visibleSigns = signs.filter((sign) => normalizeLabel(sign.word).includes(normalizeLabel(search)));
  const selectedSigns = signs.filter((sign) => selectedIds.has(sign.id));

  const tracker = useHandTracker(cameraOn && isAdmin, (hands) => {
    const capture = captureRef.current;
    if (!capture) return;
    const now = performance.now();
    if (now - capture.started > 5000) {
      captureRef.current = null;
      setMessage('Capture timed out. Hold the sign in view and try again.');
      return;
    }
    if (now < capture.started + capture.vectors.length * CAPTURE_INTERVAL) return;
    const feature = makeFeature(hands);
    if (!feature) return;
    if (capture.handCount && feature.handCount !== capture.handCount) return;
    capture.handCount = feature.handCount;
    if (!capture.origin) capture.origin = feature;
    capture.vectors.push(capture.type === 'moving' ? motionVector(feature, capture.origin) : feature.vector);
    setSamples([...capture.vectors]);
    setHandCount(feature.handCount);
    if (capture.vectors.length === SAMPLE_COUNT) {
      captureRef.current = null;
      setMessage(`Captured ${SAMPLE_COUNT} samples from ${feature.handCount} hand${feature.handCount === 1 ? '' : 's'}. Ready to save.`);
    }
  });

  async function submitLogin(event) {
    event.preventDefault();
    setMessage('');
    try {
      await login(email, password);
      setPassword('');
    } catch (error) {
      setMessage(error.message || 'Sign-in failed.');
    }
  }

  function chooseTarget(sign) {
    captureRef.current = null;
    setSamples([]);
    setTarget(sign);
    setWord(sign?.word || '');
    setSignType(sign && isMovingSign(sign) ? 'moving' : 'still');
    setMessage(sign ? 'Ask the next signer to get ready, then record another example.' : '');
    if (sign) {
      setCameraOn(true);
      recorder.current?.scrollIntoView({ block: 'start' });
    }
  }

  function startCapture() {
    setSamples([]);
    setHandCount(0);
    setMessage(signType === 'moving' ? 'Perform the movement in about one second.' : 'Hold your sign steady for about one second.');
    captureRef.current = { started: performance.now(), vectors: [], handCount: target?.handCount || 0, type: signType, origin: null };
  }

  async function submitSign(event) {
    event.preventDefault();
    if (busy || !isAdmin || samples.length !== SAMPLE_COUNT || !word.trim()) return;
    if (target && !signs.some((sign) => sign.id === target.id)) {
      setMessage('This sign was deleted. Choose New sign to start again.');
      return;
    }
    if (duplicate && !target) {
      setMessage(`“${duplicate.word}” is already saved. Choose Add more to record another example.`);
      return;
    }
    setBusy(true);
    setMessage('Saving sign…');
    try {
      await saveSign(word, handCount, samples);
      setSamples([]);
      setHandCount(0);
      if (!target) setWord('');
      setMessage(target ? `Example saved for “${target.word}”. You can record another.` : 'Sign saved. Choose Add more below to record another example.');
    } catch (error) {
      setMessage(error.message || 'Could not save sign. Check Firestore rules.');
    } finally {
      setBusy(false);
    }
  }

  function toggleSelection(id, checked) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function removeSigns(entries) {
    if (!isAdmin || busy || !entries.length) return;
    const count = entries.length;
    const prompt = count === 1
      ? `Delete “${entries[0].word}” from the shared dictionary?`
      : `Delete all ${count} selected signs from the shared dictionary, including any hidden by search?`;
    if (!window.confirm(prompt)) return;
    const ids = entries.flatMap((sign) => sign.recordings.map((recording) => recording.id));
    setBusy(true);
    setDeleteMessage('Deleting signs…');
    try {
      await deleteSigns(ids);
      if (entries.some((sign) => sign.id === target?.id)) chooseTarget(null);
      setSelectedIds((current) => {
        const next = new Set(current);
        for (const sign of entries) next.delete(sign.id);
        return next;
      });
      setDeleteMessage(count === 1 ? 'Sign deleted.' : `${count} signs deleted.`);
    } catch (error) {
      setDeleteMessage(`Could not delete the selected signs. ${error.message || 'Try again.'}`);
    } finally {
      setBusy(false);
    }
  }

  if (!configured) return <section className="workspace"><p className="eyebrow">TRAINING STUDIO</p><h1>Connect Firebase first</h1><p>Copy <code>.env.example</code> to <code>.env</code>, add your Firebase web app values, and restart the development server.</p></section>;
  if (!user) return <section className="workspace auth-card"><p className="eyebrow">TRAINING STUDIO</p><h1>Admin sign in</h1><p>Use the Firebase Authentication account designated as the admin.</p><form onSubmit={submitLogin} className="form-stack"><label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><button className="button primary">Sign in</button></form>{message && <p className="feedback" role="alert">{message}</p>}</section>;
  if (!isAdmin) return <section className="workspace auth-card"><p className="eyebrow">TRAINING STUDIO</p><h1>Admin access needed</h1><p>This account is signed in, but its UID does not match <code>VITE_ADMIN_UID</code>. Check the setup instructions.</p><button className="button secondary" onClick={logout}>Sign out</button></section>;
  if (showML) return <ABCTrainer onBack={() => setShowML(false)} onSaved={(count) => {
    setShowML(false);
    setMessage(`Saved fingerspelling training for ${count} ${count === 1 ? 'letter' : 'letters'}. Open Fingerspell to try it.`);
  }} />;

  return (
    <section className="workspace">
      <div className="section-heading">
        <div><p className="eyebrow">TRAINING STUDIO</p><h1>Teach a new sign.</h1><p>Record a steady one- or two-hand sign, label it, and save it for everyone.</p></div>
        <div className="toolbar">
          <button className="button primary" disabled={busy} onClick={() => {
            setCameraOn(false);
            captureRef.current = null;
            setShowML(true);
          }}>ML</button>
          <button className="button secondary" disabled={busy} onClick={() => { setSelectedIds(new Set()); setDeleteMessage(''); logout(); }}>Sign out</button>
        </div>
      </div>
      <div className="admin-grid" ref={recorder}>
        <div><CameraStage tracker={tracker}><div className="capture-badge">{samples.length} / {SAMPLE_COUNT} frames</div></CameraStage><div className="toolbar"><button className={cameraOn ? 'button secondary' : 'button primary'} disabled={busy} onClick={() => { setCameraOn((on) => !on); captureRef.current = null; setSamples([]); }}>{cameraOn ? 'Stop camera' : 'Start camera'}</button><button className="button primary" onClick={startCapture} disabled={busy || tracker.status !== 'ready' || Boolean(captureRef.current)}>Record sign</button></div></div>
        <div className="panel"><p className="eyebrow">STEP 02 / LABEL & SAVE</p><h2>{target ? `Add an example for “${target.word}”` : 'What does it mean?'}</h2>
          {target && <button className="button ghost" disabled={busy} onClick={() => chooseTarget(null)}>New sign</button>}<div className="toolbar sign-type"><button type="button" disabled={busy || Boolean(target)} className={signType === 'still' ? 'button secondary selected' : 'button ghost'} onClick={() => { captureRef.current = null; setSignType('still'); setSamples([]); }}>Still sign</button><button type="button" disabled={busy || Boolean(target)} className={signType === 'moving' ? 'button secondary selected' : 'button ghost'} onClick={() => { captureRef.current = null; setSignType('moving'); setSamples([]); }}>Moving sign</button></div><form onSubmit={submitSign} className="form-stack"><label>English word or short phrase<input readOnly={Boolean(target) || busy} value={word} onChange={(event) => setWord(event.target.value)} maxLength={60} placeholder="e.g. Thank you" required /></label>{duplicate && !target && <p className="duplicate-warning" role="alert">“{duplicate.word}” is already saved. Choose Add more below to record another example.</p>}<p className="hint">{target ? `Use ${target.handCount} ${target.handCount === 1 ? 'hand' : 'hands'} for this example.` : 'Choose the sign type before recording.'} Record {SAMPLE_COUNT} frames with the same number of hands. {signType === 'moving' ? 'Perform the full movement during the recording.' : 'Hold the hand shape steady.'}</p><button className="button primary" disabled={busy || samples.length !== SAMPLE_COUNT || !word.trim() || (duplicate && !target)}>{target ? 'Save example' : 'Save sign to cloud'}</button></form>{message && <p className="feedback" role="status">{message}</p>}</div>
      </div>
      <div className="vocabulary">
        <p className="eyebrow">MANAGE VOCABULARY</p>
        <h2>Saved signs <span>{signs.length}</span></h2>
        <label className="search-label">Search saved words or phrases
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Type a word to check before recording" />
        </label>
        {signs.length > 0 && <div className="toolbar selection-toolbar">
          <button className="button secondary" disabled={busy || !selectedSigns.length} onClick={() => removeSigns(selectedSigns)}>
            Delete selected{selectedSigns.length > 0 && ` (${selectedSigns.length})`}
          </button>
          {selectedSigns.length > 0 && <button className="button ghost" disabled={busy} onClick={() => setSelectedIds(new Set())}>Clear selection</button>}
        </div>}
        {visibleSigns.length ? <div className="sign-table">
          {visibleSigns.map((sign) => <div className="sign-row" key={sign.id}>
            <label className="sign-selection">
              <input type="checkbox" checked={selectedIds.has(sign.id)} disabled={busy} onChange={(event) => toggleSelection(sign.id, event.target.checked)} />
              <strong>{sign.word}</strong>
            </label>
            <span>{isMovingSign(sign) ? 'Moving' : 'Still'} · {sign.handCount || 1} hand{sign.handCount === 2 ? 's' : ''} · {sign.recordings.length} {sign.recordings.length === 1 ? 'example' : 'examples'}</span>
            <div className="sign-actions">
              <button className="button secondary" aria-label={`Add more examples for ${sign.word}`} disabled={busy} onClick={() => chooseTarget(sign)}>Add more</button>
              <button className="text-button" aria-label={`Delete ${sign.word}`} disabled={busy} onClick={() => removeSigns([sign])}>Delete</button>
            </div>
          </div>)}
        </div> : <p>{signs.length ? 'No saved signs match your search.' : 'No signs saved yet.'}</p>}
        {deleteMessage && <p className="feedback" role="status">{deleteMessage}</p>}
      </div>
    </section>
  );
}
