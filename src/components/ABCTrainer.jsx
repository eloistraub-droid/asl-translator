import { useEffect, useRef, useState } from 'react';
import { loadAlphabetModel, normalizeAlphabetHand, predictLetter } from '../utils/alphabetModel.js';
import { ABC, TAKES_PER_LETTER, predictCalibratedLetter, saveCalibration } from '../utils/abcCalibration.js';
import { useHandTracker } from '../utils/handTracker.js';
import CameraStage from './CameraStage.jsx';

export default function ABCTrainer({ onBack }) {
  const [handedness, setHandedness] = useState('Right');
  const [cameraOn, setCameraOn] = useState(false);
  const [takes, setTakes] = useState([]);
  const [testLetter, setTestLetter] = useState('A');
  const [testResults, setTestResults] = useState({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);
  const latest = useRef(null);
  const timer = useRef(null);
  const model = useRef(null);
  const letter = ABC[Math.floor(takes.length / TAKES_PER_LETTER)];
  const examples = Object.fromEntries(ABC.map((key, index) => [
    key, takes.slice(index * TAKES_PER_LETTER, (index + 1) * TAKES_PER_LETTER),
  ]));

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    let active = true;
    loadAlphabetModel().then((loaded) => {
      if (active) model.current = loaded;
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const tracker = useHandTracker(cameraOn, (hands) => {
    const hand = hands.length === 1 && hands[0].handedness === handedness ? hands[0] : null;
    latest.current = hand && { hand, time: performance.now() };
  });

  function capture() {
    latest.current = null;
    setPending(true);
    setMessage(`Show ${letter || testLetter} now and hold it steady…`);
    timer.current = setTimeout(() => {
      setPending(false);
      const frame = latest.current;
      const vector = frame && performance.now() - frame.time < 350 && normalizeAlphabetHand(frame.hand.landmarks);
      if (!vector) {
        setMessage(`I couldn't see just your ${handedness.toLowerCase()} hand. Keep your full hand in view and try again.`);
        return;
      }
      if (letter) {
        setTakes((current) => [...current, vector]);
        setMessage('Example recorded. Relax your hand before the next attempt.');
        return;
      }
      const original = model.current && predictLetter(model.current, frame.hand.landmarks);
      const personalized = predictCalibratedLetter(frame.hand, examples);
      setTestResults((current) => ({
        ...current,
        [testLetter]: { original: original?.word || (model.current ? 'No guess' : 'Unavailable'), trained: (personalized || original)?.word || 'No guess' },
      }));
      setMessage(`Tested ${testLetter}.`);
    }, 1500);
  }

  function reset() {
    setTakes([]);
    setTestResults({});
    setTestLetter('A');
    setSaved(false);
    setMessage('');
  }

  function save() {
    try {
      saveCalibration(handedness, examples);
      setSaved(true);
      setMessage('Saved. Open Fingerspell on this browser to use your training.');
    } catch {
      setMessage('This browser blocked storage. Enable site storage and try saving again.');
    }
  }

  return <section className="workspace">
    <div className="section-heading">
      <div><h1>Teach the model A, B and C</h1><p>Show three examples of each letter, then test with fresh attempts. Your examples stay in this browser.</p></div>
      <button type="button" className="button secondary" onClick={onBack}>Back to Admin studio</button>
    </div>
    <div className="admin-grid">
      <div>
        <CameraStage tracker={tracker} />
        <div className="toolbar">
          <button type="button" className="button secondary" disabled={pending} onClick={() => setCameraOn(!cameraOn)}>{cameraOn ? 'Stop camera' : 'Start camera'}</button>
        </div>
      </div>
      <div className="panel form-stack">
        <fieldset disabled={pending || takes.length > 0}>
          <legend>Which hand are you using?</legend>
          {['Right', 'Left'].map((hand) => <label className="abc-hand-option" key={hand}>
            <input type="radio" name="abc-hand" value={hand} checked={handedness === hand} onChange={() => setHandedness(hand)} />{hand}
          </label>)}
        </fieldset>
        {letter ? <>
          <h2>Can you show {letter}?</h2>
          <p className="hint">Example {(takes.length % TAKES_PER_LETTER) + 1} of {TAKES_PER_LETTER}. After pressing capture, hold the letter. Change your angle slightly between examples.</p>
        </> : <>
          <h2>Which letter will you test?</h2>
          <div className="toolbar abc-test-buttons">
            {ABC.map((key) => <button type="button" key={key} className="button secondary" disabled={pending} aria-pressed={testLetter === key} onClick={() => setTestLetter(key)}>{key}</button>)}
          </div>
          {ABC.filter((key) => testResults[key]).map((key) => <p key={key} className="hint">
            You signed <strong>{key}</strong>. Original guess <strong>{testResults[key].original}</strong>. With training <strong>{testResults[key].trained}</strong>.
          </p>)}
        </>}
        <button type="button" className="button primary" disabled={pending || tracker.status !== 'ready'} onClick={capture}>{pending ? 'Hold your letter…' : letter ? `Capture ${letter}` : `Test ${testLetter}`}</button>
        {!letter && <button type="button" className="button secondary" disabled={pending || saved} onClick={save}>Save my training</button>}
        {takes.length > 0 && <button type="button" className="button ghost" disabled={pending} onClick={reset}>Start training over</button>}
        {message && <p role="status" className="feedback">{message}</p>}
      </div>
    </div>
  </section>;
}
