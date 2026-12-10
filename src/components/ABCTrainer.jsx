import { useEffect, useRef, useState } from 'react';
import { loadAlphabetModel, normalizeAlphabetHand, predictLetter } from '../utils/alphabetModel.js';
import {
  ALPHABET, MAX_TAKES_PER_LETTER, MOTION_WINDOW, TAKES_PER_LETTER, isMotionLetter, loadCalibration,
  motionSignature, predictCalibratedLetter, predictMotionLetter, saveCalibration,
} from '../utils/abcCalibration.js';
import { useHandTracker } from '../utils/handTracker.js';
import CameraStage from './CameraStage.jsx';
import MLCoach from './MLCoach.jsx';

export default function ABCTrainer({ onBack, onSaved }) {
  const [handedness, setHandedness] = useState('Right');
  const [cameraOn, setCameraOn] = useState(false);
  const [profiles, setProfiles] = useState(loadCalibration);
  const [letter, setLetter] = useState('A');
  const [result, setResult] = useState(null);
  const [testQueue, setTestQueue] = useState(null);
  const [report, setReport] = useState({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const latest = useRef(null);
  const recording = useRef(null);
  const timer = useRef(null);
  const model = useRef(null);

  const examples = profiles[handedness] || {};
  const takes = examples[letter] || [];
  const trained = ALPHABET.filter((key) => examples[key]?.length >= TAKES_PER_LETTER);
  const moving = isMotionLetter(letter);
  const guided = Boolean(testQueue?.length);
  const needsPractice = ALPHABET.filter((key) => key in report && report[key] !== key);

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
    if (recording.current && hand) recording.current.push(latest.current);
  });

  function updateTakes(nextTakes) {
    setProfiles((current) => ({
      ...current,
      [handedness]: { ...current[handedness], [letter]: nextTakes },
    }));
  }

  function capture(testing) {
    setPending(true);
    setResult(null);
    latest.current = null;
    setMessage(moving ? `Get ready to sign ${letter} when the prompt says Go.` : `Show ${letter} now and hold it steady…`);

    function finish() {
      const frames = recording.current;
      recording.current = null;
      setPending(false);
      const frame = latest.current;
      const fresh = frame && performance.now() - frame.time < 250;
      const sample = fresh && (moving ? motionSignature(frames, letter) : normalizeAlphabetHand(frame.hand.landmarks));
      if (!sample) {
        setMessage(moving ? 'The full motion was not captured. Keep one hand visible and trace the whole letter after Go.' : 'Keep your full selected hand in view and try again.');
        return;
      }
      if (testing) {
        const original = !moving && model.current && predictLetter(model.current, frame.hand.landmarks);
        const trainedGuess = moving ? predictMotionLetter(frames, examples) : predictCalibratedLetter(frame.hand, examples);
        setResult({ original: moving ? 'Motion letter' : original?.word || 'No guess', trained: trainedGuess?.word || null, sample });
        setMessage('Did you sign the requested letter?');
        return;
      }
      updateTakes([...takes, sample]);
      setMessage(takes.length + 1 === TAKES_PER_LETTER
        ? `${letter} is ready to test. You can also choose another letter.`
        : 'Example recorded. Relax your hand before the next attempt.');
    }

    if (moving) {
      timer.current = setTimeout(() => {
        recording.current = [];
        setMessage(`Go. Trace ${letter} now.`);
        timer.current = setTimeout(finish, MOTION_WINDOW + 100);
      }, 1000);
    } else {
      timer.current = setTimeout(finish, 1500);
    }
  }

  function startTest(letters) {
    setTestQueue(letters);
    setLetter(letters[0]);
    setResult(null);
    setMessage('');
    setReport((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !letters.includes(key))));
  }

  function confirmTest(teach) {
    if (teach) {
      updateTakes([...takes.slice(-(MAX_TAKES_PER_LETTER - 1)), result.sample]);
      setResult(null);
      setMessage(`Added your example for ${letter}. Test it again with a fresh attempt.`);
      return;
    }
    setReport((current) => ({ ...current, [letter]: result.trained }));
    setResult(null);
    setMessage('');
    if (guided) {
      const next = testQueue.slice(1);
      setTestQueue(next);
      if (next.length) setLetter(next[0]);
    }
  }

  function save() {
    try {
      saveCalibration(handedness, Object.fromEntries(trained.map((key) => [key, examples[key]])));
      onSaved(trained.length);
    } catch {
      setMessage('This browser blocked storage. Enable site storage and try saving again.');
    }
  }

  return <section className="workspace">
    <div className="section-heading">
      <div><h1>Teach the model A–Z</h1><p>Record three examples per letter and test a fresh attempt. Save whenever a letter is ready. Training stays in this browser.</p></div>
      <button type="button" className="button secondary" onClick={onBack}>Back to Admin Studio</button>
    </div>
    <div className="admin-grid">
      <div>
        <CameraStage tracker={tracker} />
        <div className="toolbar">
          <button type="button" className="button secondary" disabled={pending} onClick={() => setCameraOn(!cameraOn)}>{cameraOn ? 'Stop camera' : 'Start camera'}</button>
        </div>
      </div>
      <div className="panel form-stack">
        <label>Which hand are you using?
          <select value={handedness} disabled={pending || guided} onChange={(event) => { setHandedness(event.target.value); setResult(null); setTestQueue(null); setReport({}); setMessage(''); }}>
            <option>Right</option><option>Left</option>
          </select>
        </label>
        {!guided && <label>Which letter do you want to work on?
          <select value={letter} disabled={pending} onChange={(event) => { setLetter(event.target.value); setResult(null); setMessage(''); }}>
            {ALPHABET.map((key) => <option key={key} value={key}>{key}{trained.includes(key) ? ' (trained)' : ''}</option>)}
          </select>
        </label>}
        {!guided && <button type="button" className="button secondary" disabled={pending} onClick={() => startTest(ALPHABET)}>Start guided A–Z test</button>}
        {guided && <p className="hint">{testQueue.length} letters left in this test.</p>}
        <h2>Can you show {letter}?</h2>
        <p className="hint">{takes.length} examples. {moving ? 'When you see Go, trace the full letter in about one second.' : 'Hold the letter steady. Change your angle slightly between examples.'}</p>
        {result ? <>
          <p className="hint">Target <strong>{letter}</strong>. Original guess <strong>{result.original}</strong>. With training <strong>{result.trained || 'No confident match'}</strong>.</p>
          <button type="button" className="button primary" onClick={() => confirmTest(false)}>Yes, I signed {letter}</button>
          {result.trained !== letter && <button type="button" className="button secondary" onClick={() => confirmTest(true)}>Yes, teach this example as {letter}</button>}
          <button type="button" className="button ghost" onClick={() => { setResult(null); setMessage('Try a fresh attempt.'); }}>Try again</button>
        </> : <>
          {(guided || takes.length >= TAKES_PER_LETTER) &&
            <button type="button" className="button primary" disabled={pending || tracker.status !== 'ready'} onClick={() => capture(true)}>Test {letter}</button>
          }
          {takes.length < MAX_TAKES_PER_LETTER && <button type="button" className="button secondary" disabled={pending || tracker.status !== 'ready'} onClick={() => capture(false)}>Capture example of {letter}</button>}
          {!guided && takes.length >= TAKES_PER_LETTER &&
            <button type="button" className="button ghost" disabled={pending} onClick={() => { updateTakes([]); setResult(null); setMessage(`Ready to re-record ${letter}.`); }}>Re-record {letter}</button>
          }
        </>}
        {guided && <button type="button" className="button ghost" disabled={pending} onClick={() => { setTestQueue([]); setResult(null); setMessage(''); }}>End guided test</button>}
        {!guided && testQueue && <div>
          <p className="hint">{Object.entries(report).filter(([key, guess]) => key === guess).length} correct out of {Object.keys(report).length} tested.</p>
          {needsPractice.length > 0 && <>
            <p className="hint">Practice again: {needsPractice.map((key) => `${key} → ${report[key] || 'no match'}`).join(', ')}</p>
            <button type="button" className="button secondary" disabled={pending} onClick={() => startTest(needsPractice)}>Retest these letters</button>
          </>}
        </div>}
        <button type="button" className="button secondary" disabled={pending || !trained.length} onClick={save}>Save and return to Admin Studio</button>
        <p className="hint">{trained.length} of 26 letters trained for your {handedness.toLowerCase()} hand.</p>
        {message && <p role="status" className="feedback">{message}</p>}
      </div>
    </div>
    <MLCoach letter={letter} />
  </section>;
}
