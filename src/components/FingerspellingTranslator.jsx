import { useEffect, useRef, useState } from 'react';
import { createStabilityTracker } from '../utils/classifier.js';
import { loadAlphabetModel } from '../utils/alphabetModel.js';
import { loadCalibration, predictFingerspelling } from '../utils/abcCalibration.js';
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
  const model = useRef(null);
  const stability = useRef(createStabilityTracker(8));

  useEffect(() => {
    let cancelled = false;
    loadAlphabetModel().then((loaded) => {
      if (!cancelled) { model.current = loaded; setModelReady(true); }
    }).catch((error) => { if (!cancelled) setModelError(error.message); });
    return () => { cancelled = true; };
  }, []);

  const tracker = useHandTracker(cameraOn && modelReady, (hands) => {
    const match = hands.length === 1 ? predictFingerspelling(model.current, hands[0], useTraining ? profiles : {}) : null;
    setLetter(match?.word || '');
    const emitted = stability.current.update(match);
    if (emitted) setText((current) => current + emitted);
  });

  return <section className="workspace">
    <div className="section-heading"><div><p className="eyebrow">FINGERSPELLING ML</p><h1>Spell with your hand.</h1><p>Recognizes 24 static ASL letters without saved examples. Hold one letter steady, then lower your hand before repeating it.</p></div>
      <button className={cameraOn ? 'button secondary' : 'button primary'} disabled={!modelReady} onClick={() => { setCameraOn((on) => !on); stability.current.reset(); }}>
        {cameraOn ? 'Stop camera' : 'Start camera'}
      </button></div>
    {!modelReady && <p className="hint" role="status">{modelError || 'Loading the letter model…'}</p>}
    {Object.keys(profiles).length > 0 && <label className="mode-note training-toggle">
      <input type="checkbox" checked={useTraining} onChange={(event) => {
        setUseTraining(event.target.checked);
        stability.current.reset();
      }} />
      Use my A, B and C training
    </label>}
    <CameraStage tracker={tracker}><div className="subtitle" aria-live="polite"><span className="subtitle-label">LETTER</span><strong>{letter || 'Show one hand'}</strong><span className="subtitle-label">SPELLED TEXT</span><strong>{text || 'Your letters will appear here'}</strong></div></CameraStage>
    <div className="toolbar"><button className="button secondary" onClick={() => setText((current) => current + ' ')} disabled={!text || text.endsWith(' ')}>Space</button><button className="button ghost" onClick={() => setText((current) => current.slice(0, -1))} disabled={!text}>Backspace</button><button className="button ghost" onClick={() => { setText(''); stability.current.reset(); }} disabled={!text}>Clear text</button></div>
    <p className="mode-note">J and Z require motion and are not supported by this letter model. Results may need correction.</p>
  </section>;
}
