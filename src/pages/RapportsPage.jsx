import { useCallback, useEffect, useState } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  Coins,
  Layers,
  Calendar,
  Filter,
  FileSpreadsheet,
  Search,
  Table2,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../lib/api.js';
import { formatDateFr, formatMoney, monthBoundsIso } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Spinner } from '../components/UI.jsx';

export function RapportsPage() {
  const { activeBoutique, notify } = useAuth();
  const initial = monthBoundsIso();
  const [du, setDu] = useState(initial.du);
  const [au, setAu] = useState(initial.au);
  const [data, setData] = useState({ kpis: null, items: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async (d1 = du, d2 = au) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/rapports/inventaire?du=${encodeURIComponent(d1)}&au=${encodeURIComponent(d2)}`);
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [du, au, notify]);

  useEffect(() => {
    load(du, au);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoutique?.id]);

  const handleThisMonth = () => {
    const m = monthBoundsIso();
    setDu(m.du);
    setAu(m.au);
    load(m.du, m.au);
  };

  const filtered = (data.items || []).filter((r) =>
    [r.nom, r.reference].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow="ANALYSE COMMERCIALE"
        title="Inventaire des ventes"
        subtitle="Comparez les ventes, le stock restant et la rentabilité par produit."
        icon={TrendingUp}
      />

      {/* Filter Bar matching screenshot (379) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Date de début</label>
            <input
              type="date"
              value={du}
              onChange={(e) => setDu(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Date de fin</label>
            <input
              type="date"
              value={au}
              onChange={(e) => setAu(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            />
          </div>
          <button
            type="button"
            onClick={() => load(du, au)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Filter className="h-3.5 w-3.5" />
            Charger l'inventaire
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
                `/api/rapports/inventaire/export?du=${encodeURIComponent(du)}&au=${encodeURIComponent(au)}`,
                'inventaire-ventes.xlsx'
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
      {data.kpis && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
          <KpiCard label="Vente générale" value={formatMoney(data.kpis.vente_generale)} icon={ShoppingCart} />
          <KpiCard
            label="Dépenses"
            value={formatMoney(data.kpis.total_depenses ?? 0)}
            icon={Coins}
            iconClass="text-rose-600"
            valueClass="text-rose-600"
          />
          <KpiCard
            label="Bénéfice net"
            value={formatMoney(data.kpis.benefice_general)}
            icon={Coins}
            iconClass={data.kpis.benefice_general < 0 ? 'text-rose-600' : 'text-emerald-700'}
            valueClass={data.kpis.benefice_general < 0 ? 'text-rose-600' : 'text-emerald-700'}
          />
          <KpiCard
            label="Total non encaissé"
            value={formatMoney(data.kpis.total_non_encaisse)}
            icon={Coins}
            iconClass="text-emerald-700"
            valueClass="text-emerald-700"
          />
          <KpiCard
            label="Total remise"
            value={formatMoney(data.kpis.total_remise)}
            icon={Coins}
            iconClass="text-emerald-700"
            valueClass="text-emerald-700"
          />
          <KpiCard label="Produits vendus" value={data.kpis.produits_vendus} icon={Layers} />
          <KpiCard
            label="Période"
            value={`${formatDateFr(data.kpis.du)}`}
            sub={formatDateFr(data.kpis.au)}
            icon={Calendar}
            valueClass="text-sm font-bold text-slate-900"
          />
        </div>
      )}

      {/* Breakdown Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Table2 className="h-4 w-4 text-slate-500" />
            <span>Détail par produit</span>
          </div>
          <span className="text-xs text-slate-500">{filtered.length} référence(s)</span>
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

        {loading ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Produit</th>
                  <th className="px-4 py-3 text-right">Stock actuel</th>
                  <th className="px-4 py-3 text-right">Quantité vendue</th>
                  <th className="px-4 py-3 text-right">Vente</th>
                  <th className="px-5 py-3 text-right">Bénéfice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                      Aucune vente sur cette période.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-800">{r.nom}</p>
                        <p className="text-[11px] text-slate-400">{r.reference}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{r.stock_actuel}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{r.quantite_vendue}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(r.vente_total)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-emerald-700">
                        {formatMoney(r.benefice_total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
