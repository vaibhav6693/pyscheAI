import React, { useEffect, useMemo, useState } from 'react';
import AuthScreen from './AuthScreen.jsx';
import { api, TOKEN_KEY } from './api.js';

const MOODS = {
  low: { label: 'A little low', icon: '☹', score: 1 },
  uneasy: { label: 'Uneasy', icon: '◡', score: 2 },
  okay: { label: 'In between', icon: '◠', score: 3 },
  good: { label: 'Doing alright', icon: '☺', score: 4 },
  bright: { label: 'A little brighter', icon: '✷', score: 5 },
};
const NAV = [['home', '⌂', 'Home'], ['chat', '◌', 'Talk it out'], ['mood', '☼', 'Mood check-in'], ['insights', '▥', 'Your insights']];
const formatDate = (value, options = { month: 'short', day: 'numeric' }) => new Intl.DateTimeFormat(undefined, options).format(new Date(value));
const timeLabel = value => formatDate(value, { hour: 'numeric', minute: '2-digit' });

function Chart({ entries, large = false }) {
  const width = large ? 640 : 520, height = large ? 170 : 86, pad = { l: 18, r: 18, t: 16, b: 24 };
  const values = entries.slice(-7), innerW = width - pad.l - pad.r, innerH = height - pad.t - pad.b;
  const points = values.map((item, i) => ({ x: pad.l + (values.length === 1 ? innerW / 2 : i * innerW / Math.max(values.length - 1, 1)), y: pad.t + (5 - (MOODS[item.mood]?.score || 3)) * innerH / 4, item }));
  const line = points.map(p => `${p.x},${p.y}`).join(' '), area = points.length ? `${points[0].x},${pad.t + innerH} ${line} ${points.at(-1).x},${pad.t + innerH}` : '';
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={values.length ? `Mood trend from ${values.length} saved check-ins` : 'No mood check-ins yet'} preserveAspectRatio="none">
    {[0, 1, 2].map(i => <line key={i} x1={pad.l} y1={pad.t + i * innerH / 2} x2={width - pad.r} y2={pad.t + i * innerH / 2} stroke="#edf0e9" />)}
    {!values.length ? <text x={width / 2} y={height / 2 + 4} textAnchor="middle" fill="#a2aaa1" fontSize={large ? 11 : 9} fontFamily="DM Sans">Your check-ins will appear here</text> : <>
      <polygon points={area} fill="#e9f0e7" opacity=".75" /><polyline points={line} fill="none" stroke="#82a488" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => <g key={`${p.item.date}-${i}`}><circle cx={p.x} cy={p.y} r={large ? 4 : 3.5} fill="#fffefa" stroke="#82a488" strokeWidth="2"><title>{MOODS[p.item.mood]?.label} · {formatDate(p.item.date)}</title></circle><text x={p.x} y={height - 4} textAnchor="middle" fill="#a3aaa2" fontSize={large ? 9 : 8} fontFamily="DM Sans">{formatDate(p.item.date)}</text></g>)}
    </>}
  </svg>;
}
function History({ entries, limit = 30, onDelete }) {
  const list = [...entries].reverse().slice(0, limit);
  if (!list.length) return <div className="empty-state"><strong>Your space starts here.</strong>Your saved check-ins will appear here when you’re ready.</div>;
  return <div className="history-list">{list.map((m, i) => <div className="history-item" key={`${m.id}-${i}`}>
    <span className="history-mood-icon">{MOODS[m.mood]?.icon || '◠'}</span><div><strong>{MOODS[m.mood]?.label || 'Check-in'}</strong><small>{formatDate(m.date)} · {timeLabel(m.date)}</small></div>
    {m.note && <span className="history-note" title={m.note}>{m.note}</span>}{onDelete && <button className="delete-small" onClick={() => onDelete(m.id)} aria-label="Delete check-in">×</button>}
  </div>)}</div>;
}
function IconButton({ children, ...props }) { return <button className="icon-button" type="button" {...props}>{children}</button>; }

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [apiState, setApiState] = useState('checking');
  const [view, setView] = useState('home');
  const [moods, setMoods] = useState([]);
  const [memories, setMemories] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState('');
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [memoryEnabled, setMemoryEnabled] = useState(() => localStorage.getItem('psycheai-memory-consent') === 'on');
  const [moodNote, setMoodNote] = useState('');
  const [rememberMoodNote, setRememberMoodNote] = useState(false);
  const [selectedMood, setSelectedMood] = useState(null);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryFormOpen, setMemoryFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [breathing, setBreathing] = useState(false);
  const [breathingDone, setBreathingDone] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/health`).then(r => r.ok ? r.json() : Promise.reject()).then(() => setApiState('connected')).catch(() => setApiState('offline'));
  }, []);
  useEffect(() => { localStorage.setItem('psycheai-memory-consent', memoryEnabled ? 'on' : 'off'); }, [memoryEnabled]);
  useEffect(() => {
    if (!breathing) return undefined;
    const timer = window.setTimeout(() => { setBreathing(false); setBreathingDone(true); }, 60000);
    return () => window.clearTimeout(timer);
  }, [breathing]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    let cancelled = false;
    async function loadAccount() {
      if (!token) { setAuthLoading(false); setUser(null); return; }
      setWorkspaceLoading(true);
      try {
        const [me, moodResult, memoryResult, sessionResult] = await Promise.all([api('/api/auth/me'), api('/api/moods'), api('/api/memories'), api('/api/chat/sessions')]);
        let items = sessionResult.items || [];
        if (!items.length) items = [await api('/api/chat/sessions', { method: 'POST', body: JSON.stringify({ title: 'A new conversation' }) })];
        if (!cancelled) {
          setUser(me.user); setMoods(moodResult.items || []); setMemories(memoryResult.items || []); setSessions(items); setSessionId(current => current && items.some(s => s.id === current) ? current : items[0].id);
        }
      } catch {
        if (!cancelled) { localStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null); }
      } finally { if (!cancelled) { setWorkspaceLoading(false); setAuthLoading(false); } }
    }
    loadAccount();
    return () => { cancelled = true; };
  }, [token]);
  useEffect(() => {
    let cancelled = false;
    if (!token || !sessionId) return undefined;
    api(`/api/chat/sessions/${sessionId}/messages`).then(result => { if (!cancelled) setMessages(result.items || []); }).catch(err => { if (!cancelled) setToast(err.message); });
    return () => { cancelled = true; };
  }, [token, sessionId]);

  const lastMood = moods.at(-1);
  const averageMood = useMemo(() => moods.length ? (moods.reduce((sum, item) => sum + (MOODS[item.mood]?.score || 3), 0) / moods.length).toFixed(1) : '—', [moods]);
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning.' : now.getHours() < 17 ? 'Good to see you.' : 'Good evening.';
  function flash(text) { setToast(text); }
  function go(next) { setView(next); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async function createMood(mood, note = '', makeMemory = false) {
    try {
      const saved = await api('/api/moods', { method: 'POST', body: JSON.stringify({ mood, note }) });
      setMoods(old => [...old, saved]);
      if (makeMemory && note.trim()) {
        const item = await api('/api/memories', { method: 'POST', body: JSON.stringify({ text: note.trim() }) });
        setMemories(old => [item, ...old]);
      }
      setSelectedMood(null); setMoodNote(''); setRememberMoodNote(false); flash('Check-in saved to your account on this local service.');
    } catch (err) { flash(err.message); }
  }
  async function sendMessage(value = message) {
    const clean = value.trim();
    if (!clean || busy || !sessionId) return;
    setMessage(''); setBusy(true);
    try {
      const result = await api(`/api/chat/sessions/${sessionId}/messages`, { method: 'POST', body: JSON.stringify({ content: clean, use_memory: memoryEnabled }) });
      setMessages(old => [...old, result.user_message, result.assistant_message]);
      const updatedAt = new Date().toISOString();
      setSessions(old => old.map(s => s.id === sessionId ? { ...s, title: s.title === 'A new conversation' ? clean.slice(0, 56) : s.title, updated_at: updatedAt, message_count: (s.message_count || 0) + 2 } : s).sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
    } catch (err) { flash(err.message); }
    finally { setBusy(false); }
  }
  async function newConversation() {
    try {
      const item = await api('/api/chat/sessions', { method: 'POST', body: JSON.stringify({ title: 'A new conversation' }) });
      setSessions(old => [item, ...old]); setSessionId(item.id); setMessages([]); flash('A fresh conversation is ready.');
    } catch (err) { flash(err.message); }
  }
  async function addMemory() {
    if (!memoryDraft.trim()) return;
    try { const item = await api('/api/memories', { method: 'POST', body: JSON.stringify({ text: memoryDraft.trim() }) }); setMemories(old => [item, ...old]); setMemoryDraft(''); setMemoryFormOpen(false); flash('Memory saved. You can edit or remove it here.'); }
    catch (err) { flash(err.message); }
  }
  async function removeMemory(id) {
    try { await api(`/api/memories/${id}`, { method: 'DELETE' }); setMemories(old => old.filter(item => item.id !== id)); flash('Saved memory removed.'); }
    catch (err) { flash(err.message); }
  }
  async function removeMood(id) {
    try { await api(`/api/moods/${id}`, { method: 'DELETE' }); setMoods(old => old.filter(item => item.id !== id)); flash('Check-in removed.'); }
    catch (err) { flash(err.message); }
  }
  async function signOut() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* Clearing this browser token still signs the prototype out. */ }
    localStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null); setMoods([]); setMemories([]); setSessions([]); setMessages([]); setSessionId(''); setView('home');
  }
  async function deleteAccount() {
    if (!window.confirm('Permanently delete this local prototype account, saved check-ins, memories, and conversations? This cannot be undone.')) return;
    try { await api('/api/auth/account', { method: 'DELETE' }); localStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null); setMoods([]); setMemories([]); setSessions([]); setMessages([]); setSessionId(''); flash('Account and its local prototype data were deleted.'); }
    catch (err) { flash(err.message); }
  }

  if (authLoading || workspaceLoading) return <div className="loading-screen"><div className="brand-mark">p</div><p>Opening your space…</p></div>;
  if (!token || !user) return <AuthScreen onAuthenticated={authenticatedUser => { setUser(authenticatedUser); setToken(localStorage.getItem(TOKEN_KEY)); setAuthLoading(true); }} />;

  const messagesForView = messages;
  return <div className="app-shell">
    <aside className="sidebar" aria-label="Main navigation">
      <button className="brand" type="button" onClick={() => go('home')} aria-label="PsycheAI home"><span className="brand-mark">p</span><span>Psyche<span className="brand-light">AI</span></span></button>
      <div className="workspace-label">YOUR SPACE</div>
      <nav className="nav-list">{NAV.map(([id, icon, label]) => <button key={id} className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => go(id)}><span className="nav-icon">{icon}</span>{label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="privacy-mini"><span className="privacy-dot" /><div><strong>Your pace, your choice</strong><small>Memory is {memoryEnabled ? 'on' : 'off'}</small></div></div><button className={`nav-item ${view === 'privacy' ? 'active' : ''}`} onClick={() => go('privacy')}><span className="nav-icon">◇</span>Privacy & memory</button><div className="profile-chip"><div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div><div><strong>{user.username}</strong><small>Local prototype account</small></div><button className="profile-more" onClick={signOut} title="Sign out">↗</button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark">p</span> PsycheAI</div><div className="topbar-right"><span className="today-label">{formatDate(now, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className={`api-badge ${apiState}`}>{apiState === 'connected' ? 'LOCAL API' : 'API OFFLINE'}</span><IconButton aria-label="Privacy information" onClick={() => go('privacy')}>◇</IconButton><div className="avatar avatar-small">{user.username.slice(0, 1).toUpperCase()}</div></div></header>

      {view === 'home' && <section className="view active"><div className="welcome-row"><div><p className="eyebrow"><span className="sun-dot" /> A GENTLER MOMENT</p><h1>{greeting}</h1><p className="subhead">You don’t have to figure everything out right now.</p></div><div className="date-card"><span>YOUR SPACE</span><strong>{formatDate(now, { month: 'long', day: 'numeric', year: 'numeric' })}</strong><small>A fresh page, whenever you need it.</small></div></div>
        <div className="hero-card"><div className="hero-copy"><span className="hero-kicker">A LITTLE SPACE TO FEEL</span><h2>What’s on your<br />mind today?</h2><p>Start wherever you are. We can take it one small step at a time.</p><button className="button button-light" onClick={() => go('chat')}>Start a conversation <span>↗</span></button></div><div className="hero-art" aria-hidden="true"><div className="orb orb-one" /><div className="orb orb-two" /><div className="art-leaf leaf-one" /><div className="art-leaf leaf-two" /><div className="art-sun">✳</div><div className="art-caption">slow down<br />and breathe</div></div><div className="hero-bottom-note"><span>✳</span> A supportive tool for reflection, not a replacement for professional care.</div></div>
        <div className="section-heading"><div><p className="eyebrow">CHECK IN WITH YOURSELF</p><h2>How are you arriving?</h2></div><button className="text-link" onClick={() => go('mood')}>See mood history <span>→</span></button></div><div className="mood-strip">{Object.entries(MOODS).map(([id, item]) => <button key={id} className="mood-choice" onClick={() => createMood(id)}><span className="mood-face">{item.icon}</span><span>{item.label === 'In between' ? 'Somewhere in between' : item.label}</span></button>)}</div>
        <div className="home-bottom-grid"><article className="panel weekly-panel"><div className="panel-top"><div><p className="eyebrow">A SOFT LOOK BACK</p><h3>Your recent rhythm</h3></div></div><div className="mini-chart"><Chart entries={moods} /></div><div className="chart-legend"><span><i className="legend-dot" />Your mood check-ins</span><button className="text-link" onClick={() => go('insights')}>View insights →</button></div></article><article className="panel reminder-panel"><div className="reminder-icon">✦</div><p className="eyebrow">PHASE-I PROTOTYPE</p><h3>Five working areas,<br />one connected space.</h3><p>Login, conversation, saved context, retrieval, and dashboard are available in this prototype.</p><button className="text-link" onClick={() => go('chat')}>Continue a conversation <span>→</span></button></article></div>
      </section>}

      {view === 'chat' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">TALK IT OUT</p><h1>A space to untangle things.</h1><p className="subhead">Share as much or as little as you’d like. There’s no perfect way to start.</p></div><span className="demo-badge">RAG RETRIEVAL · TEMPLATE REPLY</span></div><div className="chat-layout"><div className="chat-panel"><div className="chat-top"><div className="chat-assistant"><div className="assistant-avatar">p</div><div><strong>A listening space</strong><small><i className="live-dot" /> Local service · not monitored</small></div></div><div className="chat-controls"><select className="session-select" aria-label="Conversation history" value={sessionId} onChange={e => setSessionId(e.target.value)}>{sessions.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select><IconButton onClick={newConversation} title="Start new conversation">↻</IconButton></div></div><div className="chat-notice">Crisis-risk detection and escalation are planned work, not implemented. If you may be in immediate danger, contact local emergency services or someone you trust.</div><div className="messages" aria-live="polite">{messagesForView.length ? messagesForView.map((m, i) => <div key={`${m.id || m.time}-${i}`} className={`message-row ${m.role === 'user' ? 'user' : ''}`}>{m.role === 'assistant' && <span className="bubble-avatar">p</span>}<div><div className="bubble">{m.content.split('\n').map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</div>{m.role === 'assistant' && m.sources?.length > 0 && <div className="message-sources"><span className="source-label">RETRIEVED FROM THE DEMO KNOWLEDGE BASE</span>{m.sources.map(source => <details key={source.id}><summary>{source.title} · {source.category}</summary><p>{source.text}</p><small>{source.source}</small></details>)}</div>}<div className="bubble-time">{timeLabel(m.time)}</div></div></div>) : <div className="message-row"><span className="bubble-avatar">p</span><div><div className="bubble">Hi, {user.username}. I’m glad you made a little space for yourself. What feels most present for you right now?</div></div></div>}{busy && <div className="message-row"><span className="bubble-avatar">p</span><div className="bubble">Finding a relevant reflection resource…</div></div>}</div><div className="suggestion-row">{['I’ve had a lot on my mind', 'Help me slow down', 'I’m not sure how I feel'].map(item => <button key={item} className="suggestion-chip" onClick={() => sendMessage(item)}>{item}</button>)}</div><form className="chat-composer" onSubmit={e => { e.preventDefault(); sendMessage(); }}><textarea rows="1" value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Share what’s on your mind…" aria-label="Your message" /><button className="send-button" aria-label="Send message" disabled={busy || !sessionId}>↑</button><div className="composer-foot"><span>Messages are saved to this local prototype account.</span><label className="inline-consent"><input type="checkbox" checked={memoryEnabled} onChange={e => setMemoryEnabled(e.target.checked)} /> Use saved context</label></div></form></div><aside className="chat-side"><div className="side-card breathing-card"><span className="side-icon">☼</span><p className="eyebrow">A MOMENT TO PAUSE</p><h3>Try a gentle<br />breathing reset</h3><p>Let your breath find its own pace. There’s no need to force it.</p><button className="button button-outline" onClick={() => { setBreathingDone(false); setBreathing(v => !v); }}>{breathing ? 'Finish when ready' : breathingDone ? 'Begin another minute' : 'Begin a minute'} <span>→</span></button><div className={`breath-visual ${breathing ? 'running' : ''}`}><div className="breath-orb" /><span>{breathing ? 'breathe at your own pace' : breathingDone ? 'well done for pausing' : 'ready when you are'}</span></div></div><div className="side-card resource-card"><span className="resource-kicker">ABOUT RETRIEVAL</span><h3>Resources with context</h3><p>The prototype ranks a small demo catalogue by keyword overlap and shows the retrieved entry with the reply.</p><span className="resource-tag">NO LIVE LLM · NO VECTOR MODEL</span></div></aside></div></section>}

      {view === 'mood' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">MOOD CHECK-IN</p><h1>Meet yourself where you are.</h1><p className="subhead">No mood is wrong. This is just a moment to notice.</p></div></div><div className="mood-page-grid"><div className="panel checkin-panel"><div className="checkin-step"><span>01</span><div><h3>How does it feel right now?</h3><p>Choose the closest fit. You can change it later.</p></div></div><div className="mood-grid">{Object.entries(MOODS).map(([id, item]) => <button key={id} className={`mood-option ${selectedMood === id ? 'selected' : ''}`} onClick={() => setSelectedMood(id)}><span>{item.icon}</span><strong>{item.label}</strong><small>{['Heavy or flat', 'Worried or tense', 'Not sure yet', 'Steady or calm', 'Hopeful or good'][item.score - 1]}</small></button>)}</div><div className="checkin-step step-two"><span>02</span><div><h3>Anything you want to remember?</h3><p>Optional. Keep it simple, or leave it blank.</p></div></div><textarea className="mood-note" value={moodNote} onChange={e => setMoodNote(e.target.value)} placeholder="A word, a moment, or what’s been on your mind…" /><label className="remember-note"><input type="checkbox" checked={rememberMoodNote} onChange={e => setRememberMoodNote(e.target.checked)} /> Save this note to long-term memory</label><div className="checkin-footer"><span className="private-hint">◇ Stored in this local prototype account.</span><button className="button button-primary" disabled={!selectedMood} onClick={() => selectedMood && createMood(selectedMood, moodNote.trim(), rememberMoodNote)}>Save this check-in <span>→</span></button></div></div><aside className="panel mood-history-panel"><div className="panel-top"><div><p className="eyebrow">YOUR RECENT CHECK-INS</p><h3>A little context</h3></div></div><History entries={moods} limit={5} onDelete={removeMood} /><div className="gentle-note"><span>✦</span><p>Patterns can help us notice what we need. They don’t define who we are.</p></div></aside></div></section>}

      {view === 'insights' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">YOUR INSIGHTS</p><h1>Notice your own rhythm.</h1><p className="subhead">A gentle reflection of the check-ins and sessions saved to your account.</p></div><span className="demo-badge">LOCAL ACCOUNT DATA</span></div><div className="insight-summary"><div className="stat-card"><span>MOOD CHECK-INS</span><strong>{moods.length}</strong><small>Moments you chose to save</small></div><div className="stat-card"><span>CHAT SESSIONS</span><strong>{sessions.length}</strong><small>Conversations in your history</small></div><div className="stat-card"><span>LAST CHECK-IN</span><strong>{lastMood ? MOODS[lastMood.mood]?.label : '—'}</strong><small>{lastMood ? formatDate(lastMood.date) : 'When you’re ready'}</small></div></div><div className="insight-grid"><article className="panel insight-chart-panel"><div className="panel-top"><div><p className="eyebrow">MOOD OVER TIME</p><h3>Your check-ins</h3></div><span className="chart-period">LAST 7 CHECK-INS</span></div><div className="large-chart"><Chart entries={moods} large /></div><div className="chart-legend"><span><i className="legend-dot" />Mood score</span></div></article><article className="panel themes-panel"><p className="eyebrow">A NOTE ON PATTERNS</p><h3>Saved context</h3><p>{memories.length ? `You have saved ${memories.length} memory note${memories.length === 1 ? '' : 's'}. Review or remove them in Privacy & memory.` : 'No recurring themes are inferred. Only the notes you choose to save are used for continuity.'}</p><div className="insight-empty-icon">⌁</div><small>This prototype does not run an emotion classifier or infer themes from your messages.</small></article></div><div className="panel recent-panel"><div className="panel-top"><div><p className="eyebrow">RECENT MOMENTS</p><h3>Your check-in history</h3></div><button className="text-link" onClick={() => go('mood')}>Add a check-in →</button></div><History entries={moods} /></div></section>}

      {view === 'privacy' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">PRIVACY & MEMORY</p><h1>Your space, your choices.</h1><p className="subhead">Review what this local prototype saves and control what it uses.</p></div></div><div className="privacy-layout"><div className="panel privacy-main"><div className="privacy-intro"><span className="privacy-big-icon">◇</span><div><h3>Your account is stored on this computer</h3><p>The FastAPI service stores account details, check-ins, memories, and conversations in a local SQLite database. Passwords are hashed, but the database is not encrypted. Do not use a real password or enter sensitive real-world information.</p></div></div><div className="settings-row"><div><strong>Use saved context in replies</strong><p>Allow the prototype to compare your saved memory notes and recent conversations with a new message.</p></div><label className="switch"><input type="checkbox" checked={memoryEnabled} onChange={e => setMemoryEnabled(e.target.checked)} /><span className="slider" /></label></div><div className="settings-row"><div><strong>Long-term memory</strong><p>Add notes you want the prototype to keep for continuity. Remove them whenever you like.</p></div><button className="text-link" onClick={() => setMemoryFormOpen(v => !v)}>{memoryFormOpen ? 'Close' : '+ Add memory'}</button></div>{memoryFormOpen && <div className="memory-editor"><textarea value={memoryDraft} onChange={e => setMemoryDraft(e.target.value)} maxLength={500} placeholder="A preference, recurring theme, or coping idea you want to remember…" /><button className="button button-primary" disabled={!memoryDraft.trim()} onClick={addMemory}>Save memory</button></div>}<div className="memory-list">{memories.length ? memories.map(item => <div className="memory-item" key={item.id}><div><p>{item.text}</p><small>Saved {formatDate(item.created_at)}</small></div><button className="delete-small" onClick={() => removeMemory(item.id)} aria-label="Delete memory">×</button></div>) : <div className="empty-state compact">No saved memory notes yet.</div>}</div><div className="settings-row"><div><strong>Conversation history</strong><p>{sessions.length} chat session{sessions.length === 1 ? '' : 's'} stored in your local account.</p></div><button className="text-link" onClick={() => go('chat')}>Review chats →</button></div><div className="privacy-actions"><button className="button button-outline" onClick={signOut}>Sign out</button><button className="button button-danger-outline" onClick={deleteAccount}>Delete account and data</button></div></div><aside className="privacy-aside"><div className="panel promise-panel"><span className="promise-icon">✳</span><p className="eyebrow">PHASE-I STATUS</p><h3>What’s in this<br />prototype.</h3><ul><li><span>✓</span> User login and sessions</li><li><span>✓</span> Saved memory and mood history</li><li><span>✓</span> Keyword-ranked resource retrieval</li><li><span>○</span> Emotion detection is planned</li><li><span>○</span> Crisis detector is planned</li><li><span>○</span> Technique selection is planned</li></ul></div><div className="privacy-note"><strong>Need urgent help?</strong><p>This prototype is not monitored and cannot detect or respond to a crisis. If you may be in immediate danger, contact local emergency services or someone you trust.</p></div></aside></div></section>}
      <footer className="site-footer"><span>✳</span> PsycheAI is a student project prototype for preliminary support. It is not a replacement for professional care.</footer>
    </main>
    {toast && <div className="toast show" role="status" aria-live="polite">{toast}</div>}
  </div>;
}
