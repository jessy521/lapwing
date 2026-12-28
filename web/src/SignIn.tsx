import { type FormEvent, useState } from 'react'
import { InstallHint } from './InstallHint'
import { login, register } from './api'

export default function SignIn({ pairing }: { pairing: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await (creating ? register : login)(email, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="welcome">
      <div className="welcome-intro">
        <div className="welcome-brand">
          <img src={`${import.meta.env.BASE_URL}lapwing-192.png`} alt="" width="44" height="44" />
          Lapwing
        </div>
        <h1>{pairing ? 'Sign in to pair this browser' : creating ? 'Create your account' : 'Your computers, in this browser'}</h1>
        <p>
          {pairing
            ? 'Use the Lapwing account your computer is on, or create one if this is your first computer.'
            : 'Sign in on any phone, tablet or computer to see and control your own Mac or PC. Everything between them is end-to-end encrypted.'}
        </p>
        {!pairing && <InstallHint />}
      </div>
      <div className="welcome-form">
        <form className="card" onSubmit={submit}>
          <label>
            Email
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={creating ? 'new-password' : 'current-password'}
              required
              minLength={creating ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {creating && <span>At least 8 characters.</span>}
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="welcome-switch">
          {creating ? 'Already have an account?' : 'New to Lapwing?'}{' '}
          <button
            className="link"
            onClick={() => {
              setCreating(!creating)
              setError('')
            }}
          >
            {creating ? 'Sign in' : 'Create an account'}
          </button>
        </p>
        <p className="welcome-links">
          <a href="/">What is Lapwing?</a>
          <a href="/privacy">Privacy</a>
        </p>
      </div>
    </main>
  )
}
