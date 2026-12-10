import { useEffect, useMemo, useState } from 'react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const STORAGE_KEY = 'psycheai-demo-v1';
const MOODS = {
  low: { label: 'A little low', icon: '☹', score: 1 },
  uneasy: { label: 'Uneasy', icon: '◡', score: 2 },
  okay: { label: 'In between', icon: '◠', score: 3 },
  good: { label: 'Doing alright', icon: '☺', score: 4 },
  bright: { label: 'A little brighter', icon: '✷', score: 5 },
};
const NAV = [
  ['home', '⌂', 'Home'], ['chat', '◌', 'Talk it out'], ['mood', '☼', 'Mood check-in'],
  ['insights', '▥', 'Your insights'], ['privacy', '◇', 'Privacy & memory'],
];

function readSaved() {
  try { return { moods: [], messages: [], memory: false, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; }
  catch { return { moods: [], messages: [], memory: false }; }
}
function formatDate(date, options = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(date));
}
function timeLabel(date) { return formatDate(date, { hour: 'numeric', minute: '2-digit' }); }
function IconButton({ children, ...props }) { return <button className="icon-button" type="button" {...props}>{children}</button>; }
function Chart({ entries, large = false }) {
  const width = large ? 640 : 520;
  const height = large ? 170 : 86;
  const pad = { l: 18, r: 18, t: 16, b: 24 };
  const values = entries.slice(-7);
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const points = values.map((item, i) => ({
    x: pad.l + (values.length === 1 ? innerW / 2 : i * innerW / Math.max(values.length - 1, 1)),
    y: pad.t + (5 - (MOODS[item.mood]?.score || 3)) * innerH / 4,
    item,
  }));
  const line = points.map(p => `${p.x},${p.y}`).join(' ');
  const area = points.length ? `${points[0].x},${pad.t + innerH} ${line} ${points.at(-1).x},${pad.t + innerH}` : '';
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={values.length ? `Mood trend from ${values.length} saved check-ins` : 'No mood check-ins yet'} preserveAspectRatio="none">
    {[0, 1, 2].map(i => <line key={i} x1={pad.l} y1={pad.t + i * innerH / 2} x2={width - pad.r} y2={pad.t + i * innerH / 2} stroke="#edf0e9" />)}
    {!values.length ? <text x={width / 2} y={height / 2 + 4} textAnchor="middle" fill="#a2aaa1" fontSize={large ? 11 : 9} fontFamily="DM Sans">Your check-ins will appear here</text> : <>
      <polygon points={area} fill="#e9f0e7" opacity=".75" />
      <polyline points={line} fill="none" stroke="#82a488" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => <g key={`${p.item.date}-${i}`}><circle cx={p.x} cy={p.y} r={large ? 4 : 3.5} fill="#fffefa" stroke="#82a488" strokeWidth="2"><title>{MOODS[p.item.mood]?.label} · {formatDate(p.item.date)}</title></circle><text x={p.x} y={height - 4} textAnchor="middle" fill="#a3aaa2" fontSize={large ? 9 : 8} fontFamily="DM Sans">{formatDate(p.item.date)}</text></g>)}
    </>}
  </svg>;
}
function History({ entries, limit = 30 }) {
  const list = [...entries].reverse().slice(0, limit);
  if (!list.length) return <div className="empty-state"><strong>Your space starts here.</strong>Your saved check-ins will appear here when you’re ready.</div>;
  return <div className="history-list">{list.map((m, i) => <div className="history-item" key={`${m.date}-${i}`}>
    <span className="history-mood-icon">{MOODS[m.mood]?.icon || '◠'}</span>
    <div><strong>{MOODS[m.mood]?.label || 'Check-in'}</strong><small>{formatDate(m.date)} · {timeLabel(m.date)}</small></div>
    {m.note && <span className="history-note" title={m.note}>{m.note}</span>}
  </div>)}</div>;
}

