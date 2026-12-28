import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, Lock, Mail, ArrowRight, ShieldCheck, UserCheck, CreditCard } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const { login, notify } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@auditex.tg');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [defaultBoutique, setDefaultBoutique] = useState(null);

  useEffect(() => {
    fetch('/api/public/boutiques')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items?.[0]) setDefaultBoutique(d.items[0]);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      notify(`Bienvenue, ${user.nom} !`);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (em, pw) => {
    setEmail(em);
    setPassword(pw);
    setError('');
  };

  return (
    <div className="flex min-h-screen bg-[#f4f6f9]">
      {/* Left branding panel */}
      <div className="hero-banner hidden w-[46%] flex-col justify-between p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">MaBoutique</p>
            <p className="text-xs text-emerald-100/80">Plateforme AUDITEX Multi-Boutiques</p>
          </div>
        </div>

        <div className="max-w-md space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-200">
            Gestion commerciale unifiée
          </p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Pilotez vos stocks, ventes et caisses en toute sérénité.
          </h1>
          <p className="text-sm leading-relaxed text-emerald-50/85">
            Suivi temps réel des entrées et sorties, lecteur code-barres douchette,
            encaissements multi-modes, créances clients et vitrine catalogue publique
            prête à partager sur WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
          <div>
            <p className="text-xs text-emerald-100/80">Devise</p>
            <p className="mt-0.5 text-sm font-bold">XOF / F CFA</p>
          </div>
          <div>
            <p className="text-xs text-emerald-100/80">Sécurité</p>
            <p className="mt-0.5 text-sm font-bold">RBAC & ACID</p>
          </div>
          <div>
            <p className="text-xs text-emerald-100/80">Vitrine</p>
            <p className="mt-0.5 text-sm font-bold">Catalogue web</p>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-bold text-slate-900">MaBoutique</p>
              <p className="text-xs text-slate-500">Gestion de boutique & stock</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">Connexion</h2>
            <p className="mt-1 text-sm text-slate-500">
              Accédez à votre espace de gestion commerciale.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Adresse email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="exemple@auditex.tg"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
              >
                {submitting ? 'Connexion...' : 'Se connecter'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick demo role switcher */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Accès rapide (comptes de démonstration)
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => quickFill('admin@auditex.tg', 'admin2026')}
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2.5 text-center transition hover:border-emerald-500 hover:bg-emerald-50"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span className="text-[11px] font-semibold text-slate-700">Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickFill('boris@auditex.tg', '1234')}
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2.5 text-center transition hover:border-emerald-500 hover:bg-emerald-50"
                >
                  <UserCheck className="h-4 w-4 text-sky-700" />
                  <span className="text-[11px] font-semibold text-slate-700">Gérant</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickFill('fridos@auditex.tg', '1234')}
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2.5 text-center transition hover:border-emerald-500 hover:bg-emerald-50"
                >
                  <CreditCard className="h-4 w-4 text-amber-600" />
                  <span className="text-[11px] font-semibold text-slate-700">Caissier</span>
                </button>
              </div>
              {defaultBoutique && (
                <div className="mt-4 text-center">
                  <a
                    href={`/catalogue/${defaultBoutique.slug}`}
                    className="text-xs font-medium text-emerald-700 hover:underline"
                  >
                    Voir le catalogue public {defaultBoutique.nom} →
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
