import { useCallback, useEffect, useState } from 'react';
import { Ruler, Plus, Edit3, Search, Save } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function UnitesPage() {
  const { activeBoutique, notify } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nom: '', description: '', statut: 'actif' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/unites');
      setItems(res.items || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [activeBoutique?.id, load]);

  const filtered = items.filter((u) =>
    [u.nom, u.description].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase()))
  );

  const openCreate = () => {
    setEditing(null);
    setForm({ nom: '', description: '', statut: 'actif' });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({ nom: u.nom, description: u.description || '', statut: u.statut });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/unites/${editing.id}`, { method: 'PUT', body: form });
        notify('Unité mise à jour.');
      } else {
        await apiFetch('/api/unites', { method: 'POST', body: form });
        notify('Unité créée.');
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
        eyebrow={(activeBoutique?.nom || 'BOUTIQUE').toUpperCase()}
        title="Unités de mesure"
        subtitle="Gérez les unités utilisées pour les produits de cette boutique."
        icon={Ruler}
      />

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Ruler className="h-4 w-4 text-slate-500" />
            <span>Liste des unités</span>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle unité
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
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Unité</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
                        <Ruler className="h-3.5 w-3.5" />
                      </div>
                      <span className="font-semibold text-slate-800">{u.nom}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u.description || '—'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.statut} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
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
        title={editing ? "Modifier l'unité" : 'Nouvelle unité'}
        icon={Ruler}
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
              form="unit-form"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" />
              {editing ? 'Enregistrer' : 'Créer'}
            </button>
          </>
        }
      >
        <form id="unit-form" onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Nom de l'unité *</label>
            <input
              type="text"
              required
              placeholder="Pièce, Boîte, Mètre, Lot..."
              value={form.nom}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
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
