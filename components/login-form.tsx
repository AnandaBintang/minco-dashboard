"use client";

import { useState } from "react";

/** A plain form post; the script only adds show-password and a busy button. */
export function LoginForm() {
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <form method="post" action="/auth/login" onSubmit={() => setBusy(true)}>
      <label htmlFor="email">
        Email
        <input id="email" type="email" name="email" placeholder="nama@email.com" autoComplete="username" required autoFocus />
      </label>
      <div className="field">
        <label htmlFor="password">Password</label>
        <div className="password">
          <input id="password" type={shown ? "text" : "password"} name="password" placeholder="Masukkan password" autoComplete="current-password" required />
          <button type="button" aria-controls="password" aria-pressed={shown} onClick={() => setShown(!shown)}>
            {shown ? "Sembunyikan" : "Lihat"}
          </button>
        </div>
      </div>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? "Memproses…" : "Masuk"}
      </button>
    </form>
  );
}
