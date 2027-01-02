import { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  Users,
  Home,
  Receipt,
  Plus,
  Filter,
  FileSpreadsheet,
  Search,
  Edit3,
  Trash2,
  Save,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../lib/api.js';
import { formatDateFr, formatMoney, monthBoundsIso, todayIso } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Modal, Spinner } from '../components/UI.jsx';

const CATEGORIES = [
  'Salaires',
  'Loyer',
  'Électricité / Eau',
  'Dépenses courantes',
  'Transport / Livraison',
  'Autre',
];

export function DepensesPage() {
  const { activeBoutique, notify } = useAuth();
  const initial = monthBoundsIso();
  const [du, setDu] = useState(initial.du);
  const [au, setAu] = useState(initial.au);
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [kpis, setKpis] = useState({ total_depenses: 0, salaires: 0, loyer_factures: 0, courantes: 0 });
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    categorie: 'Salaires',
    libelle: '',
    montant: '',
    date_depense: todayIso(),
    description: '',
  });

  const load = useCallback(
    async (d1 = du, d2 = au, cat = catFilter) => {
      setLoading(true);
      try {
        const res = await apiFetch(
          `/api/depenses?du=${encodeURIComponent(d1)}&au=${encodeURIComponent(d2)}&categorie=${encodeURIComponent(cat)}`
        );
        setItems(res.items || []);
        setKpis(res.kpis || { total_depenses: 0, salaires: 0, loyer_factures: 0, courantes: 0 });
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [du, au, catFilter, notify]
  );

  useEffect(() => {
    load(du, au, catFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoutique?.id]);

  const handleThisMonth = () => {
    const m = monthBoundsIso();
    setDu(m.du);
    setAu(m.au);
    load(m.du, m.au, catFilter);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      categorie: 'Salaires',
      libelle: '',
      montant: '',
      date_depense: todayIso(),
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (d) => {
    setEditing(d);
    setForm({
      categorie: d.categorie,
      libelle: d.libelle,
      montant: String(d.montant),
      date_depense: d.date_depense,
      description: d.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, montant: Number(form.montant) };
      if (editing) {
        await apiFetch(`/api/depenses/${editing.id}`, { method: 'PUT', body: payload });
        notify('Dépense mise à jour.');
      } else {
        await apiFetch('/api/depenses', { method: 'POST', body: payload });
        notify('Dépense enregistrée. Bénéfice recalculé automatiquement.');
      }
      setModalOpen(false);
      await load(du, au, catFilter);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (d) => {
    if (!window.confirm(`Supprimer la dépense "${d.libelle}" ?`)) return;
    try {
      await apiFetch(`/api/depenses/${d.id}`, { method: 'DELETE' });
      notify('Dépense supprimée.');
      await load(du, au, catFilter);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const filtered = items.filter((d) =>
    [d.libelle, d.categorie, d.description].some((v) =>
      String(v || '').toLowerCase().includes(search.toLowerCase())
    )
  );

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="GESTION DES CHARGES"
        title="Dépenses"
        subtitle="Enregistrez les salaires, loyers, factures d'électricité et charges courantes. Les bénéfices sont recalculés automatiquement."
        icon={Wallet}
      />

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[150px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Du</label>
            <input
              type="date"
              value={du}
              onChange={(e) => setDu(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>
          <div className="min-w-[150px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Au</label>
            <input
              type="date"
              value={au}
              onChange={(e) => setAu(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>
          <div className="min-w-[170px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Catégorie</label>
            <select
              value={catFilter}
              onChange={(e) => {
                setCatFilter(e.target.value);
                load(du, au, e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            >
              <option value="all">Toutes les catégories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => load(du, au, catFilter)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Filter className="h-3.5 w-3.5" />
            Charger
          </button>
          <button
            type="button"
            onClick={handleThisMonth}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Mois en cours
          </button>
          <button
            type="button"
            onClick={() =>
              apiDownload(
                `/api/depenses/export?du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`,
                'depenses.xlsx'
              ).catch((e) => notify(e.message, 'error'))
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Exporter Excel
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Total dépenses"
          value={formatMoney(kpis.total_depenses)}
          icon={Wallet}
          iconClass="text-rose-600"
          valueClass="text-rose-600"
        />
        <KpiCard label="Salaires" value={formatMoney(kpis.salaires)} icon={Users} iconClass="text-sky-600" />
        <KpiCard label="Loyer & Factures" value={formatMoney(kpis.loyer_factures)} icon={Home} iconClass="text-amber-600" />
        <KpiCard label="Dépenses courantes" value={formatMoney(kpis.courantes)} icon={Receipt} iconClass="text-slate-700" />
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Wallet className="h-4 w-4 text-slate-500" />
            <span>Liste des dépenses</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle dépense
            </button>
          </div>
        </div>

        {loading ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Catégorie</th>
                  <th className="px-4 py-3">Libellé</th>
                  <th className="px-4 py-3 text-right">Montant</th>
                  <th className="px-4 py-3">Enregistré par</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                      Aucune dépense enregistrée sur cette période.
                    </td>
                  </tr>
                ) : (
                  filtered.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 text-slate-600">{formatDateFr(d.date_depense)}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {d.categorie}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{d.libelle}</p>
                        {d.description && <p className="text-[11px] text-slate-400">{d.description}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-rose-600">
                        {formatMoney(d.montant)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{d.user_nom || '—'}</td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(d)}
                            className="rounded border border-blue-200 p-1.5 text-blue-600 hover:bg-blue-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier la dépense' : 'Nouvelle dépense'}
        icon={Wallet}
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
              form="depense-form"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" />
              Enregistrer
            </button>
          </>
        }
      >
        <form id="depense-form" onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Catégorie *</label>
              <select
                value={form.categorie}
                onChange={(e) => setForm({ ...form, categorie: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Date *</label>
              <input
                type="date"
                required
                value={form.date_depense}
                onChange={(e) => setForm({ ...form, date_depense: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Libellé *</label>
            <input
              type="text"
              required
              placeholder="Ex: Salaire vendeur, Loyer boutique, Facture CEET..."
              value={form.libelle}
              onChange={(e) => setForm({ ...form, libelle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Montant (F CFA) *</label>
            <input
              type="number"
              min="1"
              required
              value={form.montant}
              onChange={(e) => setForm({ ...form, montant: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Description / Note</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
