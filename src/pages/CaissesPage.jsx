import { useCallback, useEffect, useState } from 'react';
import { CreditCard, LockOpen, Lock, Plus, Search, Eye, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { formatDateFr, formatMoney, paymentModeLabel } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function CaissesPage() {
  const { user, activeBoutique, notify } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [items, setItems] = useState([]);
  const [kpis, setKpis] = useState({ total: 0, ouvertes: 0, cloturees: 0 });
  const [autoName, setAutoName] = useState('Caisse');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [openModal, setOpenModal] = useState(false);
  const [soldeInitial, setSoldeInitial] = useState(0);
  const [description, setDescription] = useState('');
  const [detailData, setDetailData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/caisses');
      setItems(res.items || []);
      setKpis(res.kpis || { total: 0, ouvertes: 0, cloturees: 0 });
      setAutoName(res.auto_name || 'Caisse');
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
    [c.nom, c.description, c.responsable_nom].some((v) =>
      String(v || '').toLowerCase().includes(search.toLowerCase())
    )
  );

  const handleOpenCaisse = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/caisses/ouvrir', {
        method: 'POST',
        body: { solde_initial: Number(soldeInitial || 0), description },
      });
      notify('Nouvelle caisse ouverte.');
      setOpenModal(false);
      setSoldeInitial(0);
      setDescription('');
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await apiFetch(`/api/caisses/${id}`);
      setDetailData(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleCloseCaisse = async (id) => {
    if (!window.confirm('Clôturer définitivement cette caisse ?')) return;
    try {
      await apiFetch(`/api/caisses/${id}/cloturer`, { method: 'POST' });
      notify('Caisse clôturée avec succès.');
      setDetailData(null);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeletePayment = async (paiementId) => {
    if (!detailData || !window.confirm('Supprimer cet encaissement ?')) return;
    try {
      await apiFetch(`/api/paiements/${paiementId}`, { method: 'DELETE' });
      notify('Encaissement supprimé.');
      await openDetail(detailData.caisse.id);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="TRÉSORERIE DE LA BOUTIQUE"
        title="Caisses"
        subtitle="Suivez les ouvertures, les soldes et l'activité de vos caisses."
        icon={CreditCard}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total caisses" value={kpis.total} icon={CreditCard} />
        <KpiCard label="Caisses ouvertes" value={kpis.ouvertes} icon={LockOpen} iconClass="text-emerald-600" valueClass="text-emerald-600" />
        <KpiCard label="Caisses clôturées" value={kpis.cloturees} icon={Lock} iconClass="text-slate-700" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <CreditCard className="h-4 w-4 text-slate-500" />
            <span>Liste des caisses</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une caisse..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle caisse
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Caisse</th>
                <th className="px-4 py-3 text-right">Solde Initial</th>
                <th className="px-4 py-3 text-right">Solde Final</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Responsable</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-800">{c.nom}</p>
                    <p className="text-[11px] text-slate-400">
                      {c.description || 'Aucune description'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                    {formatMoney(c.solde_initial, '')}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                    {formatMoney(c.solde_courant, '')}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.statut} />
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.responsable_nom || '—'}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(c.id)}
                      className="inline-flex rounded border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Consulter"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Open Caisse Modal (matching screenshot 373) */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Nouvelle caisse"
        icon={CreditCard}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              className="rounded-lg bg-slate-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Annuler
            </button>
            <button
              type="submit"
              form="caisse-form"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <LockOpen className="h-3.5 w-3.5" />
              Ouvrir la caisse
            </button>
          </>
        }
      >
        <form id="caisse-form" onSubmit={handleOpenCaisse} className="space-y-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <span className="font-semibold text-slate-800">Nom automatique :</span>{' '}
            <span className="text-slate-600">{autoName}</span>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Solde initial *</label>
            <input
              type="number"
              min="0"
              required
              value={soldeInitial}
              onChange={(e) => setSoldeInitial(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            />
          </div>
        </form>
      </Modal>

      {/* Caisse Detail & Close Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData ? `Détail — ${detailData.caisse.nom}` : ''}
        icon={CreditCard}
        maxWidth="max-w-xl"
        footer={
          detailData?.caisse.statut === 'ouverte' && (
            <button
              type="button"
              onClick={() => handleCloseCaisse(detailData.caisse.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600"
            >
              <Lock className="h-3.5 w-3.5" />
              Clôturer la caisse
            </button>
          )
        }
      >
        {detailData && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3">
              <div>
                <p className="text-[11px] text-slate-500">Solde initial</p>
                <p className="text-sm font-bold tabular-nums">{formatMoney(detailData.caisse.solde_initial)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Encaissements</p>
                <p className="text-sm font-bold tabular-nums text-emerald-700">
                  +{formatMoney(detailData.caisse.total_encaissements)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Solde calculé</p>
                <p className="text-sm font-bold tabular-nums text-slate-900">
                  {formatMoney(detailData.caisse.solde_calcule)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Vente</th>
                    <th className="px-3 py-2">Client</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2 text-right">Montant</th>
                    {isAdmin && <th className="px-3 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailData.paiements.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 6 : 5} className="px-3 py-6 text-center text-slate-400">
                        Aucun encaissement lié à cette caisse.
                      </td>
                    </tr>
                  ) : (
                    detailData.paiements.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-medium">{p.vente_reference}</td>
                        <td className="px-3 py-2">{p.client_nom || 'Anonyme'}</td>
                        <td className="px-3 py-2 text-slate-600">{paymentModeLabel(p.mode)}</td>
                        <td className="px-3 py-2 text-slate-500">{formatDateFr(p.created_at)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-700">
                          {formatMoney(p.montant)}
                        </td>
                        {isAdmin && (
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p.id)}
                              title="Supprimer cet encaissement"
                              className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        )}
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
