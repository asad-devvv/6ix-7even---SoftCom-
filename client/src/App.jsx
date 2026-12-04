import { useEffect, useMemo, useState } from 'react';
import { Languages } from 'lucide-react';
import { api, getSession, saveSession, clearSession, useFeed } from './shared.jsx';
import { LangContext, makeT, useT } from './i18n.jsx';
import Login from './pages/Login.jsx';
import Citizen from './pages/Citizen.jsx';
import Dispatcher from './pages/Dispatcher.jsx';
import Crew from './pages/Crew.jsx';
import Guardian from './pages/Guardian.jsx';

const VIEWS = {
  guardian: { title: 'Guardian', Page: Guardian, width: 'max-w-xl' },
  citizen: { title: 'Patient', Page: Citizen, width: 'max-w-sm' },
  dispatcher: { title: 'Hospital dispatcher', Page: Dispatcher, width: 'max-w-4xl' },
  crew: { title: 'Ambulance crew', Page: Crew, width: 'max-w-md' },
};
const DEVICE_LANG = 'lifeline.lang'; // last choice on this device, used on the sign-in screen before we know the account

// shows the language you can switch to, written in that language
export function LangSwitch({ lang, onSwitch }) {
  const t = useT();
  return (
    <button onClick={onSwitch} aria-label={t(lang === 'ur' ? 'Switch to English' : 'Switch to Urdu')}
      className="flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold shadow-sm">
      <Languages size={16} />{lang === 'ur' ? 'English' : 'اردو'}
    </button>
  );
}

function Shell({ session, onLogout, langSwitch }) {
  const t = useT();
  const { title, Page, width } = VIEWS[session.user.role];
  const feed = useFeed(session.token);
  return (
    <main className={`mx-auto p-4 ${width}`}>
      <header className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{t('LifeLine')}</h1>
          <p className="text-sm text-slate-600">{t(title)} · {session.user.name}</p>
        </div>
        <div className="flex gap-2">
          {langSwitch}
          <button onClick={onLogout} className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium shadow-sm">{t('Sign out')}</button>
        </div>
      </header>
      <Page {...feed} />
    </main>
  );
}

export default function App() {
  const [session, setSession] = useState(getSession);
  const [lang, setLang] = useState(() => {
    try { return getSession()?.user?.lang || localStorage.getItem(DEVICE_LANG) || 'en'; } catch { return 'en'; }
  });
  const value = useMemo(() => ({ lang, t: makeT(lang) }), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    try { localStorage.setItem(DEVICE_LANG, lang); } catch { /* private mode: the account still keeps the choice */ }
  }, [lang]);

  // the choice is saved on the account, so it stays until they switch again, on any device
  const switchLang = () => {
    const next = lang === 'ur' ? 'en' : 'ur';
    setLang(next);
    const s = getSession();
    if (s) {
      saveSession({ ...s, user: { ...s.user, lang: next } });
      api('/me/lang', 'PUT', { lang: next }).catch(() => {});
    }
  };
  const onLogin = (d) => { setSession(d); if (d.user.lang) setLang(d.user.lang); };
  const langSwitch = <LangSwitch lang={lang} onSwitch={switchLang} />;

  return (
    <LangContext.Provider value={value}>
      {!session?.user || !VIEWS[session.user.role]
        ? <Login onLogin={onLogin} lang={lang} langSwitch={langSwitch} />
        : <Shell session={session} langSwitch={langSwitch} onLogout={() => { clearSession(); setSession(null); }} />}
    </LangContext.Provider>
  );
}
