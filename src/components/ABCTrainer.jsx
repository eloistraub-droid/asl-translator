import { useEffect, useRef, useState } from 'react';
import { loadAlphabetModel, predictLetter } from '../utils/alphabetModel.js';
import {
  ALPHABET, CONFUSION_GROUPS, MAX_TAKES_PER_LETTER, MOTION_WINDOW, TAKES_PER_LETTER, isMotionLetter, loadCalibration,
  makePracticeRound, motionSignature, predictCalibratedLetter, predictMotionLetter, saveCalibration, summarizeStillTake,
} from '../utils/abcCalibration.js';
import { useHandTracker } from '../utils/handTracker.js';
import CameraStage from './CameraStage.jsx';
import MLCoach from './MLCoach.jsx';

const SIMILAR_LETTERS = CONFUSION_GROUPS.flat();

export default function ABCTrainer({ onBack, onSaved }) {
  const [handedness, setHandedness] = useState('Right');
  const [cameraOn, setCameraOn] = useState(false);
  const [profiles, setProfiles] = useState(loadCalibration);
  const [letter, setLetter] = useState('A');
  const [result, setResult] = useState(null);
  const [testQueue, setTestQueue] = useState(null);
  const [practice, setPractice] = useState(null);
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
  const recorded = ALPHABET.filter((key) => examples[key]?.length > 0);
  const moving = isMotionLetter(letter);
  const guided = Boolean(testQueue?.length);
  const needsPractice = ALPHABET.filter((key) => key in report && report[key] !== key);
  const practiceStep = practice?.steps[0];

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
    if (!recording.current) return;
    if (!hand) {
      if (!moving) recording.current.length = 0;
      return;
    }
    const lastFrame = recording.current.at(-1);
    if (!lastFrame || latest.current.time - lastFrame.time >= 40) recording.current.push(latest.current);
  }, { expectedHands: 1, expectedSide: handedness });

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
      const sample = fresh && (moving ? motionSignature(frames, letter) : summarizeStillTake(frames));
      if (!sample) {
        setMessage(!fresh ? 'I lost sight of your signing hand before the capture finished. Check the tracking message below the camera and try again.'
          : moving ? 'I saw your hand, but the motion was too short or interrupted. Trace the whole letter after Go and keep it in view.'
            : 'I saw your hand, but couldn’t capture a steady pose. Hold the letter until capture finishes.');
        return;
      }
      if (testing) {
        const original = !moving && model.current && predictLetter(model.current, frame.hand.landmarks);
        const trainedGuess = moving ? predictMotionLetter(frames, examples) : predictCalibratedLetter(frame.hand, examples);
        setResult({ original: moving ? 'Motion letter' : original?.word || 'No guess', trained: trainedGuess?.word || null, sample });
        setMessage(trainedGuess ? 'Did you sign the requested letter?' : 'Your hand was tracked, but your trained examples had no confident match. Did you sign the requested letter?');
        return;
      }
      updateTakes([...takes, sample]);
      if (practiceStep) {
        if (takes.length + 1 < practiceStep.target) {
          setMessage(`Saved an example of ${letter}. Relax your hand and try the next pose.`);
        } else {
          const remaining = practice.steps.slice(1);
          if (remaining.length) {
            setPractice({ ...practice, steps: remaining });
            setLetter(remaining[0].letter);
            setMessage(`Finished ${letter}. Get ready for ${remaining[0].letter}.`);
          } else {
            setPractice(null);
            startTest(practice.letters);
            setMessage('Practice complete. Try fresh signs to test what the model learned.');
          }
        }
        return;
      }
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
      timer.current = setTimeout(() => {
        recording.current = [];
        timer.current = setTimeout(finish, 500);
      }, 1000);
    }
  }

  function startPractice(letters) {
    const steps = makePracticeRound(examples, letters);
    if (!steps.length) {
      setMessage('These letters already have 30 examples each. Test them on fresh attempts.');
      return;
    }
    setPractice({ steps, letters: steps.map((step) => step.letter) });
    setLetter(steps[0].letter);
    setResult(null);
    setMessage('');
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
      saveCalibration(handedness, Object.fromEntries(recorded.map((key) => [key, examples[key]])));
      onSaved(recorded.length);
    } catch {
      setMessage('This browser blocked storage. Enable site storage and try saving again.');
    }
  }

  return <section className="workspace">
    <div className="section-heading">
      <div><h1>Teach the model A–Z</h1><p>Collect up to {MAX_TAKES_PER_LETTER} examples per letter and test on fresh attempts. Training stays in this browser.</p></div>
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
          <select value={handedness} disabled={pending || guided || Boolean(practiceStep)} onChange={(event) => { setHandedness(event.target.value); setResult(null); setTestQueue(null); setReport({}); setMessage(''); }}>
            <option>Right</option><option>Left</option>
          </select>
        </label>
        {!guided && !practiceStep && <label>Which letter do you want to work on?
          <select value={letter} disabled={pending} onChange={(event) => { setLetter(event.target.value); setResult(null); setMessage(''); }}>
            {ALPHABET.map((key) => <option key={key} value={key}>{key}{trained.includes(key) ? ' (trained)' : ''}</option>)}
          </select>
        </label>}
        {!guided && !practiceStep && <>
          <button type="button" className="button primary" disabled={pending} onClick={() => startPractice(ALPHABET)}>Start A–Z practice round</button>
          <button type="button" className="button secondary" disabled={pending} onClick={() => startTest(ALPHABET)}>Start guided A–Z test</button>
          <button type="button" className="button secondary" disabled={pending} onClick={() => startPractice(SIMILAR_LETTERS)}>Practice similar letters</button>
          <button type="button" className="button ghost" disabled={pending} onClick={() => startTest(SIMILAR_LETTERS)}>Test similar letters</button>
          <p className="hint">Similar letter practice covers D/L, H/C, P/Q/N, and T/M.</p>
        </>}
        {guided && <p className="hint">{testQueue.length} letters left in this test.</p>}
        <h2>Can you show {letter}?</h2>
        <p className="hint">{takes.length} examples. {moving ? 'When you see Go, trace the full letter in about one second.' : 'Hold the letter steady. Change your angle slightly between examples.'}</p>
        {practiceStep ? <>
          <p className="hint">{practice.steps.length} letters left. Take {takes.length - practiceStep.start + 1} of {practiceStep.target - practiceStep.start} for {letter}. {moving
            ? 'Trace the same letter at a slightly different speed.'
            : ['Use your usual signing angle.', 'Turn your wrist slightly.', 'Try holding your hand a little farther from the camera.'][(takes.length - practiceStep.start) % 3]}</p>
          <button type="button" className="button primary" disabled={pending || tracker.status !== 'ready'} onClick={() => capture(false)}>Capture {letter}</button>
          <button type="button" className="button ghost" disabled={pending} onClick={() => { setPractice(null); setMessage('Practice ended. You can save your progress.'); }}>End practice round</button>
        </> : result ? <>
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
        {!guided && !practiceStep && testQueue && <div>
          <p className="hint">{Object.entries(report).filter(([key, guess]) => key === guess).length} correct out of {Object.keys(report).length} tested.</p>
          {needsPractice.length > 0 && <>
            <p className="hint">Practice again: {needsPractice.map((key) => `${key} → ${report[key] || 'no match'}`).join(', ')}</p>
            <button type="button" className="button secondary" disabled={pending} onClick={() => startTest(needsPractice)}>Retest these letters</button>
            <button type="button" className="button secondary" disabled={pending} onClick={() => startPractice(needsPractice)}>Collect more examples for these letters</button>
          </>}
        </div>}
        <button type="button" className="button secondary" disabled={pending || !recorded.length} onClick={save}>Save and return to Admin Studio</button>
        <p className="hint">{trained.length} of 26 letters trained for your {handedness.toLowerCase()} hand.</p>
        {message && <p role="status" className="feedback">{message}</p>}
      </div>
    </div>
    <MLCoach letter={letter} />
  </section>;
}
