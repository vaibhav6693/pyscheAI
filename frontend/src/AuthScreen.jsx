import React, { useState } from 'react';
import { api, TOKEN_KEY } from './api.js';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST', body: JSON.stringify({ username: username.trim(), password }),
      });
      localStorage.setItem(TOKEN_KEY, result.access_token);
      onAuthenticated(result.user);
    } catch (err) { setError(err.message || 'Could not sign in. Please try again.'); }
    finally { setBusy(false); }
  }

  return <main className="auth-shell">
    <section className="auth-card">
      <div className="auth-brand"><span className="brand-mark">p</span><span>Psyche<span className="brand-light">AI</span></span></div>
      <p className="eyebrow">A LITTLE SPACE TO FEEL</p>
      <h1>{mode === 'login' ? 'Welcome back.' : 'Create your space.'}</h1>
      <p className="auth-subtitle">Sign in to keep your conversations, check-ins, and saved memories together.</p>
      <div className="auth-prototype-note"><strong>Local Phase-I prototype</strong><span>Your account and data are stored by the FastAPI service on this computer. This is not production security.</span></div>
      <form className="auth-form" onSubmit={submit}>
        <label>Username<input autoComplete="username" minLength="3" maxLength="32" pattern="[A-Za-z0-9_.-]+" value={username} onChange={e => setUsername(e.target.value)} placeholder="Choose a username" required /></label>
        <label>Password<input autoComplete={mode === 'login' ? 'current-password' : 'new-password'} type="password" minLength="8" maxLength="128" value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'} required /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} <span>→</span></button>
      </form>
      <p className="auth-switch">{mode === 'login' ? 'New here?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
      <p className="auth-footnote">PsycheAI is a first-line reflection prototype—not therapy, diagnosis, or emergency care.</p>
    </section>
    <aside className="auth-art"><span className="auth-art-star">✳</span><div className="auth-art-orb" /><div className="auth-art-leaf" /><p>Start where you are.<br />Take it one small step at a time.</p></aside>
  </main>;
}
