import { useEffect, useState } from 'react';
import { useApp } from './store';
import { organization } from './domain/model';
import { homeFor } from './lib/session';
import { Toast } from './components/UI';
import { ScannerModal } from './components/QRTools';
import SignIn, { Brand } from './pages/SignIn';
import Passport from './pages/Passport';
import Workspace, { workspacePage } from './pages/Workspace';

export default function App() {
  const { state, actor, session, notice, noticeTone, notify } = useApp();
  const [hash, setHash] = useState(location.hash);
  const [scanner, setScanner] = useState(false);
  const navigate = (path: string, replace = false) => {
    if (replace) history.replaceState(null, '', `#/${path}`);
    else location.hash = `/${path}`;
    setHash(location.hash);
  };
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      setScanner(false);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const publicMatch = /^#\/passport\/([^/]*)$/.exec(hash);
  let passportId = '';
  if (publicMatch) {
    try {
      passportId = decodeURIComponent(publicMatch[1]);
    } catch {
      // A malformed ID uses the normal missing passport view.
    }
  }
  const logout = () => {
    session.logout();
    navigate('login', true);
  };
  const protectedHome = actor && homeFor(actor.role);
  useEffect(() => {
    if (protectedHome && actor && !publicMatch && !workspacePage(hash, actor.role)) {
      navigate(protectedHome, true);
    }
  }, [actor, hash, protectedHome, !!publicMatch]);

  let screen;
  if (publicMatch) {
    screen = (
      <div className="app consumer-app">
        <div className="main-shell">
          <header className="topbar">
            <Brand href="#/passport/AT-2026-001" />
            <a className="text-button staff-entry" href={`#/${protectedHome || 'login'}`}>
              {actor ? 'Աշխատանքային միջավայր' : 'Մուտք ArmTrace'}
            </a>
          </header>
          <Passport
            batch={state.batches.find((item) => item.id === passportId)}
            missingId={passportId}
            onLookup={(id) => navigate(`passport/${id}`)}
            onScan={() => setScanner(true)}
          />
        </div>
        {scanner && (
          <ScannerModal
            onClose={() => setScanner(false)}
            onFound={(id) => {
              setScanner(false);
              navigate(`passport/${id}`);
            }}
          />
        )}
      </div>
    );
  } else if (actor) {
    screen = state.access[actor.orgId] ? (
      <Workspace key={actor.orgId} hash={hash} onLogout={logout} />
    ) : (
      <main className="sign-in">
        <h1>Այս կազմակերպության մուտքն անջատված է</h1>
        <button className="button secondary" onClick={logout}>
          Դուրս գալ
        </button>
      </main>
    );
  } else {
    screen = (
      <SignIn
        onSelect={(id) => {
          const role = organization(id).role;
          session.selectAccount(id);
          if (!workspacePage(hash, role)) navigate(homeFor(role), true);
        }}
      />
    );
  }
  return (
    <>
      {screen}
      {notice && <Toast message={notice} tone={noticeTone} onClose={() => notify('')} />}
    </>
  );
}
