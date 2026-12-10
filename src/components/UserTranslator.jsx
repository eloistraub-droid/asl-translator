import { useEffect, useRef, useState } from 'react';
import { classify, createStabilityTracker, makeFeature } from '../utils/classifier.js';
import { polishEnglish } from '../utils/grammarPolisher.js';
import { useHandTracker } from '../utils/handTracker.js';
import CameraStage from './CameraStage.jsx';

export default function UserTranslator({ signs, configured }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [words, setWords] = useState([]);
  const [sentence, setSentence] = useState('');
  const stability = useRef(createStabilityTracker());
  const signsRef = useRef(signs);
  signsRef.current = signs;

  const tracker = useHandTracker(cameraOn, (hands) => {
    const feature = makeFeature(hands);
    const match = classify(feature, signsRef.current);
    const word = stability.current.update(match);
    if (word) setWords((current) => [...current, word]);
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSentence(polishEnglish(words)), 2000);
    return () => clearTimeout(timeout);
  }, [words]);

  function removeLast() {
    setWords((current) => current.slice(0, -1));
    stability.current.reset();
  }

  function clear() {
    setWords([]);
    setSentence('');
    stability.current.reset();
  }

  return (
    <section className="workspace">
      <div className="section-heading">
        <div><p className="eyebrow">LIVE TRANSLATOR</p><h1>Make your signs visible.</h1><p>Train a vocabulary, then sign one word at a time. Your video stays on this device.</p></div>
        <button className={cameraOn ? 'button secondary' : 'button primary'} onClick={() => { setCameraOn((on) => !on); stability.current.reset(); }}>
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
      <div className="vocabulary">
        <div><p className="eyebrow">SHARED DICTIONARY</p><h2>Supported signs <span>{signs.length}</span></h2></div>
        {!configured ? <p>Connect Firebase to load the shared dictionary.</p> : signs.length ?
          <div className="word-list">{signs.map((sign) => <span className="word-pill" key={sign.id}>{sign.word}</span>)}</div> :
          <p>No signs have been saved yet. An admin can train the first one.</p>}
      </div>
    </section>
  );
}
