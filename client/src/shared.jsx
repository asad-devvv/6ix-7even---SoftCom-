import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useT } from './i18n.jsx';

const KEY = 'lifeline.session';
// Each tab keeps its own sign-in (sessionStorage), so a dispatcher tab and a crew tab can run side by side.
// localStorage only remembers the last sign-in, so a new tab or a reopened browser stays signed in.
const read = (store) => { try { return JSON.parse(store.getItem(KEY)); } catch { return null; } };
export const getSession = () => read(sessionStorage) || read(localStorage);
export const saveSession = (s) => { sessionStorage.setItem(KEY, JSON.stringify(s)); localStorage.setItem(KEY, JSON.stringify(s)); };
export const clearSession = () => { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); };

export const api = async (path, method = 'GET', body) => {
  const s = getSession();
  const r = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: `Bearer ${s.token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && s) { clearSession(); location.reload(); }
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
};

export const DEFAULT_POS = { lat: 33.6844, lng: 73.0479 };
export const BADGE = { critical: 'bg-red-600 text-white', urgent: 'bg-amber-500 text-slate-900', arrived: 'bg-teal-700 text-white' };
export const LABEL = { incoming: 'Incoming', assigned: 'Crew notified', en_route: 'En route to patient', arrived: 'Arrived at scene', picked_up: 'En route to hospital', completed: 'Completed', cancelled: 'Cancelled', taken: 'Accepted by another hospital' };

export const Card = ({ children, className = '' }) => <section className={`rounded-xl bg-white p-4 shadow-sm ${className}`}>{children}</section>;
export const Pill = ({ p }) => <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[p]}`}>{useT()(p)}</span>;
export const Err = ({ msg }) => { const t = useT(); return msg ? <p role="alert" className="mt-2 text-sm text-red-700">{t(msg)}</p> : null; };

export function useFeed(token) {
  const [list, setList] = useState([]);
  const [res, setRes] = useState({ doctors: [], beds: [] });
  useEffect(() => {
    api('/emergencies/incoming').then(setList).catch(() => {});
    api('/resources').then(setRes).catch(() => {});
    const socket = io({ auth: { token } });
    socket.on('emergency:update', (e) =>
      setList((l) => (l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [e, ...l])));
    // another hospital accepted (keep a short note, drop the patient details) or the patient cancelled (remove it)
    socket.on('emergency:gone', ({ id, takenBy }) => setList((l) => (takenBy
      ? l.map((x) => (x.id === id ? { id, incidentType: x.incidentType, priority: x.priority, status: 'taken', takenBy } : x))
      : l.filter((x) => x.id !== id))));
    socket.on('resources:update', setRes);
    return () => socket.disconnect();
  }, [token]);
  return { list, res };
}