export default function App() {
  const [data, setData] = useState(readSaved);
  const [view, setView] = useState('home');
  const [selectedMood, setSelectedMood] = useState(null);
  const [moodNote, setMoodNote] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [crisisOpen, setCrisisOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [apiState, setApiState] = useState('checking');
  const [breathing, setBreathing] = useState(false);
  const [breathingDone, setBreathingDone] = useState(false);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }, [data]);
  useEffect(() => {
    fetch(`${API}/api/health`).then(r => r.ok ? r.json() : Promise.reject()).then(() => setApiState('connected')).catch(() => setApiState('offline'));
  }, []);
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

  const lastMood = data.moods.at(-1);
  const averageMood = useMemo(() => data.moods.length ? (data.moods.reduce((sum, item) => sum + (MOODS[item.mood]?.score || 3), 0) / data.moods.length).toFixed(1) : '—', [data.moods]);
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning.' : now.getHours() < 17 ? 'Good to see you.' : 'Good evening.';

  function flash(text) { setToast(text); }
  function go(next) { setView(next); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function addMood(id, note = '') {
    setData(old => ({ ...old, moods: [...old.moods, { mood: id, date: new Date().toISOString(), note }] }));
    setSelectedMood(null); setMoodNote(''); flash('Check-in saved on this device.');
  }
  function addMessage(role, text) {
    setData(old => ({ ...old, messages: [...old.messages, { role, text, time: new Date().toISOString() }] }));
  }
  function crisisSignal(text) {
    return /\b(kill myself|end my life|take my own life|suicid\w*|self[- ]?harm|hurt myself|cut myself|overdose|want to die|don't want to live|dont want to live|no reason to live|ending it all|khud ko maarna|jeene ka mann nahi|mar jana chahta)\b/i.test(text);
  }
  async function sendMessage(text = message) {
    const clean = text.trim();
    if (!clean || busy) return;
    setMessage(''); addMessage('user', clean); setBusy(true);
    if (crisisSignal(clean)) { setCrisisOpen(true); setBusy(false); return; }
    try {
      const response = await fetch(`${API}/api/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: clean, memory_enabled: data.memory, recent_mood: lastMood?.mood || null }),
      });
      if (!response.ok) throw new Error('The demo service is not responding.');
      const result = await response.json();
      if (result.crisis) { setCrisisOpen(true); return; }
      addMessage('assistant', result.response);
    } catch {
      addMessage('assistant', 'I’m having trouble reaching the local demo service right now. Please make sure the FastAPI server is running, or take a moment and come back when it’s ready.');
    } finally { setBusy(false); }
  }
  function deleteData() {
    if (!window.confirm('Delete all PsycheAI check-ins and conversation history stored in this browser? This cannot be undone.')) return;
    setData({ moods: [], messages: [], memory: false }); localStorage.removeItem(STORAGE_KEY); flash('Your local demo data was deleted.');
  }
  function startNewChat() { setData(old => ({ ...old, messages: [] })); flash('A fresh conversation is ready.'); }

  const messages = data.messages.length ? data.messages : [{ role: 'assistant', text: 'Hi. I’m glad you made a little space for yourself. What feels most present for you right now?', time: new Date().toISOString() }];
  return <div className="app-shell">
    <aside className="sidebar" aria-label="Main navigation">
      <button className="brand" type="button" onClick={() => go('home')} aria-label="PsycheAI home"><span className="brand-mark">p</span><span>Psyche<span className="brand-light">AI</span></span></button>
      <div className="workspace-label">YOUR SPACE</div>
      <nav className="nav-list">{NAV.slice(0, 4).map(([id, icon, label]) => <button key={id} className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => go(id)}><span className="nav-icon">{icon}</span>{label}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="privacy-mini"><span className="privacy-dot" /><div><strong>Your pace, your choice</strong><small>Memory is <span>{data.memory ? 'on' : 'off'}</span></small></div></div>
        <button className={`nav-item ${view === 'privacy' ? 'active' : ''}`} onClick={() => go('privacy')}><span className="nav-icon">◇</span>Privacy & memory</button>
        <div className="profile-chip"><div className="avatar">Y</div><div><strong>Your space</strong><small>Personal check-ins</small></div><span className="profile-more">···</span></div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark">p</span> PsycheAI</div><div className="topbar-right"><span className="today-label">{formatDate(now, { weekday: 'short', month: 'short', day: 'numeric' })}</span><IconButton aria-label="Privacy information" onClick={() => go('privacy')}>◇</IconButton><div className="avatar avatar-small">Y</div></div></header>

      {view === 'home' && <section className="view active">
        <div className="welcome-row"><div><p className="eyebrow"><span className="sun-dot" /> A GENTLER MOMENT</p><h1>{greeting}</h1><p className="subhead">You don’t have to figure everything out right now.</p></div><div className="date-card"><span>YOUR SPACE</span><strong>{formatDate(now, { month: 'long', day: 'numeric', year: 'numeric' })}</strong><small>A fresh page, whenever you need it.</small></div></div>
        <div className="hero-card"><div className="hero-copy"><span className="hero-kicker">A LITTLE SPACE TO FEEL</span><h2>What’s on your<br />mind today?</h2><p>Start wherever you are. We can take it one small step at a time.</p><button className="button button-light" onClick={() => go('chat')}>Start a conversation <span>↗</span></button></div><div className="hero-art" aria-hidden="true"><div className="orb orb-one" /><div className="orb orb-two" /><div className="art-leaf leaf-one" /><div className="art-leaf leaf-two" /><div className="art-sun">✳</div><div className="art-caption">slow down<br />and breathe</div></div><div className="hero-bottom-note"><span>✳</span> A supportive tool for reflection, not a replacement for professional care.</div></div>
        <div className="section-heading"><div><p className="eyebrow">CHECK IN WITH YOURSELF</p><h2>How are you arriving?</h2></div><button className="text-link" onClick={() => go('mood')}>See mood history <span>→</span></button></div>
        <div className="mood-strip">{Object.entries(MOODS).map(([id, item]) => <button key={id} className="mood-choice" onClick={() => addMood(id)}><span className="mood-face">{item.icon}</span><span>{item.label === 'In between' ? 'Somewhere in between' : item.label}</span></button>)}</div>
        <div className="home-bottom-grid"><article className="panel weekly-panel"><div className="panel-top"><div><p className="eyebrow">A SOFT LOOK BACK</p><h3>Your recent rhythm</h3></div><button className="dots-button" aria-label="More options">···</button></div><div className="mini-chart"><Chart entries={data.moods} /></div><div className="chart-legend"><span><i className="legend-dot" />Your mood check-ins</span><button className="text-link" onClick={() => go('insights')}>View insights →</button></div></article><article className="panel reminder-panel"><div className="reminder-icon">✦</div><p className="eyebrow">A SMALL REMINDER</p><h3>You’re allowed to<br />take this slowly.</h3><p>Progress can be quiet. Showing up for yourself counts.</p><button className="text-link" onClick={() => go('chat')}>Take a moment <span>→</span></button></article></div>
      </section>}

      {view === 'chat' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">TALK IT OUT</p><h1>A space to untangle things.</h1><p className="subhead">Share as much or as little as you’d like. There’s no perfect way to start.</p></div><span className="demo-badge">{apiState === 'connected' ? 'LOCAL API · DEMO RESPONSES' : 'API OFFLINE · START BACKEND'}</span></div><div className="chat-layout"><div className="chat-panel"><div className="chat-top"><div className="chat-assistant"><div className="assistant-avatar">p</div><div><strong>A listening space</strong><small><i className="live-dot" /> {apiState === 'connected' ? 'Local demo service connected' : 'Demo service offline'}</small></div></div><IconButton onClick={startNewChat} title="Start new conversation">↻</IconButton></div><div className="chat-notice">PsycheAI is a supportive prototype, not a therapist or emergency service.</div><div className="messages" aria-live="polite">{messages.map((m, i) => <div key={`${m.time}-${i}`} className={`message-row ${m.role === 'user' ? 'user' : ''}`}>{m.role === 'assistant' && <span className="bubble-avatar">p</span>}<div><div className="bubble">{m.text.split('\n').map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</div><div className="bubble-time">{timeLabel(m.time)}</div></div></div>)}{busy && <div className="message-row"><span className="bubble-avatar">p</span><div className="bubble">Taking a moment…</div></div>}</div><div className="suggestion-row">{['I’ve had a lot on my mind', 'Help me slow down', 'I’m not sure how I feel'].map(item => <button key={item} className="suggestion-chip" onClick={() => sendMessage(item)}>{item}</button>)}</div><form className="chat-composer" onSubmit={e => { e.preventDefault(); sendMessage(); }}><textarea rows="1" value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Share what’s on your mind…" aria-label="Your message" /><button className="send-button" aria-label="Send message" disabled={busy}>↑</button><div className="composer-foot"><span>Take your time. You can pause whenever you need.</span><span>↵ to send</span></div></form></div><aside className="chat-side"><div className="side-card breathing-card"><span className="side-icon">☼</span><p className="eyebrow">A MOMENT TO PAUSE</p><h3>Try a gentle<br />breathing reset</h3><p>Let your breath find its own pace. There’s no need to force it.</p><button className="button button-outline" onClick={() => { setBreathingDone(false); setBreathing(value => !value); }}>{breathing ? 'Finish when ready' : breathingDone ? 'Begin another minute' : 'Begin a minute'} <span>→</span></button><div className={`breath-visual ${breathing ? 'running' : ''}`}><div className="breath-orb" /><span>{breathing ? 'breathe at your own pace' : breathingDone ? 'well done for pausing' : 'ready when you are'}</span></div></div><div className="side-card resource-card"><span className="resource-kicker">A TOOL FOR THIS MOMENT</span><h3>Notice · Name · Need</h3><p>Notice what’s present. Name the feeling without judging it. Ask what might help, just a little.</p><span className="resource-tag">MINDFULNESS · REFLECTION</span></div></aside></div></section>}

      {view === 'mood' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">MOOD CHECK-IN</p><h1>Meet yourself where you are.</h1><p className="subhead">No mood is wrong. This is just a moment to notice.</p></div></div><div className="mood-page-grid"><div className="panel checkin-panel"><div className="checkin-step"><span>01</span><div><h3>How does it feel right now?</h3><p>Choose the closest fit. You can change it later.</p></div></div><div className="mood-grid">{Object.entries(MOODS).map(([id, item]) => <button key={id} className={`mood-option ${selectedMood === id ? 'selected' : ''}`} onClick={() => setSelectedMood(id)}><span>{item.icon}</span><strong>{item.label}</strong><small>{['Heavy or flat', 'Worried or tense', 'Not sure yet', 'Steady or calm', 'Hopeful or good'][item.score - 1]}</small></button>)}</div><div className="checkin-step step-two"><span>02</span><div><h3>Anything you want to remember?</h3><p>Optional. Keep it simple, or leave it blank.</p></div></div><textarea className="mood-note" value={moodNote} onChange={e => setMoodNote(e.target.value)} placeholder="A word, a moment, or what’s been on your mind…" /><div className="checkin-footer"><span className="private-hint">◇ Stored in this browser only.</span><button className="button button-primary" disabled={!selectedMood} onClick={() => selectedMood && addMood(selectedMood, moodNote.trim())}>Save this check-in <span>→</span></button></div></div><aside className="panel mood-history-panel"><div className="panel-top"><div><p className="eyebrow">YOUR RECENT CHECK-INS</p><h3>A little context</h3></div></div><History entries={data.moods} limit={4} /><div className="gentle-note"><span>✦</span><p>Patterns can help us notice what we need. They don’t define who we are.</p></div></aside></div></section>}

      {view === 'insights' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">YOUR INSIGHTS</p><h1>Notice your own rhythm.</h1><p className="subhead">A gentle reflection of the check-ins you choose to save.</p></div><span className="demo-badge">YOUR DEVICE DATA</span></div><div className="insight-summary"><div className="stat-card"><span>CHECK-INS SAVED</span><strong>{data.moods.length}</strong><small>Only moments you choose to save</small></div><div className="stat-card"><span>LAST CHECK-IN</span><strong>{lastMood ? MOODS[lastMood.mood]?.label : '—'}</strong><small>{lastMood ? formatDate(lastMood.date) : 'When you’re ready'}</small></div><div className="stat-card"><span>YOUR RECENT RHYTHM</span><strong>{averageMood}</strong><small>{averageMood === '—' ? 'No data' : 'Not a clinical measure'}</small></div></div><div className="insight-grid"><article className="panel insight-chart-panel"><div className="panel-top"><div><p className="eyebrow">MOOD OVER TIME</p><h3>Your check-ins</h3></div><span className="chart-period">LAST 7 CHECK-INS</span></div><div className="large-chart"><Chart entries={data.moods} large /></div><div className="chart-legend"><span><i className="legend-dot" />Mood score</span></div></article><article className="panel themes-panel"><p className="eyebrow">A NOTE ON PATTERNS</p><h3>What we can learn</h3><p>Your reflections belong to you. As you add check-ins, this space can help you look back at what felt supportive.</p><div className="insight-empty-icon">⌁</div><small>No themes inferred. This prototype keeps your notes private and does not analyze them.</small></article></div><div className="panel recent-panel"><div className="panel-top"><div><p className="eyebrow">RECENT MOMENTS</p><h3>Your check-in history</h3></div><button className="text-link" onClick={() => go('mood')}>Add a check-in →</button></div><History entries={data.moods} /></div></section>}

      {view === 'privacy' && <section className="view active"><div className="page-heading"><div><p className="eyebrow">PRIVACY & MEMORY</p><h1>Your space, your choices.</h1><p className="subhead">See what this prototype keeps, and change it whenever you like.</p></div></div><div className="privacy-layout"><div className="panel privacy-main"><div className="privacy-intro"><span className="privacy-big-icon">◇</span><div><h3>Your data stays on this device</h3><p>Check-ins and chat history are saved in this browser’s local storage. Chat messages are sent to your local FastAPI demo service for a response; the service does not save them. Clearing browser data removes your saved history.</p></div></div><div className="settings-row"><div><strong>Personal memory</strong><p>Allow the demo to use your recent mood label in a response.</p></div><label className="switch"><input type="checkbox" checked={data.memory} onChange={e => setData(old => ({ ...old, memory: e.target.checked }))} /><span className="slider" /></label></div><div className="settings-row"><div><strong>Saved check-ins</strong><p>{data.moods.length} check-in{data.moods.length === 1 ? '' : 's'} saved in this browser.</p></div><button className="text-link" onClick={() => go('mood')}>View check-ins →</button></div><div className="settings-row"><div><strong>Conversation history</strong><p>Messages are stored in this device’s browser so you can return to them.</p></div><span className="status-pill">LOCAL ONLY</span></div><div className="privacy-actions"><button className="button button-danger-outline" onClick={deleteData}>Delete my data</button><span>Deletes saved check-ins and chat from this browser.</span></div></div><aside className="privacy-aside"><div className="panel promise-panel"><span className="promise-icon">✳</span><p className="eyebrow">A CLEAR PROMISE</p><h3>Honest about<br />what this is.</h3><ul><li><span>✓</span> Not a diagnosis or treatment</li><li><span>✓</span> Not monitored by a person</li><li><span>✓</span> Crisis detection is a basic demo rule</li><li><span>✓</span> No messages sent to contacts</li></ul></div><div className="privacy-note"><strong>Need urgent help?</strong><p>If you may be in immediate danger, contact local emergency services or someone you trust. PsycheAI cannot provide emergency response.</p></div></aside></div></section>}
      <footer className="site-footer"><span>✳</span> PsycheAI is a student project prototype for preliminary support. It is not a replacement for professional care.</footer>
    </main>
    {toast && <div className="toast show" role="status" aria-live="polite">{toast}</div>}
    {crisisOpen && <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setCrisisOpen(false)}><div className="crisis-modal" role="dialog" aria-modal="true" aria-labelledby="crisis-title"><button className="modal-close" onClick={() => setCrisisOpen(false)} aria-label="Close">×</button><div className="crisis-symbol">♡</div><p className="eyebrow">PLEASE PAUSE HERE</p><h2 id="crisis-title">You deserve real support right now.</h2><p>Your message may mean you’re going through something serious. This prototype can’t keep you safe or provide emergency help. If you may be in immediate danger, contact your local emergency service or go to a nearby emergency department.</p><div className="crisis-actions"><a className="button button-primary" href="tel:112">Call local emergency services <span>↗</span></a><button className="button button-outline" onClick={() => { setCrisisOpen(false); flash('If you can, contact someone you trust directly. No message was sent.'); }}>Reach someone I trust</button></div><p className="crisis-footnote">If you’re in India, 112 is the national emergency number. If you’re elsewhere, use your local emergency number. PsycheAI does not place calls or notify anyone for you.</p></div></div>}
  </div>;
}

