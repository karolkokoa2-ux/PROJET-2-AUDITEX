import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  FileText,
  TrendingUp,
  Clock,
  Plus,
  Search,
  Eye,
  Edit3,
  Save,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  Trophy,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { formatDateFr, formatMoney, initialsOf } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function ClientsPage() {
  const { user, activeBoutique, notify } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [items, setItems] = useState([]);
  const [kpis, setKpis] = useState({ clients: 0, commandes: 0, chiffre_affaires: 0, reste_a_encaisser: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' | 'asc' | 'none'

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nom: '', telephone: '', adresse: '' });
  const [detailData, setDetailData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/clients');
      setItems(res.items || []);
      setKpis(res.kpis || { clients: 0, commandes: 0, chiffre_affaires: 0, reste_a_encaisser: 0 });
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [activeBoutique?.id, load]);

  const rankedClients = useMemo(() => {
    const q = search.toLowerCase();
    const base = items.filter((c) =>
      [c.nom, c.telephone, c.adresse].some((v) => String(v || '').toLowerCase().includes(q))
    );

    // Compute true rank by chiffre_affaires descending (ties keep stable order by nb_commandes desc)
    const sortedForRank = [...items].sort(
      (a, b) =>
        b.chiffre_affaires - a.chiffre_affaires ||
        b.nb_commandes - a.nb_commandes ||
        a.id - b.id
    );
    const rankMap = new Map();
    sortedForRank.forEach((c, idx) => rankMap.set(c.id, idx + 1));

    const enriched = base.map((c) => ({ ...c, rang: rankMap.get(c.id) || 0 }));

    if (sortOrder === 'desc') {
      return enriched.sort(
        (a, b) =>
          b.chiffre_affaires - a.chiffre_affaires ||
          b.nb_commandes - a.nb_commandes ||
          a.id - b.id
      );
    }
    if (sortOrder === 'asc') {
      return enriched.sort(
        (a, b) =>
          a.chiffre_affaires - b.chiffre_affaires ||
          a.nb_commandes - b.nb_commandes ||
          a.id - b.id
      );
    }
    return enriched;
  }, [items, search, sortOrder]);

  const toggleSortOrder = () => {
    setSortOrder((curr) => (curr === 'desc' ? 'asc' : 'desc'));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ nom: '', telephone: '', adresse: '' });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({ nom: c.nom, telephone: c.telephone || '', adresse: c.adresse || '' });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/clients/${editing.id}`, { method: 'PUT', body: form });
        notify('Client mis à jour.');
      } else {
        await apiFetch('/api/clients', { method: 'POST', body: form });
        notify('Client créé.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await apiFetch(`/api/clients/${id}`);
      setDetailData(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="RELATION CLIENT"
        title="Clients"
        subtitle="Retrouvez les clients de votre boutique et consultez leur historique de commandes."
        icon={Users}
      />

      {isAdmin && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label="Clients" value={kpis.clients} icon={Users} />
          <KpiCard label="Commandes" value={kpis.commandes} icon={FileText} />
          <KpiCard label="Chiffre d'affaires" value={formatMoney(kpis.chiffre_affaires, '')} icon={TrendingUp} />
          <KpiCard label="Reste à encaisser" value={formatMoney(kpis.reste_a_encaisser, '')} icon={Clock} iconClass="text-emerald-700" />
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Users className="h-4 w-4 text-slate-500" />
            <span>Liste des clients</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un client..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={toggleSortOrder}
              title="Trier les meilleurs clients par chiffre d'affaires"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
            >
              <Trophy className="h-3.5 w-3.5" />
              {sortOrder === 'desc' ? (
                <>
                  Meilleurs (décroissant)
                  <ArrowDown className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Classement (croissant)
                  <ArrowUp className="h-3.5 w-3.5" />
                </>
              )}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouveau client
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="w-16 px-4 py-3 text-center">Rang</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Adresse</th>
                <th className="px-4 py-3 text-center">Cmd</th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={toggleSortOrder}
                    className="inline-flex items-center gap-1 uppercase hover:text-emerald-700"
                  >
                    CA généré
                    {sortOrder === 'desc' ? (
                      <ArrowDown className="h-3 w-3 text-emerald-700" />
                    ) : sortOrder === 'asc' ? (
                      <ArrowUp className="h-3 w-3 text-emerald-700" />
                    ) : (
                      <ArrowUpDown className="h-3 w-3" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Reste dû</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankedClients.map((c) => {
                const rankStyle =
                  c.rang === 1
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : c.rang === 2
                      ? 'bg-slate-200 text-slate-800 border-slate-300'
                      : c.rang === 3
                        ? 'bg-orange-100 text-orange-800 border-orange-300'
                        : 'bg-slate-50 text-slate-500 border-slate-200';
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex h-6 min-w-[28px] items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums ${rankStyle}`}
                      >
                        #{c.rang}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-700">
                          {initialsOf(c.nom)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{c.nom}</p>
                          <p className="text-[11px] text-slate-400">Client #{c.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{c.telephone || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{c.adresse || 'Non renseignée'}</td>
                    <td className="px-4 py-3 text-center font-medium tabular-nums text-slate-700">
                      {c.nb_commandes}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                      {formatMoney(c.chiffre_affaires)}
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold tabular-nums ${c.reste_a_encaisser > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                      {c.reste_a_encaisser > 0 ? formatMoney(c.reste_a_encaisser) : '0 F'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(c.id)}
                          className="rounded border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="rounded border border-blue-200 p-1.5 text-blue-600 hover:bg-blue-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Client Modal (matching screenshot 375) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier le client' : 'Nouveau client'}
        icon={Users}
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
              form="client-form"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" />
              Enregistrer
            </button>
          </>
        }
      >
        <form id="client-form" onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Nom *</label>
            <input
              type="text"
              required
              value={form.nom}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Téléphone *</label>
            <input
              type="text"
              required
              value={form.telephone}
              onChange={(e) => setForm({ ...form, telephone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Adresse</label>
            <textarea
              rows={3}
              value={form.adresse}
              onChange={(e) => setForm({ ...form, adresse: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>
        </form>
      </Modal>

      {/* Client History Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData ? `Historique — ${detailData.client.nom}` : ''}
        icon={Users}
        maxWidth="max-w-xl"
      >
        {detailData && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-3">
              <p><strong>Téléphone :</strong> {detailData.client.telephone || '—'}</p>
              <p><strong>Adresse :</strong> {detailData.client.adresse || 'Non renseignée'}</p>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Référence</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 text-right">Reste</th>
                    <th className="px-3 py-2">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailData.ventes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                        Aucune commande pour ce client.
                      </td>
                    </tr>
                  ) : (
                    detailData.ventes.map((v) => (
                      <tr key={v.id}>
                        <td className="px-3 py-2 font-medium">{v.reference}</td>
                        <td className="px-3 py-2 text-slate-500">{formatDateFr(v.created_at)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(v.total_net)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-rose-600">
                          {formatMoney(v.reste)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={v.statut} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
