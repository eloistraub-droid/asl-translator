import { useEffect, useState } from 'react';
import AdminTrainer from './components/AdminTrainer.jsx';
import UserTranslator from './components/UserTranslator.jsx';
import { adminUid, configured, subscribeAuth, subscribeSigns } from './firebase.js';

export default function App() {
  const [mode, setMode] = useState('user');
  const [signs, setSigns] = useState([]);
  const [user, setUser] = useState(null);
  const [syncError, setSyncError] = useState('');

  useEffect(() => {
    const unsubscribeSigns = subscribeSigns(setSigns, (error) => setSyncError(error.message || 'Could not load vocabulary.'));
    const unsubscribeAuth = subscribeAuth(setUser);
    return () => { unsubscribeSigns(); unsubscribeAuth(); };
  }, []);

  return <div className="app-shell">
    <header className="site-header"><button className="brand" onClick={() => setMode('user')} aria-label="Sign to Sentence home"><span className="brand-mark">S</span><span>sign<span className="brand-light">to</span>sentence</span></button><nav aria-label="Main navigation"><button className={mode === 'user' ? 'nav-link active' : 'nav-link'} onClick={() => setMode('user')}>Translator</button><button className={mode === 'admin' ? 'nav-link active' : 'nav-link'} onClick={() => setMode('admin')}>Admin studio</button></nav></header>
    {!configured && <div className="setup-banner" role="status">Firebase is not configured. The interface is ready, but shared signs will appear after setup. See the README for steps.</div>}
    {syncError && <div className="setup-banner error" role="alert">Dictionary sync failed: {syncError}</div>}
    {mode === 'user' ? <UserTranslator signs={signs} configured={configured} /> : <AdminTrainer signs={signs} user={user} adminUid={adminUid} configured={configured} />}
    <footer><span>Built for a shared ASL vocabulary</span><span>Hand tracking runs in your browser · Video is never uploaded</span></footer>
  </div>;
}
