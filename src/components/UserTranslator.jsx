import { recognitionExamples } from '../utils/signGroups.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { classify, classifyMoving, createStabilityTracker, makeFeature, movingActivity } from '../utils/classifier.js';
import { polishEnglish } from '../utils/grammarPolisher.js';
import { useHandTracker } from '../utils/handTracker.js';
import CameraStage from './CameraStage.jsx';

export default function UserTranslator({ signs }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [words, setWords] = useState([]);
  const [sentence, setSentence] = useState('');
  const stability = useRef(createStabilityTracker());
  const motion = useRef({ frames: [], lastSample: 0, emitted: null });
  const examples = useMemo(() => recognitionExamples(signs), [signs]);
  const signsRef = useRef(examples);
  signsRef.current = examples;

  const tracker = useHandTracker(cameraOn, (hands) => {
    const feature = makeFeature(hands);
    if (!feature) {
      motion.current = { frames: [], lastSample: 0, emitted: null };
      stability.current.update(null);
      return;
    }
    const now = performance.now();
    if (now - motion.current.lastSample >= 70) {
      motion.current.frames.push(feature);
      if (motion.current.frames.length > 15) motion.current.frames.shift();
      motion.current.lastSample = now;
    }
    const frames = motion.current.frames;
    const movingMatch = classifyMoving(frames, signsRef.current);
    if (movingMatch && motion.current.emitted !== movingMatch.id) {
      motion.current.emitted = movingMatch.id;
      stability.current.reset();
      setWords((current) => [...current, movingMatch.word]);
      return;
    }
    if (motion.current.emitted) { stability.current.update(null); return; }
    const stillMatch = movingActivity(frames) < 0.3 ? classify(feature, signsRef.current) : null;
    const word = stability.current.update(stillMatch);
    if (word) setWords((current) => [...current, word]);
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSentence(polishEnglish(words)), 2000);
    return () => clearTimeout(timeout);
  }, [words]);

  function removeLast() {
    setWords((current) => current.slice(0, -1));
    stability.current.reset();
    motion.current = { frames: [], lastSample: 0, emitted: null };
  }

  function clear() {
    setWords([]);
    setSentence('');
    stability.current.reset();
    motion.current = { frames: [], lastSample: 0, emitted: null };
  }

  return (
    <section className="workspace">
      <div className="section-heading">
        <div><p className="eyebrow">LIVE TRANSLATOR</p><h1>Make your signs visible.</h1><p>Train still or moving signs in Admin studio, then sign one word at a time. Your video stays on this device.</p></div>
        <button className={cameraOn ? 'button secondary' : 'button primary'} onClick={() => { setCameraOn((on) => !on); stability.current.reset(); motion.current = { frames: [], lastSample: 0, emitted: null }; }}>
          {cameraOn ? 'Stop camera' : 'Start camera'}
        </button>
      </div>
      <CameraStage tracker={tracker}>
        <div className="subtitle" aria-live="polite">
          <span className="subtitle-label">SIGNED WORDS</span>
          <strong>{words.join(' ') || 'Your signs will appear here'}</strong>
          <span className="subtitle-label">ENGLISH</span>
          <strong>{sentence || 'A sentence will appear after a pause'}</strong>
        </div>
      </CameraStage>
      <div className="toolbar">
        <button className="button secondary" onClick={() => setSentence(polishEnglish(words))} disabled={!words.length}>Polish to English</button>
        <button className="button ghost" onClick={removeLast} disabled={!words.length}>Backspace</button>
        <button className="button ghost" onClick={clear} disabled={!words.length}>Clear text</button>
      </div>
    </section>
  );
}
