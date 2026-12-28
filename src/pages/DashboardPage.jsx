import { useEffect, useState } from 'react';
import {
  PieChart,
  HandCoins,
  PiggyBank,
  Calendar,
  CalendarDays,
  CalendarRange,
  CreditCard,
  Wallet,
  Tag,
  BarChart3,
  ListChecks,
  TrendingUp,
  Info,
  AlertTriangle,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList,
} from 'recharts';
import { apiDownload, apiFetch } from '../lib/api.js';
import { formatDateFr, formatMoney } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HeroBanner, KpiCard, Spinner, StatusBadge } from '../components/UI.jsx';

export function DashboardPage() {
  const { user, activeBoutique, notify } = useAuth();
  const isCaissier = user?.role === 'caissier';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiFetch('/api/dashboard')
      .then((res) => {
        if (alive) setData(res);
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [activeBoutique?.id, notify]);

  if (loading) return <Spinner />;
  if (!data) return null;

  const { kpis, caisse_active, chart_7d, commandes_non_soldees, produits_alerte } = data;

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow={isCaissier ? 'ESPACE CAISSIER' : 'PILOTAGE BOUTIQUE'}
        title="Votre activité, en un coup d'oeil"
        subtitle={
          isCaissier
            ? 'Suivez votre session de caisse, les ventes du jour, les remises et les commandes non soldées.'
            : "Suivez le chiffre d'affaires, les marges et les encaissements."
        }
        icon={PieChart}
      />

      {isCaissier ? (
        <>
          {/* Cashier KPIs: 6 focused cards (no benefice, no semaine, no mois) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <KpiCard
              label="Solde initial"
              value={formatMoney(kpis.solde_initial)}
              icon={Wallet}
              iconClass="text-sky-600"
              sub={caisse_active?.nom}
            />
            <KpiCard
              label="Solde final"
              value={formatMoney(kpis.solde_final)}
              icon={CreditCard}
              iconClass="text-emerald-700"
              valueClass="text-emerald-700"
              sub={caisse_active?.statut === 'ouverte' ? 'Caisse ouverte' : 'Dernière caisse clôturée'}
            />
            <KpiCard
              label="Ventes du jour"
              value={formatMoney(kpis.ventes_jour)}
              icon={Calendar}
              iconClass="text-emerald-700"
            />
            <KpiCard
              label="Total non encaissé du jour"
              value={formatMoney(kpis.total_non_encaisse_jour)}
              icon={HandCoins}
              iconClass="text-amber-600"
              valueClass="text-amber-600"
            />
            <KpiCard
              label="Remise"
              value={formatMoney(kpis.remises_jour)}
              icon={Tag}
              iconClass="text-indigo-600"
            />
            <KpiCard
              label="Commandes non soldées"
              value={formatMoney(kpis.commandes_non_soldees)}
              icon={HandCoins}
              iconClass="text-rose-600"
              valueClass="text-rose-600"
            />
          </div>

          {/* Reorganized Cashier Summary */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <CreditCard className="h-4 w-4 text-slate-500" />
                  <span>Session de caisse</span>
                </div>
                {caisse_active?.id && <StatusBadge status={caisse_active.statut} />}
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Caisse</span>
                  <span className="font-semibold text-slate-800">{caisse_active?.nom || 'Aucune'}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Solde initial</span>
                  <span className="font-bold tabular-nums text-slate-900">
                    {formatMoney(caisse_active?.solde_initial ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Encaissements de la caisse</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +{formatMoney(caisse_active?.encaissements ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Solde final</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    {formatMoney(caisse_active?.solde_final ?? 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Info className="h-4 w-4 text-slate-500" />
                <span>Résumé du jour</span>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Ventes du jour</span>
                  <span className="font-bold tabular-nums text-slate-900">{formatMoney(kpis.ventes_jour)}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Total non encaissé du jour</span>
                  <span className="font-bold tabular-nums text-amber-600">
                    {formatMoney(kpis.total_non_encaisse_jour)}
                  </span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Remise du jour</span>
                  <span className="font-bold tabular-nums text-indigo-600">{formatMoney(kpis.remises_jour)}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Utilisateurs actifs</span>
                  <span className="font-bold tabular-nums text-slate-900">{kpis.utilisateurs_actifs}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Top 5 KPIs matching screenshot (384) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              label="Commandes non soldées"
              value={formatMoney(kpis.commandes_non_soldees)}
              icon={HandCoins}
              iconClass="text-rose-600"
              valueClass="text-rose-600"
            />
            <KpiCard
              label="Bénéfice du jour"
              value={formatMoney(kpis.benefice_jour)}
              icon={PiggyBank}
              iconClass="text-emerald-700"
            />
            <KpiCard
              label="Ventes du jour"
              value={formatMoney(kpis.ventes_jour)}
              icon={Calendar}
              iconClass="text-emerald-700"
            />
            <KpiCard
              label="Ventes de la semaine"
              value={formatMoney(kpis.ventes_semaine)}
              icon={CalendarDays}
              iconClass="text-emerald-700"
            />
            <KpiCard
              label="Ventes du mois"
              value={formatMoney(kpis.ventes_mois)}
              icon={CalendarRange}
              iconClass="text-emerald-700"
            />
          </div>

          {/* Chart + Indicateurs du jour */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-8">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <BarChart3 className="h-4 w-4 text-slate-500" />
                  <span>Ventes des 7 derniers jours</span>
                </div>
                <span className="text-xs font-medium text-slate-500">Chiffre d'affaires</span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart_7d} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip
                      formatter={(v) => [formatMoney(v), "Chiffre d'affaires"]}
                      contentStyle={{
                        borderRadius: 10,
                        border: '1px solid #e2e8f0',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="chiffre_affaires" fill="#15806a" radius={[6, 6, 0, 0]} maxBarSize={72}>
                      <LabelList
                        dataKey="chiffre_affaires"
                        position="top"
                        formatter={(v) => (v > 0 ? formatMoney(v, '') : '0')}
                        style={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <ListChecks className="h-4 w-4 text-slate-500" />
                <span>Indicateurs du jour</span>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex items-center justify-between py-3.5">
                  <span className="text-slate-600">Remises accordées</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatMoney(kpis.remises_jour)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3.5">
                  <span className="text-slate-600">Utilisateurs boutique</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {kpis.utilisateurs_actifs}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3.5">
                  <span className="text-slate-600">Marge moyenne nette</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {kpis.marge_moyenne_nette.toFixed(1).replace('.', ',')} %
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Period & Financial summary */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <TrendingUp className="h-4 w-4 text-slate-500" />
                <span>Ventes par période</span>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Aujourd'hui</span>
                  <span className="font-bold tabular-nums text-slate-900">{formatMoney(kpis.ventes_jour)}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Cette semaine</span>
                  <span className="font-bold tabular-nums text-slate-900">{formatMoney(kpis.ventes_semaine)}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Ce mois</span>
                  <span className="font-bold tabular-nums text-slate-900">{formatMoney(kpis.ventes_mois)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Info className="h-4 w-4 text-slate-500" />
                <span>Résumé financier</span>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Bénéfice du jour</span>
                  <span className="font-bold tabular-nums text-emerald-700">{formatMoney(kpis.benefice_jour)}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Remise du jour</span>
                  <span className="font-bold tabular-nums text-amber-500">{formatMoney(kpis.remises_jour)}</span>
                </div>
                <div className="flex justify-between py-3">
                  <span className="text-slate-600">Utilisateurs actifs</span>
                  <span className="font-bold tabular-nums text-slate-900">{kpis.utilisateurs_actifs}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Commandes non soldées matching screenshot (385) */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <HandCoins className="h-4 w-4 text-rose-600" />
            <span>Commandes non soldées</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
              {commandes_non_soldees.length}
            </span>
            <button
              type="button"
              onClick={() =>
                apiDownload('/api/dashboard/unpaid/export', 'commandes-non-soldees.xlsx').catch((e) =>
                  notify(e.message, 'error')
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Exporter Excel
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-2.5 text-xs">
          <span className="font-medium text-slate-500">Montant total restant à encaisser</span>
          <span className="font-bold tabular-nums text-rose-600">
            {formatMoney(kpis.commandes_non_soldees)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-100 bg-white text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Référence</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Payé</th>
                <th className="px-4 py-3 text-right">Reste</th>
                <th className="px-5 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commandes_non_soldees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    Toutes les commandes sont soldées.
                  </td>
                </tr>
              ) : (
                commandes_non_soldees.map((cmd) => (
                  <tr key={cmd.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-800">{cmd.reference}</td>
                    <td className="px-4 py-3 text-slate-600">{formatDateFr(cmd.created_at)}</td>
                    <td className="px-4 py-3 text-slate-700">
                      <span className="font-medium text-slate-800">
                        {cmd.client_nom || 'Client comptoir'}
                      </span>
                      {cmd.client_telephone && (
                        <span className="ml-2 inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                          {cmd.client_telephone}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {formatMoney(cmd.total_net)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {formatMoney(cmd.montant_encaisse)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-rose-600">
                      {formatMoney(cmd.reste)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={cmd.statut} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Produits en cours d'épuisement */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Produits en cours d'épuisement</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-900">
              {produits_alerte.length}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimer
            </button>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {produits_alerte.length === 0 ? (
            <p className="px-5 py-6 text-center text-xs text-slate-400">
              Aucun produit en alerte de stock.
            </p>
          ) : (
            produits_alerte.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-5 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{p.nom}</p>
                  <p className="text-xs text-slate-500">
                    Réf. {p.reference} • Seuil min : {p.stock_min}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold tabular-nums text-rose-600">{p.stock_actuel}</p>
                  <StatusBadge status={p.statut} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
