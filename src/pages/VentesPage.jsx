import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TrendingUp,
  Receipt,
  CheckCircle2,
  Hourglass,
  Clock,
  Coins,
  Filter,
  Plus,
  ShoppingCart,
  Barcode,
  Hand,
  Trash2,
  Eye,
  CreditCard,
  Printer,
  Check,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { formatDateFr, formatMoney, paymentModeLabel, weekBoundsIso } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Modal, Spinner, StatusBadge } from '../components/UI.jsx';

export function VentesPage() {
  const { user, activeBoutique, notify } = useAuth();
  const isAdmin = user?.role === 'admin';
  const initialWeek = weekBoundsIso();
  const [du, setDu] = useState(initialWeek.du);
  const [au, setAu] = useState(initialWeek.au);
  const [sales, setSales] = useState([]);
  const [kpis, setKpis] = useState({
    commandes_total: 0,
    encaissees: 0,
    non_encaissees: 0,
    partielles: 0,
    total_non_encaisse: 0,
    total_remise: 0,
  });
  const [loading, setLoading] = useState(true);

  const [produits, setProduits] = useState([]);
  const [clients, setClients] = useState([]);
  const [openCaisses, setOpenCaisses] = useState([]);

  // Create Sale Modal
  const [saleOpen, setSaleOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [newClient, setNewClient] = useState({ nom: '', telephone: '', adresse: '' });
  const [entryMode, setEntryMode] = useState('manuel'); // 'manuel' | 'lecteur'
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState('');
  const [discount, setDiscount] = useState(0);
  const [scanCode, setScanCode] = useState('');
  const [cart, setCart] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const scanRef = useRef(null);

  // Detail & Payment Modal
  const [detailData, setDetailData] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('especes');
  const [payCaisseId, setPayCaisseId] = useState('');

  const loadSales = useCallback(async (d1 = du, d2 = au) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/ventes?du=${encodeURIComponent(d1)}&au=${encodeURIComponent(d2)}`);
      setSales(res.items || []);
      setKpis(res.kpis || {});
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [du, au, notify]);

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, cRes, csRes] = await Promise.all([
        apiFetch('/api/produits'),
        apiFetch('/api/clients'),
        apiFetch('/api/caisses'),
      ]);
      setProduits(pRes.items || []);
      setClients(cRes.items || []);
      const openList = (csRes.items || []).filter((c) => c.statut === 'ouverte');
      setOpenCaisses(openList);
      if (openList[0]) setPayCaisseId(String(openList[0].id));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSales(du, au);
    loadRefs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoutique?.id]);

  useEffect(() => {
    if (saleOpen && entryMode === 'lecteur' && scanRef.current) {
      scanRef.current.focus();
    }
  }, [saleOpen, entryMode]);

  const handleThisWeek = () => {
    const w = weekBoundsIso();
    setDu(w.du);
    setAu(w.au);
    loadSales(w.du, w.au);
  };

  const openNewSale = () => {
    setClientId('');
    setNewClient({ nom: '', telephone: '', adresse: '' });
    setEntryMode('manuel');
    setSelectedProdId('');
    setQty(1);
    setUnitPrice('');
    setDiscount(0);
    setScanCode('');
    setCart([]);
    loadRefs();
    setSaleOpen(true);
  };

  const handleSelectProd = (id) => {
    setSelectedProdId(id);
    const p = produits.find((item) => String(item.id) === String(id));
    if (p) setUnitPrice(String(p.prix_vente));
    else setUnitPrice('');
  };

  const addToCart = () => {
    const p = produits.find((item) => String(item.id) === String(selectedProdId));
    if (!p) return notify('Sélectionnez un produit.', 'error');
    const q = Math.max(1, Number.parseInt(qty, 10) || 1);
    const pr = Number(unitPrice || p.prix_vente);
    const rem = Math.max(0, Number(discount || 0));

    setCart((curr) => {
      const existingIdx = curr.findIndex((i) => i.produit_id === p.id && i.prix_unitaire === pr);
      if (existingIdx >= 0) {
        const next = [...curr];
        next[existingIdx] = {
          ...next[existingIdx],
          quantite: next[existingIdx].quantite + q,
          remise: next[existingIdx].remise + rem,
        };
        return next;
      }
      return [
        ...curr,
        {
          produit_id: p.id,
          nom: p.nom,
          reference: p.reference,
          stock_max: p.stock_actuel,
          quantite: q,
          prix_unitaire: pr,
          remise: rem,
        },
      ];
    });
    setQty(1);
    setDiscount(0);
  };

  const handleBarcodeEnter = async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    try {
      const res = await apiFetch(`/api/produits?code_barres=${encodeURIComponent(code)}`);
      const found = res.items?.[0];
      if (!found) {
        notify(`Aucun produit trouvé pour "${code}".`, 'error');
      } else {
        setCart((curr) => {
          const idx = curr.findIndex((i) => i.produit_id === found.id);
          if (idx >= 0) {
            const next = [...curr];
            next[idx] = { ...next[idx], quantite: next[idx].quantite + 1 };
            return next;
          }
          return [
            ...curr,
            {
              produit_id: found.id,
              nom: found.nom,
              reference: found.reference,
              stock_max: found.stock_actuel,
              quantite: 1,
              prix_unitaire: found.prix_vente,
              remise: 0,
            },
          ];
        });
        notify(`Ajouté : ${found.nom}`, 'info');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setScanCode('');
      scanRef.current?.focus();
    }
  };

  const cartTotal = cart.reduce(
    (sum, item) => sum + Math.max(0, item.quantite * item.prix_unitaire - item.remise),
    0
  );

  const handleValidateSale = async () => {
    if (cart.length === 0) return notify('Le panier est vide.', 'error');
    if (!clientId && newClient.nom.trim() && !newClient.telephone.trim()) {
      return notify('Le numéro de téléphone du nouveau client est obligatoire.', 'error');
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/ventes', {
        method: 'POST',
        body: {
          client_id: clientId ? Number(clientId) : null,
          new_client: !clientId && newClient.nom.trim() ? newClient : null,
          items: cart.map((i) => ({
            produit_id: i.produit_id,
            quantite: i.quantite,
            prix_unitaire: i.prix_unitaire,
            remise: i.remise,
          })),
        },
      });
      notify('Vente enregistrée (statut : Non encaissée).');
      setSaleOpen(false);
      await loadSales(du, au);
      await loadRefs();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id) => {
    try {
      const [det, csRes] = await Promise.all([
        apiFetch(`/api/ventes/${id}`),
        apiFetch('/api/caisses'),
      ]);
      const openList = (csRes.items || []).filter((c) => c.statut === 'ouverte');
      setOpenCaisses(openList);
      setPayCaisseId(openList[0] ? String(openList[0].id) : '');
      setDetailData(det);
      setPayAmount(String(det.vente.reste || ''));
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    if (!detailData) return;
    try {
      await apiFetch(`/api/ventes/${detailData.vente.id}/paiements`, {
        method: 'POST',
        body: {
          montant: Number(payAmount),
          mode: payMode,
          caisse_id: payCaisseId ? Number(payCaisseId) : null,
        },
      });
      notify('Encaissement enregistré.');
      await openDetail(detailData.vente.id);
      await loadSales(du, au);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeletePayment = async (paiementId) => {
    if (!detailData || !window.confirm('Supprimer cet encaissement ?')) return;
    try {
      await apiFetch(`/api/paiements/${paiementId}`, { method: 'DELETE' });
      notify('Encaissement supprimé.');
      await openDetail(detailData.vente.id);
      await loadSales(du, au);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteSale = async (v) => {
    if (!window.confirm(`Supprimer définitivement la vente "${v.reference}" ? Le stock des articles sera restauré.`)) return;
    try {
      await apiFetch(`/api/ventes/${v.id}`, { method: 'DELETE' });
      notify('Vente supprimée et stock restauré.');
      await loadSales(du, au);
      await loadRefs();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="SUIVI COMMERCIAL"
        title="Ventes de la période"
        subtitle="Analysez les commandes et leur niveau d'encaissement."
        icon={TrendingUp}
      />

      {/* Date filter bar matching screenshot (370) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Du</label>
            <input
              type="date"
              value={du}
              onChange={(e) => setDu(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Au</label>
            <input
              type="date"
              value={au}
              onChange={(e) => setAu(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>
          <button
            type="button"
            onClick={() => loadSales(du, au)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Filter className="h-3.5 w-3.5" />
            Charger
          </button>
          <button
            type="button"
            onClick={handleThisWeek}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Semaine en cours
          </button>
        </div>
      </div>

      {/* 6 KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Commandes total" value={kpis.commandes_total} icon={Receipt} iconClass="text-emerald-700" />
        <KpiCard label="Déjà encaissées" value={kpis.encaissees} icon={CheckCircle2} iconClass="text-emerald-600" />
        <KpiCard label="Non encaissées" value={kpis.non_encaissees} icon={Hourglass} iconClass="text-emerald-700" />
        <KpiCard label="Partiellement encaissées" value={kpis.partielles} icon={Clock} iconClass="text-slate-600" />
        <KpiCard
          label="Total non encaissé"
          value={formatMoney(kpis.total_non_encaisse)}
          icon={Coins}
          iconClass="text-emerald-700"
          valueClass="text-emerald-700"
        />
        <KpiCard
          label="Total remise"
          value={formatMoney(kpis.total_remise)}
          icon={Coins}
          iconClass="text-emerald-700"
          valueClass="text-emerald-700"
        />
      </div>

      {/* Table card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Receipt className="h-4 w-4 text-slate-500" />
            <span>
              Ventes du {formatDateFr(du)} au {formatDateFr(au)}
            </span>
          </div>
          <button
            type="button"
            onClick={openNewSale}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Enregistrer une vente
          </button>
        </div>

        {loading ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Référence</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Responsable</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Remise</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-400">
                      Aucune vente enregistrée sur cette période.
                    </td>
                  </tr>
                ) : (
                  sales.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-slate-800">{v.reference}</td>
                      <td className="px-4 py-3 text-slate-700">{v.client_nom || 'Anonyme'}</td>
                      <td className="px-4 py-3 text-slate-600">{v.responsable_nom || '—'}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(v.total_net)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                        {formatMoney(v.total_remise)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatDateFr(v.created_at)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={v.statut} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetail(v.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            Détail
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSale(v)}
                              title="Supprimer cette vente"
                              className="inline-flex rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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

      {/* New Sale Modal (exact match to screenshot 371) */}
      <Modal
        open={saleOpen}
        onClose={() => setSaleOpen(false)}
        title="Enregistrer une vente"
        icon={ShoppingCart}
        maxWidth="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSaleOpen(false)}
              className="rounded-lg bg-slate-500 px-4 py-2 text-xs font-semibold text-white"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={handleValidateSale}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Validation...' : 'Valider la vente'}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Existing client */}
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Client existant (facultatif)
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-600"
            >
              <option value="">Sélectionner...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom} {c.telephone ? `(${c.telephone})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Inline new client */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
            <p className="font-semibold text-slate-800">Ou créer un nouveau client</p>
            <p className="mb-2 text-[11px] text-slate-500">
              Laissez ces champs vides pour enregistrer une vente sans client.
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-0.5 block text-[11px] text-slate-600">Nom</label>
                <input
                  type="text"
                  disabled={Boolean(clientId)}
                  value={newClient.nom}
                  onChange={(e) => setNewClient({ ...newClient, nom: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 disabled:opacity-50"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] text-slate-600">
                  Téléphone {newClient.nom.trim() ? '*' : ''}
                </label>
                <input
                  type="text"
                  disabled={Boolean(clientId)}
                  value={newClient.telephone}
                  onChange={(e) => setNewClient({ ...newClient, telephone: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 disabled:opacity-50"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] text-slate-600">Adresse</label>
                <input
                  type="text"
                  disabled={Boolean(clientId)}
                  value={newClient.adresse}
                  onChange={(e) => setNewClient({ ...newClient, adresse: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          {/* Entry mode toggle */}
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="mb-2 font-semibold text-slate-800">Mode de saisie des produits</p>
            <div className="inline-flex overflow-hidden rounded-lg border border-blue-600">
              <button
                type="button"
                onClick={() => setEntryMode('manuel')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                  entryMode === 'manuel' ? 'bg-blue-600 text-white' : 'bg-white text-blue-600'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                Manuel
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('lecteur')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                  entryMode === 'lecteur' ? 'bg-blue-600 text-white' : 'bg-white text-blue-600'
                }`}
              >
                <Barcode className="h-3.5 w-3.5" />
                Lecteur (douchette / QR code)
              </button>
            </div>
          </div>

          {/* Product entry */}
          {entryMode === 'manuel' ? (
            <div>
              <p className="mb-1.5 font-semibold text-slate-800">Ajouter un produit au panier</p>
              <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className="mb-0.5 block text-[11px] text-slate-600">Produit</label>
                  <select
                    value={selectedProdId}
                    onChange={(e) => handleSelectProd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    <option value="">Sélectionner...</option>
                    {produits.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.stock_actuel <= 0}>
                        {p.nom} (Stock: {p.stock_actuel}) — {formatMoney(p.prix_vente)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[11px] text-slate-600">Quantité</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[11px] text-slate-600">Prix de vente</label>
                  <input
                    type="number"
                    min="0"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="mb-0.5 block text-[11px] text-slate-600">Remise</label>
                  <input
                    type="number"
                    min="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={addToCart}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Ajouter
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
              <label className="mb-1 flex items-center gap-1.5 font-semibold text-blue-900">
                <Barcode className="h-4 w-4" />
                Scannez un code-barres ou tapez la référence puis appuyez sur Entrée
              </label>
              <input
                ref={scanRef}
                type="text"
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="Ex: 8901000000011 ou PROD-001-1"
                className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-blue-600"
              />
            </div>
          )}

          {/* Cart Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Produit</th>
                  <th className="px-3 py-2 text-center">Qté</th>
                  <th className="px-3 py-2 text-right">Prix</th>
                  <th className="px-3 py-2 text-right">Remise</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-5 text-center text-slate-400">
                      Le panier est vide.
                    </td>
                  </tr>
                ) : (
                  cart.map((item, idx) => (
                    <tr key={`${item.produit_id}-${idx}`}>
                      <td className="px-3 py-2 font-medium text-slate-800">{item.nom}</td>
                      <td className="px-3 py-2 text-center tabular-nums">{item.quantite}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.prix_unitaire)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.remise)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatMoney(Math.max(0, item.quantite * item.prix_unitaire - item.remise))}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setCart((c) => c.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 font-bold">
                <tr>
                  <td colSpan={4} className="px-3 py-2 text-right">
                    Total
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                    {formatMoney(cartTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800">
            La vente sera enregistrée avec le statut <strong>Non encaissée</strong>. Vous pourrez ensuite l'encaisser (totalement ou partiellement) dans une caisse ouverte.
          </div>
        </div>
      </Modal>

      {/* Sale Detail & Encaissement Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData ? `Vente ${detailData.vente.reference}` : ''}
        icon={Receipt}
        maxWidth="max-w-2xl"
        footer={
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimer le reçu
          </button>
        }
      >
        {detailData && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-slate-500">Client</p>
                <p className="font-semibold text-slate-800">{detailData.vente.client_nom || 'Anonyme'}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Date</p>
                <p className="font-semibold text-slate-800">{formatDateFr(detailData.vente.created_at)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Statut</p>
                <StatusBadge status={detailData.vente.statut} />
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Reste à payer</p>
                <p className="font-bold tabular-nums text-rose-600">
                  {formatMoney(detailData.vente.reste)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Article</th>
                    <th className="px-3 py-2 text-center">Qté</th>
                    <th className="px-3 py-2 text-right">PU</th>
                    <th className="px-3 py-2 text-right">Remise</th>
                    <th className="px-3 py-2 text-right">Sous-total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailData.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2 font-medium">{it.produit_nom}</td>
                      <td className="px-3 py-2 text-center">{it.quantite}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(it.prix_unitaire)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(it.remise)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatMoney(it.sous_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-6 text-xs">
              <span>Total net : <strong>{formatMoney(detailData.vente.total_net)}</strong></span>
              <span className="text-emerald-700">Encaissé : <strong>{formatMoney(detailData.vente.montant_encaisse)}</strong></span>
            </div>

            {/* Record payment form if remaining > 0 */}
            {detailData.vente.reste > 0 && (
              <form
                onSubmit={handleAddPayment}
                className="no-print space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5"
              >
                <p className="flex items-center gap-1.5 font-semibold text-emerald-900">
                  <CreditCard className="h-4 w-4" />
                  Enregistrer un encaissement
                </p>
                {openCaisses.length === 0 ? (
                  <p className="text-xs font-medium text-rose-700">
                    Aucune caisse ouverte. Ouvrez d'abord une caisse dans le menu <strong>Caisses</strong>.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium">Caisse</label>
                      <select
                        required
                        value={payCaisseId}
                        onChange={(e) => setPayCaisseId(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      >
                        {openCaisses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium">Montant</label>
                      <input
                        type="number"
                        min="1"
                        max={detailData.vente.reste}
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium">Mode</label>
                      <select
                        value={payMode}
                        onChange={(e) => setPayMode(e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      >
                        <option value="especes">Espèces</option>
                        <option value="mobile_money">Mobile Money</option>
                        <option value="carte">Carte</option>
                        <option value="virement">Virement</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Encaisser
                    </button>
                  </div>
                )}
              </form>
            )}

            {/* Payment History */}
            {detailData.paiements.length > 0 && (
              <div>
                <p className="mb-1.5 font-semibold text-slate-700">Historique des paiements</p>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detailData.paiements.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-semibold text-slate-800">{formatMoney(p.montant)}</span>
                        <span className="ml-2 text-slate-500">({paymentModeLabel(p.mode)})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500">
                          {p.caisse_nom || '—'} • {formatDateFr(p.created_at)}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeletePayment(p.id)}
                            title="Supprimer cet encaissement"
                            className="no-print rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
