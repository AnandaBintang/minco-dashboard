export const metadata = { title: "Masuk" };

const errors: Record<string, string> = {
  failed: "Email atau password salah.",
  throttled: "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
  busy: "Server sedang sibuk. Coba lagi sebentar.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = typeof error === "string" && Object.hasOwn(errors, error) ? errors[error] : null;

  return (
    <div className="signin dots">
      <main className="card">
        <p className="wordmark">
          SUPERSTAR <span>AGENCY</span>
        </p>
        <h1>Masuk</h1>
        <p className="note">Dashboard komunitas kreator</p>
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}
        <form method="post" action="/auth/login">
          <label>
            Email <input type="email" name="email" autoComplete="username" required autoFocus />
          </label>
          <label>
            Password <input type="password" name="password" autoComplete="current-password" required />
          </label>
          <button type="submit" className="primary">Masuk</button>
        </form>
      </main>
    </div>
  );
}
