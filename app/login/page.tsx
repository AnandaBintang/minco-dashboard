import { LoginForm } from "../../components/login-form.tsx";
import { Icon } from "../../components/ui.tsx";

export const metadata = { title: "Masuk" };

const modules = [
  { icon: "plan", title: "Minco Plan", about: "Aktivitas Minco per minggu" },
  { icon: "members", title: "PAS Members", about: "Pertumbuhan dan profil anggota" },
  { icon: "chat", title: "Chatbot Analytics", about: "Percakapan kreator di WhatsApp" },
] as const;

const errors: Record<string, string> = {
  failed: "Email atau password salah.",
  throttled: "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
  busy: "Server sedang sibuk. Coba lagi sebentar.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = typeof error === "string" && Object.hasOwn(errors, error) ? errors[error] : null;

  return (
    <div className="signin">
      <aside className="dots">
        <p className="wordmark">
          SUPERSTAR <span>AGENCY</span>
        </p>
        <div>
          <p className="headline">Semua data komunitas kreator, dalam satu tempat.</p>
          <ul>
            {modules.map(({ icon, title, about }) => (
              <li key={title}>
                <Icon name={icon} />
                <span>
                  <strong>{title}</strong>
                  {about}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main>
        <div>
          <h1>Selamat datang</h1>
          <p className="note">Masuk untuk membuka dashboard.</p>
          {message && (
            <p className="error" role="alert">
              {message}
            </p>
          )}
          <LoginForm />
          <p className="note">Belum punya akun? Hubungi admin tim.</p>
        </div>
      </main>
    </div>
  );
}
