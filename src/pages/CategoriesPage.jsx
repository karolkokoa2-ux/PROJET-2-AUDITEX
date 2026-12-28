import { useCallback, useEffect, useState } from 'react';
import { Tag, CheckCircle2, PauseCircle, Plus, Edit3, Search, Save } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function CategoriesPage() {
  const { activeBoutique, notify } = useAuth();
  const [items, setItems] = useState([]);
  const [kpis, setKpis] = useState({ total: 0, actives: 0, inactives: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nom: '', description: '', statut: 'actif' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/categories');
      setItems(res.items || []);
      setKpis(res.kpis || { total: 0, actives: 0, inactives: 0 });
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [activeBoutique?.id, load]);

  const filtered = items.filter((c) =>
    [c.nom, c.description].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase()))
  );

  const openCreate = () => {
    setEditing(null);
    setForm({ nom: '', description: '', statut: 'actif' });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({ nom: c.nom, description: c.description || '', statut: c.statut });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/categories/${editing.id}`, { method: 'PUT', body: form });
        notify('Catégorie mise à jour.');
      } else {
        await apiFetch('/api/categories', { method: 'POST', body: form });
        notify('Catégorie créée.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="CATALOGUE DE LA BOUTIQUE"
        title="Catégories"
        subtitle="Organisez vos produits par familles pour retrouver rapidement votre catalogue."
        icon={Tag}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total catégories" value={kpis.total} icon={Tag} />
        <KpiCard label="Catégories actives" value={kpis.actives} icon={CheckCircle2} iconClass="text-emerald-600" />
        <KpiCard label="Catégories inactives" value={kpis.inactives} icon={PauseCircle} iconClass="text-slate-500" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Tag className="h-4 w-4 text-slate-500" />
            <span>Liste des catégories</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une catégorie..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle catégorie
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Catégorie</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-800">{c.nom}</p>
                    <p className="text-[11px] text-slate-400">Catégorie #{c.id}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.description || '—'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.statut} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="inline-flex rounded border border-blue-200 p-1.5 text-blue-600 hover:bg-blue-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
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
        title={editing ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
        icon={Tag}
        maxWidth="max-w-md"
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
              form="cat-form"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" />
              {editing ? 'Enregistrer' : 'Créer'}
            </button>
          </>
        }
      >
        <form id="cat-form" onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Nom de la catégorie *</label>
            <input
              type="text"
              required
              value={form.nom}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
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
                <option value="actif">Actif</option>
                <option value="inactif">Inactif</option>
              </select>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
