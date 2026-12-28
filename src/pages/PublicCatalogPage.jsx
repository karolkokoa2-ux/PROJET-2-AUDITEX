import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Store, Search, Phone, MapPin, Smartphone, MessageCircle, ArrowLeft } from 'lucide-react';
import { formatMoney } from '../lib/format.js';
import { Spinner } from '../components/UI.jsx';

export function PublicCatalogPage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('all');

  useEffect(() => {
    setLoading(true);
    setError('');
    fetch(`/api/public/${encodeURIComponent(slug || '')}/catalogue`)
      .then(async (res) => {
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || 'Boutique introuvable.');
        }
        return res.json();
      })
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <Spinner />;

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6f9] p-6 text-center">
        <Store className="h-12 w-12 text-slate-300" />
        <h1 className="mt-3 text-xl font-bold text-slate-800">{error || 'Catalogue indisponible'}</h1>
        <Link to="/login" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Retour à l'application
        </Link>
      </div>
    );
  }

  const { boutique, categories, produits } = data;
  const filtered = produits.filter((p) => {
    const matchCat = cat === 'all' || p.categorie_nom === cat;
    const matchSearch =
      !search.trim() ||
      [p.nom, p.description, p.reference, p.categorie_nom]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(search.toLowerCase()));
    return matchCat && matchSearch;
  });

  const cleanPhone = String(boutique.telephone || '').replace(/\D/g, '');
  const waNumber = cleanPhone.startsWith('228') ? cleanPhone : cleanPhone ? `228${cleanPhone}` : '';

  return (
    <div className="min-h-screen bg-[#f4f6f9]">
      {/* Storefront Header */}
      <header className="hero-banner text-white shadow-sm">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                <Store className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-200">
                  Catalogue officiel
                </p>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{boutique.nom}</h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-emerald-50">
              {boutique.adresse && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {boutique.adresse}
                </span>
              )}
              {boutique.telephone && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  {boutique.telephone}
                </span>
              )}
            </div>
          </div>
          {boutique.description && (
            <p className="mt-3 max-w-2xl text-sm text-emerald-50/90">{boutique.description}</p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Search & Category Pills */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCat('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                cat === 'all'
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Tous ({produits.length})
            </button>
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  cat === c
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un article..."
              className="w-full rounded-full border border-slate-300 bg-white py-2 pl-9 pr-4 text-xs outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
            Aucun article disponible dans le catalogue public pour cette sélection.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => {
              const img = p.image_principale === 2 && p.image_2 ? p.image_2 : p.image_1 || p.image_2;
              const orderMsg = encodeURIComponent(
                `Bonjour ${boutique.nom}, je suis intéressé par : ${p.nom} (Réf. ${p.reference}) à ${formatMoney(p.prix, 'F CFA')}.`
              );
              return (
                <article
                  key={p.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] bg-slate-100">
                    {img ? (
                      <img src={img} alt={p.nom} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Smartphone className="h-14 w-14" strokeWidth={1.2} />
                      </div>
                    )}
                    <span
                      className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        p.en_stock ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {p.en_stock ? 'En stock' : 'Rupture'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                      {p.categorie_nom || 'Article'}
                    </p>
                    <h2 className="mt-0.5 text-base font-bold text-slate-900">{p.nom}</h2>
                    {p.description && (
                      <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-500">
                        {p.description}
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <p className="text-lg font-extrabold tabular-nums text-slate-900">
                        {formatMoney(p.prix, 'F CFA')}
                      </p>
                      {waNumber && (
                        <a
                          href={`https://wa.me/${waNumber}?text=${orderMsg}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-95"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Commander
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
