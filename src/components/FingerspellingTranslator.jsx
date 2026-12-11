import { useEffect, useRef, useState } from 'react';
import { createStabilityTracker } from '../utils/classifier.js';
import { loadAlphabetModel } from '../utils/alphabetModel.js';
import { MOTION_WINDOW, TAKES_PER_LETTER, isMotionLetter, loadCalibration, predictFingerspelling, predictMotionLetter } from '../utils/abcCalibration.js';
import { useHandTracker } from '../utils/handTracker.js';
import CameraStage from './CameraStage.jsx';

export default function FingerspellingTranslator() {
  const [cameraOn, setCameraOn] = useState(false);
  const [text, setText] = useState('');
  const [letter, setLetter] = useState('');
  const [modelError, setModelError] = useState('');
  const [modelReady, setModelReady] = useState(false);
  const [profiles] = useState(loadCalibration);
  const [useTraining, setUseTraining] = useState(true);
  const [allowOriginal, setAllowOriginal] = useState(false);
  const [motionMode, setMotionMode] = useState(false);
  const model = useRef(null);
  const stability = useRef(createStabilityTracker(8));
  const motion = useRef({ frames: [], detected: null });
  const hasMotionTraining = Object.values(profiles).some((profile) =>
    ['J', 'Z'].some((key) => profile[key]?.length >= TAKES_PER_LETTER));

  function resetRecognition() {
    stability.current.reset();
    motion.current = { frames: [], detected: null };
    setLetter('');
  }

  useEffect(() => {
    let cancelled = false;
    loadAlphabetModel().then((loaded) => {
      if (!cancelled) { model.current = loaded; setModelReady(true); }
    }).catch((error) => { if (!cancelled) setModelError(error.message); });
    return () => { cancelled = true; };
  }, []);

  const tracker = useHandTracker(cameraOn && modelReady, (hands) => {
    const hand = hands.length === 1 ? hands[0] : null;
    if (motionMode) {
      if (!hand) {
        motion.current = { frames: [], detected: null };
        setLetter('');
        return;
      }
      const buffer = motion.current;
      if (buffer.detected) return;
      const time = performance.now();
      if (buffer.frames.at(-1)?.hand.handedness !== hand.handedness) buffer.frames = [];
      if (time - (buffer.frames.at(-1)?.time ?? -Infinity) < 45) return;
      buffer.frames.push({ hand, time });
      buffer.frames = buffer.frames.filter((frame) => time - frame.time <= MOTION_WINDOW + 100);
      const match = predictMotionLetter(buffer.frames, profiles[hand.handedness]);
      if (match) {
        buffer.detected = match.word;
        setLetter(match.word);
        setText((current) => current + match.word);
      }
      return;
    }
    const hasTraining = hand && useTraining && Object.entries(profiles[hand.handedness] || {}).some(
      ([key, takes]) => !isMotionLetter(key) && takes.length >= TAKES_PER_LETTER,
    );
    const match = hand ? predictFingerspelling(model.current, hand, useTraining ? profiles : {}, !hasTraining || allowOriginal) : null;
    setLetter(match?.word || '');
    const emitted = stability.current.update(match);
    if (emitted) setText((current) => current + emitted);
  }, { expectedHands: 1 });

  return <section className="workspace">
    <div className="section-heading"><div><p className="eyebrow">FINGERSPELLING ML</p><h1>Spell with your hand.</h1><p>Recognizes 24 static ASL letters without saved examples. Hold one letter steady, then lower your hand before repeating it.</p></div>
      <button className={cameraOn ? 'button secondary' : 'button primary'} disabled={!modelReady} onClick={() => { setCameraOn((on) => !on); resetRecognition(); }}>
        {cameraOn ? 'Stop camera' : 'Start camera'}
      </button></div>
    {!modelReady && <p className="hint" role="status">{modelError || 'Loading the letter model…'}</p>}
    {Object.keys(profiles).length > 0 && <label className="mode-note training-toggle">
      <input type="checkbox" checked={useTraining} onChange={(event) => {
        setUseTraining(event.target.checked);
        if (!event.target.checked) setMotionMode(false);
        resetRecognition();
      }} />
      Use my letter training
    </label>}
    {Object.keys(profiles).length > 0 && useTraining && !motionMode && <label className="mode-note training-toggle">
      <input type="checkbox" checked={allowOriginal} onChange={(event) => { setAllowOriginal(event.target.checked); resetRecognition(); }} />
      Use original guesses when my training has no match
    </label>}
    {hasMotionTraining && useTraining && <label className="mode-note training-toggle">
      <input type="checkbox" checked={motionMode} onChange={(event) => { setMotionMode(event.target.checked); resetRecognition(); }} />
      Read J/Z motion
    </label>}
    <CameraStage tracker={tracker}><div className="subtitle" aria-live="polite"><span className="subtitle-label">LETTER</span><strong>{letter || 'Show one hand'}</strong><span className="subtitle-label">SPELLED TEXT</span><strong>{text || 'Your letters will appear here'}</strong></div></CameraStage>
    <div className="toolbar"><button className="button secondary" onClick={() => setText((current) => current + ' ')} disabled={!text || text.endsWith(' ')}>Space</button><button className="button ghost" onClick={() => setText((current) => current.slice(0, -1))} disabled={!text}>Backspace</button><button className="button ghost" onClick={() => { setText(''); stability.current.reset(); }} disabled={!text}>Clear text</button></div>
    <p className="mode-note">{motionMode
      ? 'Trace your trained J or Z as soon as your hand is in view. Lower your hand between letters. Uncheck Read J/Z motion when you return to still letters.'
      : 'For J and Z, record your motion examples in Admin Studio → ML, then turn on Read J/Z motion here.'}</p>
  </section>;
}
