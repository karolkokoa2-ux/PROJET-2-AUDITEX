import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Package,
  Layers,
  AlertTriangle,
  XCircle,
  Wallet,
  Coins,
  TrendingUp,
  Search,
  FileSpreadsheet,
  Plus,
  ArrowDown,
  ArrowUp,
  Edit3,
  Printer,
  Ban,
  Eye,
  Smartphone,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../lib/api.js';
import { formatMoney, formatNumber } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { FinanceKpiCard, HeroBanner, KpiCard, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

const emptyForm = {
  nom: '',
  code_barres: '',
  categorie_id: '',
  unite_id: '',
  description: '',
  visible_public: false,
  prix_public: '',
  image_principale: 1,
  stock_actuel: 0,
  prix_achat: '',
  prix_vente: '',
  stock_min: '',
  emplacement: '',
};

export function ProduitsPage() {
  const { user, activeBoutique, notify } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [items, setItems] = useState([]);
  const [kpis, setKpis] = useState(null);
  const [nextRef, setNextRef] = useState('PROD-001-1');
  const [categories, setCategories] = useState([]);
  const [unites, setUnites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [img1File, setImg1File] = useState(null);
  const [img2File, setImg2File] = useState(null);
  const [saving, setSaving] = useState(false);

  const [mvtOpen, setMvtOpen] = useState(false);
  const [mvtType, setMvtType] = useState('entree');
  const [mvtForm, setMvtForm] = useState({ produit_id: '', quantite: 1, motif: '', prix_achat: '', prix_vente: '' });

  const [printProduct, setPrintProduct] = useState(null);
  const [hoverImg, setHoverImg] = useState(null); // { src, nom, x, y }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, unitRes] = await Promise.all([
        apiFetch('/api/produits'),
        apiFetch('/api/categories'),
        apiFetch('/api/unites'),
      ]);
      setItems(prodRes.items || []);
      setKpis(prodRes.kpis || null);
      setNextRef(prodRes.next_reference || 'PROD-001-1');
      setCategories((catRes.items || []).filter((c) => c.statut === 'actif'));
      setUnites((unitRes.items || []).filter((u) => u.statut === 'actif'));
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [activeBoutique?.id, loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((p) =>
      [p.nom, p.reference, p.code_barres, p.categorie_nom, p.emplacement]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [items, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      categorie_id: categories[0]?.id || '',
      unite_id: unites[0]?.id || '',
    });
    setImg1File(null);
    setImg2File(null);
    setFormOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      nom: p.nom,
      code_barres: p.code_barres || '',
      categorie_id: p.categorie_id,
      unite_id: p.unite_id,
      description: p.description || '',
      visible_public: p.visible_public,
      prix_public: p.prix_public ?? '',
      image_principale: p.image_principale || 1,
      stock_actuel: p.stock_actuel,
      prix_achat: p.prix_achat ?? '',
      prix_vente: p.prix_vente ?? '',
      stock_min: p.stock_min ?? 0,
      emplacement: p.emplacement || '',
    });
    setImg1File(null);
    setImg2File(null);
    setFormOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('nom', form.nom);
      fd.append('code_barres', form.code_barres);
      fd.append('categorie_id', String(form.categorie_id));
      fd.append('unite_id', String(form.unite_id));
      fd.append('description', form.description);
      fd.append('visible_public', form.visible_public ? '1' : '0');
      fd.append('prix_public', form.prix_public === '' ? '' : String(form.prix_public));
      fd.append('image_principale', String(form.image_principale));
      fd.append('stock_min', String(form.stock_min || 0));
      fd.append('prix_achat', String(form.prix_achat || 0));
      fd.append('prix_vente', String(form.prix_vente || 0));
      fd.append('emplacement', form.emplacement);
      if (!editing) fd.append('stock_actuel', String(form.stock_actuel || 0));
      if (img1File) fd.append('image_1', img1File);
      if (img2File) fd.append('image_2', img2File);

      if (editing) {
        await apiFetch(`/api/produits/${editing.id}`, { method: 'PUT', body: fd });
        notify('Produit mis à jour.');
      } else {
        await apiFetch('/api/produits', { method: 'POST', body: fd });
        notify('Produit créé avec succès.');
      }
      setFormOpen(false);
      await loadAll();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openMovement = (type) => {
    setMvtType(type);
    setMvtForm({
      produit_id: items[0]?.id || '',
      quantite: 1,
      motif: '',
      prix_achat: '',
      prix_vente: '',
    });
    setMvtOpen(true);
  };

  const handleSaveMovement = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/produits/mouvement', {
        method: 'POST',
        body: { ...mvtForm, type: mvtType, quantite: Number(mvtForm.quantite) },
      });
      notify(mvtType === 'entree' ? 'Entrée de stock enregistrée.' : 'Sortie de stock enregistrée.');
      setMvtOpen(false);
      await loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDisable = async (p) => {
    if (!window.confirm(`Désactiver le produit "${p.nom}" ?`)) return;
    try {
      await apiFetch(`/api/produits/${p.id}`, {
        method: 'PUT',
        body: { actif: false },
      });
      notify('Produit désactivé.');
      await loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const primaryImage = (p) => {
    if (p.image_principale === 2 && p.image_2) return p.image_2;
    return p.image_1 || p.image_2 || null;
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="GESTION DE L'INVENTAIRE"
        title="Stock & produits"
        subtitle="Suivez vos références, vos niveaux de stock et vos prix."
        icon={Boxes}
      />

      {/* Row 1 KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Produits" value={kpis?.total_produits ?? 0} icon={Package} iconClass="text-emerald-700" />
        <KpiCard label="Quantité totale" value={formatNumber(kpis?.quantite_totale ?? 0)} icon={Layers} iconClass="text-emerald-700" />
        <KpiCard
          label="Stock faible"
          value={kpis?.stock_faible ?? 0}
          icon={AlertTriangle}
          iconClass="text-amber-500"
          valueClass="text-amber-500"
        />
        <KpiCard
          label="Ruptures"
          value={kpis?.ruptures ?? 0}
          icon={XCircle}
          iconClass="text-rose-600"
          valueClass="text-rose-600"
        />
      </div>

      {/* Row 2 Financial KPIs (Admin only, matching screenshot 366 vs 388) */}
      {isAdmin && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FinanceKpiCard
            label="Nombre de produits"
            value={formatNumber(kpis?.quantite_totale ?? 0)}
            icon={Package}
            boxClass="bg-emerald-50"
            iconClass="text-emerald-700"
          />
          <FinanceKpiCard
            label="Valeur achat"
            value={formatMoney(kpis?.valeur_achat ?? 0, 'XOF')}
            icon={Wallet}
            boxClass="bg-sky-50"
            iconClass="text-sky-600"
          />
          <FinanceKpiCard
            label="Valeur vente"
            value={formatMoney(kpis?.valeur_vente ?? 0, 'XOF')}
            icon={Coins}
            boxClass="bg-amber-50"
            iconClass="text-amber-600"
          />
          <FinanceKpiCard
            label="Bénéfice potentiel"
            value={formatMoney(kpis?.benefice_potentiel ?? 0, 'XOF')}
            icon={TrendingUp}
            boxClass="bg-teal-50"
            iconClass="text-teal-600"
          />
        </div>
      )}

      {/* Main Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Boxes className="h-4 w-4 text-slate-600" />
            <span>Stock & Produits</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Rechercher un produit..."
                className="w-48 rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
              />
            </div>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    apiDownload('/api/produits/export/excel', 'stock-produits.xlsx').catch((e) =>
                      notify(e.message, 'error')
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Exporter Excel
                </button>
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nouveau produit
                </button>
                <button
                  type="button"
                  onClick={() => openMovement('entree')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  Entrée stock
                </button>
                <button
                  type="button"
                  onClick={() => openMovement('sortie')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  Sortie stock
                </button>
              </>
            )}
          </div>
        </div>

        {/* Entries control */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Afficher</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-slate-300 px-2 py-1 text-xs outline-none"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span>éléments</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700">
              <tr>
                <th className="px-5 py-3">Produit</th>
                <th className="px-4 py-3">Référence</th>
                <th className="px-4 py-3">Catégorie</th>
                <th className="px-4 py-3">Stock</th>
                {isAdmin && <th className="px-4 py-3 text-right">Prix Achat</th>}
                <th className="px-4 py-3 text-right">Prix Vente</th>
                <th className="px-4 py-3 text-right">Prix public</th>
                <th className="px-4 py-3">Statut</th>
                {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 9 : 7} className="px-5 py-10 text-center text-slate-400">
                    Aucun produit trouvé.
                  </td>
                </tr>
              ) : (
                paginated.map((p) => {
                  const img = primaryImage(p);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          {img ? (
                            <img
                              src={img}
                              alt={p.nom}
                              onMouseEnter={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setHoverImg({ src: img, nom: p.nom, x: rect.right + 12, y: rect.top });
                              }}
                              onMouseMove={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setHoverImg({ src: img, nom: p.nom, x: rect.right + 12, y: rect.top });
                              }}
                              onMouseLeave={() => setHoverImg(null)}
                              className="h-9 w-9 cursor-zoom-in rounded-md border border-slate-200 object-cover transition-transform hover:scale-110"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-400">
                              <Smartphone className="h-4 w-4" />
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-800">{p.nom}</span>
                            {p.visible_public && (
                              <span
                                title="Visible sur le catalogue public"
                                className="inline-flex h-5 w-5 items-center justify-center rounded bg-sky-100 text-sky-600"
                              >
                                <Eye className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-600">{p.reference}</td>
                      <td className="px-4 py-3 text-slate-600">{p.categorie_nom}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold tabular-nums text-slate-800">{p.stock_actuel}</p>
                        <p className="text-[10px] text-slate-400">min. {p.stock_min}</p>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-700">
                          {formatMoney(p.prix_achat, '')}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-800">
                        {formatMoney(p.prix_vente, '')}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                        {p.prix_public ? formatMoney(p.prix_public, '') : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.statut} />
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              title="Modifier"
                              className="rounded border border-slate-300 p-1.5 text-slate-600 transition hover:border-blue-500 hover:bg-blue-50 hover:text-blue-600"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintProduct(p)}
                              title="Imprimer étiquette"
                              className="rounded border border-slate-300 p-1.5 text-slate-600 transition hover:bg-slate-100"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDisable(p)}
                              title="Désactiver"
                              className="rounded border border-rose-200 p-1.5 text-rose-600 transition hover:bg-rose-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
          <span>
            Affichage de {filtered.length === 0 ? 0 : (page - 1) * pageSize + 1} à{' '}
            {Math.min(page * pageSize, filtered.length)} sur {filtered.length} éléments
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40"
            >
              Précédent
            </button>
            <span className="rounded bg-blue-600 px-2.5 py-1 font-semibold text-white">
              {page}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40"
            >
              Suivant
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Product Modal (exact match to screenshot 365) */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Modifier — ${editing.nom}` : 'Nouveau produit'}
        icon={Package}
        maxWidth="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg bg-slate-500 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-600"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="product-form"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Enregistrement...' : editing ? 'Enregistrer' : 'Créer le produit'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSaveProduct} className="space-y-4 text-xs">
          <p className="border-b border-slate-100 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Informations du produit
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block font-semibold text-slate-700">Nom du produit *</label>
              <input
                type="text"
                required
                value={form.nom}
                onChange={(e) => setForm({ ...form, nom: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block font-semibold text-slate-700">Référence (auto)</label>
              <input
                type="text"
                disabled
                value={editing ? editing.reference : nextRef}
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-slate-500"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block font-semibold text-slate-700">Code-barres</label>
              <input
                type="text"
                value={form.code_barres}
                onChange={(e) => setForm({ ...form, code_barres: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Catégorie *</label>
              <select
                required
                value={form.categorie_id}
                onChange={(e) => setForm({ ...form, categorie_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              >
                <option value="">Sélectionner</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Unité *</label>
              <select
                required
                value={form.unite_id}
                onChange={(e) => setForm({ ...form, unite_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              >
                <option value="">Sélectionner</option>
                {unites.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.visible_public}
                onChange={(e) => setForm({ ...form, visible_public: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Visible sur le catalogue public
            </label>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Prix public (F CFA)</label>
              <input
                type="number"
                min="0"
                placeholder="Facultatif"
                value={form.prix_public}
                onChange={(e) => setForm({ ...form, prix_public: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Product Images */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Images du produit (2 maximum)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <label className="mb-1 block font-semibold text-slate-700">Image 1</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setImg1File(e.target.files?.[0] || null)}
                  className="block w-full text-[11px] text-slate-600 file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:font-semibold"
                />
                <label className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                  <input
                    type="radio"
                    name="image_principale"
                    checked={Number(form.image_principale) === 1}
                    onChange={() => setForm({ ...form, image_principale: 1 })}
                  />
                  Image principale
                </label>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <label className="mb-1 block font-semibold text-slate-700">Image 2</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setImg2File(e.target.files?.[0] || null)}
                  className="block w-full text-[11px] text-slate-600 file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:font-semibold"
                />
                <label className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                  <input
                    type="radio"
                    name="image_principale"
                    checked={Number(form.image_principale) === 2}
                    onChange={() => setForm({ ...form, image_principale: 2 })}
                  />
                  Image principale
                </label>
              </div>
            </div>
          </div>

          <p className="border-b border-slate-100 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {editing ? 'Prix & seuils' : 'Stock initial'}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {!editing && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Quantité *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.stock_actuel}
                  onChange={(e) => setForm({ ...form, stock_actuel: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Prix d'achat *</label>
              <input
                type="number"
                min="0"
                required
                value={form.prix_achat}
                onChange={(e) => setForm({ ...form, prix_achat: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Prix de vente *</label>
              <input
                type="number"
                min="0"
                required
                value={form.prix_vente}
                onChange={(e) => setForm({ ...form, prix_vente: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Stock minimum</label>
              <input
                type="number"
                min="0"
                value={form.stock_min}
                onChange={(e) => setForm({ ...form, stock_min: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Emplacement</label>
              <input
                type="text"
                placeholder="Rayon, étagère..."
                value={form.emplacement}
                onChange={(e) => setForm({ ...form, emplacement: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Stock Entry / Exit Modal */}
      <Modal
        open={mvtOpen}
        onClose={() => setMvtOpen(false)}
        title={mvtType === 'entree' ? 'Entrée de stock' : 'Sortie de stock'}
        icon={mvtType === 'entree' ? ArrowDown : ArrowUp}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setMvtOpen(false)}
              className="rounded-lg bg-slate-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="mvt-form"
              className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                mvtType === 'entree' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              Valider le mouvement
            </button>
          </>
        }
      >
        <form id="mvt-form" onSubmit={handleSaveMovement} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Produit *</label>
            <select
              required
              value={mvtForm.produit_id}
              onChange={(e) => setMvtForm({ ...mvtForm, produit_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              {items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom} ({p.reference}) — Stock : {p.stock_actuel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Quantité *</label>
            <input
              type="number"
              min="1"
              required
              value={mvtForm.quantite}
              onChange={(e) => setMvtForm({ ...mvtForm, quantite: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          {mvtType === 'entree' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nouveau prix d'achat (opt.)</label>
                <input
                  type="number"
                  min="0"
                  value={mvtForm.prix_achat}
                  onChange={(e) => setMvtForm({ ...mvtForm, prix_achat: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nouveau prix de vente (opt.)</label>
                <input
                  type="number"
                  min="0"
                  value={mvtForm.prix_vente}
                  onChange={(e) => setMvtForm({ ...mvtForm, prix_vente: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
          )}
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Motif</label>
            <input
              type="text"
              placeholder={mvtType === 'entree' ? 'Réapprovisionnement fournisseur...' : 'Perte, casse, ajustement...'}
              value={mvtForm.motif}
              onChange={(e) => setMvtForm({ ...mvtForm, motif: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </form>
      </Modal>

      {/* Print product label modal */}
      <Modal
        open={Boolean(printProduct)}
        onClose={() => setPrintProduct(null)}
        title="Étiquette / Fiche produit"
        icon={Printer}
        maxWidth="max-w-sm"
        footer={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimer
          </button>
        }
      >
        {printProduct && (
          <div className="rounded-lg border-2 border-dashed border-slate-300 p-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {activeBoutique?.nom}
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900">{printProduct.nom}</p>
            <p className="text-xs text-slate-500">{printProduct.reference}</p>
            <p className="mt-3 text-2xl font-extrabold text-emerald-700">
              {formatMoney(printProduct.prix_vente, 'F CFA')}
            </p>
            <div className="mx-auto mt-3 flex h-10 max-w-[180px] items-center justify-center gap-0.5 border border-slate-200 px-2">
              {Array.from({ length: 24 }).map((_, i) => (
                <div
                  key={i}
                  className="h-7 bg-slate-900"
                  style={{ width: i % 3 === 0 ? 3 : 1 }}
                />
              ))}
            </div>
            <p className="mt-1 font-mono text-[10px] text-slate-600">
              {printProduct.code_barres || printProduct.reference}
            </p>
          </div>
        )}
      </Modal>

      {/* Hover image zoom preview */}
      {hoverImg && (
        <div
          className="pointer-events-none fixed z-50 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl"
          style={{
            left: Math.min(hoverImg.x, window.innerWidth - 220),
            top: Math.max(12, Math.min(hoverImg.y - 40, window.innerHeight - 230)),
          }}
        >
          <img
            src={hoverImg.src}
            alt={hoverImg.nom}
            className="h-48 w-48 rounded-lg object-cover"
          />
          <p className="mt-1 max-w-[192px] truncate px-1 text-center text-[11px] font-semibold text-slate-700">
            {hoverImg.nom}
          </p>
        </div>
      )}
    </div>
  );
}
