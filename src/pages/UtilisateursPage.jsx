import { useCallback, useEffect, useState } from 'react';
import { UserCog, Users, UserCheck, UserX, Building2, Plus, Search, Edit3, ShieldAlert, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { initialsOf, roleLabel } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function UtilisateursPage() {
  const { user, boutiques, notify } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [items, setItems] = useState([]);
  const [kpis, setKpis] = useState({ total: 0, actifs: 0, suspendus: 0, boutiques: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    nom: '',
    email: '',
    telephone: '',
    role: 'caissier',
    password: '',
    confirm_password: '',
    boutique_id: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/users');
      setItems(res.items || []);
      setKpis(res.kpis || { total: 0, actifs: 0, suspendus: 0, boutiques: 1 });
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = items.filter((u) =>
    [u.nom, u.email, u.telephone, u.boutique_nom].some((v) =>
      String(v || '').toLowerCase().includes(search.toLowerCase())
    )
  );

  const openCreate = () => {
    setEditing(null);
    setForm({
      nom: '',
      email: '',
      telephone: '',
      role: 'caissier',
      password: '',
      confirm_password: '',
      boutique_id: boutiques[0]?.id || '',
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      nom: u.nom,
      email: u.email,
      telephone: u.telephone || '',
      role: u.role,
      password: '',
      confirm_password: '',
      boutique_id: u.boutique_id || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if ((!editing || form.password) && form.password !== form.confirm_password) {
      return notify('Les mots de passe ne correspondent pas.', 'error');
    }
    try {
      const payload = {
        nom: form.nom,
        email: form.email,
        telephone: form.telephone,
        role: form.role,
        boutique_id: form.boutique_id ? Number(form.boutique_id) : null,
      };
      if (form.password) payload.password = form.password;

      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, { method: 'PUT', body: payload });
        notify('Utilisateur mis à jour.');
      } else {
        await apiFetch('/api/users', { method: 'POST', body: payload });
        notify('Utilisateur créé.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const toggleActive = async (u) => {
    try {
      await apiFetch(`/api/users/${u.id}`, { method: 'PUT', body: { actif: !u.actif } });
      notify(u.actif ? 'Utilisateur suspendu.' : 'Utilisateur réactivé.');
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Supprimer définitivement l'utilisateur "${u.nom}" ?`)) return;
    try {
      await apiFetch(`/api/users/${u.id}`, { method: 'DELETE' });
      notify('Utilisateur supprimé.');
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="ÉQUIPE DE L'ESPACE"
        title="Utilisateurs"
        subtitle="Gérez les accès, les rôles et les boutiques affectées."
        icon={UserCog}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Utilisateurs" value={kpis.total} icon={Users} />
        <KpiCard label="Actifs" value={kpis.actifs} icon={UserCheck} iconClass="text-emerald-600" />
        <KpiCard label="Suspendus" value={kpis.suspendus} icon={UserX} iconClass="text-amber-500" valueClass="text-amber-500" />
        <KpiCard label="Boutiques" value={kpis.boutiques} icon={Building2} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Users className="h-4 w-4 text-slate-500" />
            <span>Équipe de l'espace</span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvel utilisateur
            </button>
          )}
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
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Utilisateur</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3">Rôle</th>
                <th className="px-4 py-3">Boutique</th>
                <th className="px-4 py-3">Statut</th>
                {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-700">
                        {initialsOf(u.nom)}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{u.nom}</p>
                        <p className="text-[11px] text-slate-400">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{u.telephone || '—'}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{roleLabel(u.role)}</td>
                  <td className="px-4 py-3 text-slate-600">{u.boutique_nom || 'Toutes'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.actif ? 'actif' : 'inactif'} />
                  </td>
                  {isAdmin && (
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="rounded border border-blue-200 p-1.5 text-blue-600 hover:bg-blue-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(u)}
                          title={u.actif ? 'Suspendre' : 'Réactiver'}
                          className="rounded border border-amber-200 p-1.5 text-amber-600 hover:bg-amber-50"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                        </button>
                        {u.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            title="Supprimer"
                            className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit User Modal (matching screenshot 377) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Modifier l'utilisateur" : 'Ajouter un utilisateur'}
        icon={UserCog}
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
              form="user-form"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {editing ? 'Enregistrer' : "Créer l'utilisateur"}
            </button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSave} className="space-y-3 text-xs">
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
              <label className="mb-1 block font-semibold text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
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
              <label className="mb-1 block font-semibold text-slate-700">Rôle *</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="caissier">Caissier / Vendeur</option>
                <option value="gerant">Gérant</option>
                <option value="admin">Administrateur</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Mot de passe {editing ? '(opt.)' : '*'}
              </label>
              <input
                type="password"
                required={!editing}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Confirmer le mot de passe {editing ? '(opt.)' : '*'}
              </label>
              <input
                type="password"
                required={!editing}
                value={form.confirm_password}
                onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Boutique affectée</label>
            <select
              value={form.boutique_id}
              onChange={(e) => setForm({ ...form, boutique_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Aucune boutique</option>
              {boutiques.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nom}
                </option>
              ))}
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
