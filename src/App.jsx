import { useEffect, useState } from 'react';
import AdminTrainer from './components/AdminTrainer.jsx';
import FingerspellingTranslator from './components/FingerspellingTranslator.jsx';
import UserTranslator from './components/UserTranslator.jsx';
import { adminUid, configured, subscribeAuth, subscribeSigns } from './firebase.js';

const modeFromUrl = () => window.location.hash === '#admin' ? 'admin' : window.location.hash === '#spell' ? 'spell' : 'user';

export default function App() {
  const [mode, setMode] = useState(modeFromUrl);
  const [signs, setSigns] = useState([]);
  const [user, setUser] = useState(null);
  const [syncError, setSyncError] = useState('');

  useEffect(() => {
    const unsubscribeSigns = subscribeSigns(setSigns, (error) => setSyncError(error.message || 'Could not load vocabulary.'));
    const unsubscribeAuth = subscribeAuth(setUser);
    return () => { unsubscribeSigns(); unsubscribeAuth(); };
  }, []);

  useEffect(() => {
    const syncMode = () => setMode(modeFromUrl());
    window.addEventListener('hashchange', syncMode);
    window.addEventListener('popstate', syncMode);
    return () => {
      window.removeEventListener('hashchange', syncMode);
      window.removeEventListener('popstate', syncMode);
    };
  }, []);

  function changeMode(nextMode) {
    window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${nextMode === 'admin' ? '#admin' : nextMode === 'spell' ? '#spell' : ''}`);
    setMode(nextMode);
  }

  const showAdminLink = mode === 'admin' || Boolean(user && adminUid && user.uid === adminUid);

  return <div className="app-shell">
    <header className="site-header"><button className="brand" onClick={() => changeMode('user')} aria-label="Sign to Sentence home"><span className="brand-mark">S</span><span>sign<span className="brand-light">to</span>sentence</span></button><nav aria-label="Main navigation"><button className={mode === 'user' ? 'nav-link active' : 'nav-link'} onClick={() => changeMode('user')}>Translator</button><button className={mode === 'spell' ? 'nav-link active' : 'nav-link'} onClick={() => changeMode('spell')}>Fingerspell</button>{showAdminLink && <button className={mode === 'admin' ? 'nav-link active' : 'nav-link'} onClick={() => changeMode('admin')}>Admin studio</button>}</nav></header>
    {!configured && <div className="setup-banner" role="status">Firebase is not configured. The interface is ready, but shared signs will appear after setup. See the README for steps.</div>}
    {syncError && <div className="setup-banner error" role="alert">Dictionary sync failed: {syncError}</div>}
    {mode === 'user' ? <UserTranslator signs={signs} /> : mode === 'spell' ? <FingerspellingTranslator /> : <AdminTrainer signs={signs} user={user} adminUid={adminUid} configured={configured} />}
    <footer><span>Built for a shared ASL vocabulary</span><span>Hand tracking runs in your browser · Video is never uploaded</span></footer>
  </div>;
}
