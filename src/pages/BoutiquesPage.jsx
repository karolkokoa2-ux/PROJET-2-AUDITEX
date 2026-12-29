import { useCallback, useEffect, useState } from 'react';
import { Store, Plus, Search, Edit3, Save, Copy, ExternalLink, ArrowRightLeft, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function BoutiquesPage() {
  const { activeBoutique, switchBoutique, refreshBoutiques, notify } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    nom: '',
    slug: '',
    description: '',
    telephone: '',
    adresse: '',
    devise: 'XOF',
    statut: 'active',
  });

  // Replication modal state
  const [repSource, setRepSource] = useState(null);
  const [repSubmitting, setRepSubmitting] = useState(false);
  const [repForm, setRepForm] = useState({
    mode: 'new', // 'new' | 'existing'
    target_boutique_id: '',
    nom: '',
    slug: '',
    telephone: '',
    adresse: '',
    description: '',
    copy_categories: true,
    copy_unites: true,
    copy_produits: true,
    copy_images: true,
    stock_mode: 'zero', // 'zero' | 'copy'
    copy_clients: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/boutiques');
      setItems(res.items || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = items.filter((b) =>
    [b.nom, b.description, b.adresse, b.telephone].some((v) =>
      String(v || '').toLowerCase().includes(search.toLowerCase())
    )
  );

  const openCreate = () => {
    setEditing(null);
    setForm({ nom: '', slug: '', description: '', telephone: '', adresse: '', devise: 'XOF', statut: 'active' });
    setModalOpen(true);
  };

  const openEdit = (b) => {
    setEditing(b);
    setForm({
      nom: b.nom,
      slug: b.slug,
      description: b.description || '',
      telephone: b.telephone || '',
      adresse: b.adresse || '',
      devise: b.devise || 'XOF',
      statut: b.statut || 'active',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/boutiques/${editing.id}`, { method: 'PUT', body: form });
        notify('Boutique mise à jour.');
      } else {
        await apiFetch('/api/boutiques', { method: 'POST', body: form });
        notify('Nouvelle boutique créée.');
      }
      setModalOpen(false);
      await load();
      await refreshBoutiques();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openReplicate = (b) => {
    const others = items.filter((x) => x.id !== b.id);
    setRepSource(b);
    setRepForm({
      mode: 'new',
      target_boutique_id: others[0]?.id ? String(others[0].id) : '',
      nom: `${b.nom} 2`,
      slug: '',
      telephone: b.telephone || '',
      adresse: b.adresse || '',
      description: b.description || '',
      copy_categories: true,
      copy_unites: true,
      copy_produits: true,
      copy_images: true,
      stock_mode: 'zero',
      copy_clients: false,
    });
  };

  const handleReplicate = async (e) => {
    e.preventDefault();
    if (!repSource) return;
    setRepSubmitting(true);
    try {
      const res = await apiFetch(`/api/boutiques/${repSource.id}/dupliquer`, {
        method: 'POST',
        body: repForm,
      });
      const s = res.summary || {};
      const parts = [];
      if (s.categories) parts.push(`${s.categories} cat.`);
      if (s.unites) parts.push(`${s.unites} unit.`);
      if (s.produits) parts.push(`${s.produits} produit(s)`);
      if (s.images) parts.push(`${s.images} image(s)`);
      if (s.clients) parts.push(`${s.clients} client(s)`);
      if (s.skipped_produits) parts.push(`${s.skipped_produits} doublon(s) ignoré(s)`);
      notify(
        `Réplication terminée vers "${res.boutique.nom}" (${parts.join(', ') || 'aucun nouvel élément'}).`
      );
      setRepSource(null);
      await load();
      await refreshBoutiques();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRepSubmitting(false);
    }
  };

  const handleDeleteBoutique = async (b) => {
    if (!window.confirm(`Supprimer définitivement la boutique "${b.nom}" et toutes ses données (produits, ventes, caisses, clients) ?`)) return;
    try {
      await apiFetch(`/api/boutiques/${b.id}`, { method: 'DELETE' });
      notify('Boutique supprimée.');
      const remaining = items.filter((x) => x.id !== b.id);
      if (activeBoutique?.id === b.id && remaining[0]) {
        switchBoutique(remaining[0].id);
      }
      await load();
      await refreshBoutiques();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="ESPACE DE TRAVAIL"
        title="Boutiques"
        subtitle="Gérez les boutiques rattachées à votre espace."
        icon={Store}
      />

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Store className="h-4 w-4 text-slate-500" />
            <span>Liste des boutiques</span>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle boutique
          </button>
        </div>

        <div className="px-5 py-3">
          <div className="relative max-w-sm">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher dans le tableau..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Boutique</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Adresse</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                        <Store className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{b.nom}</p>
                        <p className="text-[11px] text-slate-400">{b.description || `/catalogue/${b.slug}`}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{b.telephone || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{b.adresse || '—'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={b.statut} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {activeBoutique?.id !== b.id && (
                        <button
                          type="button"
                          onClick={() => {
                            switchBoutique(b.id);
                            notify(`Boutique active : ${b.nom}`, 'info');
                          }}
                          title="Basculer vers cette boutique"
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <ArrowRightLeft className="h-3 w-3" />
                          Basculer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openReplicate(b)}
                        title="Répliquer cette boutique"
                        className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <Copy className="h-3 w-3" />
                        Répliquer
                      </button>
                      <a
                        href={`/catalogue/${b.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        title="Ouvrir la vitrine publique"
                        className="inline-flex rounded border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEdit(b)}
                        title="Modifier"
                        className="inline-flex rounded border border-blue-200 p-1.5 text-blue-600 hover:bg-blue-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBoutique(b)}
                          title="Supprimer"
                          className="inline-flex rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier la boutique' : 'Nouvelle boutique'}
        icon={Store}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg bg-slate-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="boutique-form"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" />
              Enregistrer
            </button>
          </>
        }
      >
        <form id="boutique-form" onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Nom *</label>
              <input
                type="text"
                required
                value={form.nom}
                onChange={(e) => setForm({ ...form, nom: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Slug URL publique</label>
              <input
                type="text"
                placeholder="ex: ma-boutique"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Téléphone</label>
              <input
                type="text"
                value={form.telephone}
                onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Devise</label>
              <input
                type="text"
                value={form.devise}
                onChange={(e) => setForm({ ...form, devise: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Adresse</label>
            <input
              type="text"
              value={form.adresse}
              onChange={(e) => setForm({ ...form, adresse: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          {editing && (
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Statut</label>
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          )}
        </form>
      </Modal>

      {/* Replicate Boutique Modal */}
      <Modal
        open={Boolean(repSource)}
        onClose={() => setRepSource(null)}
        title={repSource ? `Répliquer « ${repSource.nom} »` : 'Répliquer'}
        icon={Copy}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRepSource(null)}
              className="rounded-lg bg-slate-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="replicate-form"
              disabled={repSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Copy className="h-3.5 w-3.5" />
              {repSubmitting ? 'Réplication...' : 'Lancer la réplication'}
            </button>
          </>
        }
      >
        {repSource && (
          <form id="replicate-form" onSubmit={handleReplicate} className="space-y-4 text-xs">
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sky-900">
              Source : <strong>{repSource.nom}</strong>. Les ventes, caisses et historiques financiers ne sont <strong>jamais</strong> dupliqués.
            </div>

            {/* Destination choice */}
            <div>
              <p className="mb-1.5 font-semibold text-slate-700">Destination</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRepForm({ ...repForm, mode: 'new' })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    repForm.mode === 'new'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Nouvelle boutique
                </button>
                <button
                  type="button"
                  disabled={items.filter((x) => x.id !== repSource.id).length === 0}
                  onClick={() => setRepForm({ ...repForm, mode: 'existing' })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                    repForm.mode === 'existing'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Boutique existante
                </button>
              </div>
            </div>

            {repForm.mode === 'new' ? (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Nom de la boutique *</label>
                  <input
                    type="text"
                    required
                    value={repForm.nom}
                    onChange={(e) => setRepForm({ ...repForm, nom: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Slug URL (opt.)</label>
                  <input
                    type="text"
                    placeholder="Auto-généré"
                    value={repForm.slug}
                    onChange={(e) => setRepForm({ ...repForm, slug: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Téléphone</label>
                  <input
                    type="text"
                    value={repForm.telephone}
                    onChange={(e) => setRepForm({ ...repForm, telephone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Adresse</label>
                  <input
                    type="text"
                    value={repForm.adresse}
                    onChange={(e) => setRepForm({ ...repForm, adresse: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Boutique cible *</label>
                <select
                  required
                  value={repForm.target_boutique_id}
                  onChange={(e) => setRepForm({ ...repForm, target_boutique_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {items
                    .filter((x) => x.id !== repSource.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nom}
                      </option>
                    ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Les catégories, unités, références produits et clients déjà présents sont automatiquement ignorés (aucun doublon créé).
                </p>
              </div>
            )}

            {/* What to replicate */}
            <div className="space-y-2 rounded-lg border border-slate-200 p-3">
              <p className="font-semibold text-slate-700">Éléments à répliquer</p>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={repForm.copy_categories}
                  onChange={(e) => setRepForm({ ...repForm, copy_categories: e.target.checked })}
                  className="h-4 w-4 rounded text-emerald-600"
                />
                <span>Catégories</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={repForm.copy_unites}
                  onChange={(e) => setRepForm({ ...repForm, copy_unites: e.target.checked })}
                  className="h-4 w-4 rounded text-emerald-600"
                />
                <span>Unités de mesure</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={repForm.copy_produits}
                  onChange={(e) => setRepForm({ ...repForm, copy_produits: e.target.checked })}
                  className="h-4 w-4 rounded text-emerald-600"
                />
                <span className="font-medium">Produits (noms, prix, codes-barres, descriptions, visibilité)</span>
              </label>

              {repForm.copy_produits && (
                <div className="ml-6 space-y-2 rounded-md bg-slate-50 p-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Quantités de stock initiales
                    </label>
                    <select
                      value={repForm.stock_mode}
                      onChange={(e) => setRepForm({ ...repForm, stock_mode: e.target.value })}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value="zero">Mettre le stock à 0 (recommandé)</option>
                      <option value="copy">Copier les quantités actuelles</option>
                    </select>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={repForm.copy_images}
                      onChange={(e) => setRepForm({ ...repForm, copy_images: e.target.checked })}
                      className="h-4 w-4 rounded text-emerald-600"
                    />
                    <span>Copier aussi les images produits (copies indépendantes)</span>
                  </label>
                </div>
              )}

              <label className="flex cursor-pointer items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={repForm.copy_clients}
                  onChange={(e) => setRepForm({ ...repForm, copy_clients: e.target.checked })}
                  className="h-4 w-4 rounded text-emerald-600"
                />
                <span>Clients (annuaire CRM sans historique)</span>
              </label>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
