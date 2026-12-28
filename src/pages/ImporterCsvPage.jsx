import { useState } from 'react';
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiDownload, apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

const STANDARD_COLS = [
  ['reference', 'Obligatoire, unique dans la boutique ; facultative dans le fichier complet.'],
  ['nom', 'Obligatoire, 255 caractères maximum ; plusieurs produits peuvent avoir le même nom.'],
  ['categorie', "Obligatoire ; créée si elle n'existe pas dans la boutique."],
  ['quantite', 'Obligatoire, stock actuel supérieur ou égal à 0.'],
  ['prix_achat', 'Obligatoire, supérieur ou égal à 0.'],
  ['prix_vente', 'Obligatoire, supérieur ou égal à 0.'],
  ['code_barres', 'Facultatif, 255 caractères maximum.'],
  ['description', 'Facultatif, 255 caractères maximum.'],
  ['stock_minimum', 'Facultatif, supérieur ou égal à 0.'],
  ['emplacement', 'Facultatif, 255 caractères maximum.'],
  ['prix_public', 'Facultatif, supérieur ou égal à 0.'],
  ['visible_public', 'Obligatoire : 0 ou 1 ; facultatif dans le fichier complet (0 par défaut).'],
];

const COMPLET_COLS = [
  ['type', 'Seules les lignes produit ou produits sont importées.'],
  ['id_commande / nom_client / contact', "Non utilisé pour l'import des produits."],
  ['reference', 'Obligatoire, unique dans la boutique ; facultative dans le fichier complet.'],
  ['nom / categorie / quantite / prix_achat / prix_vente', 'Champs produits obligatoires.'],
  ['code_barres / description / stock_minimum / emplacement / prix_public / visible_public', 'Champs facultatifs (visible_public = 0 par défaut).'],
  ['date / client / reference_produit / remise / remise_globale / date_ouverture / solde_initial / reference_vente / caisse / montant / mode_encaissement', "Non utilisés pour l'import des produits."],
];

export function ImporterCsvPage() {
  const { activeBoutique, notify } = useAuth();
  const [mode, setMode] = useState('standard');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleImport = async (e) => {
    e.preventDefault();
    if (!file) return setError('Veuillez choisir un fichier CSV.');
    setError('');
    setResult(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('mode', mode);
      fd.append('file', file);
      const res = await apiFetch('/api/produits/import/csv', { method: 'POST', body: fd });
      setResult(res);
      notify(`${res.imported} produit(s) importé(s) avec succès !`);
      setFile(null);
    } catch (err) {
      setError(err.message);
      notify(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Importer des produits et stocks CSV</h1>
        <p className="mt-0.5 text-xs text-slate-600">
          Boutique active : <strong className="text-slate-900">{activeBoutique?.nom}</strong>
        </p>
      </div>

      {/* Info Banner matching screenshot (380) */}
      <div className="rounded-xl border border-sky-200 bg-sky-100/70 px-4 py-3 text-xs leading-relaxed text-sky-900">
        Seuls les produits et leur stock actuel sont importés. Dans un fichier complet AUDITEX, seules les lignes de type{' '}
        <strong>produit</strong> ou <strong>produits</strong> sont prises en compte ; les produits historiques et les autres données sont ignorés.
        Une référence déjà utilisée annule tout le fichier. Les catégories manquantes sont créées automatiquement ; la première unité active de la boutique est utilisée pour tous les produits.
      </div>

      {/* Upload Form Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">Envoyer un fichier</h2>
        <form onSubmit={handleImport} className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-600">Type de données</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600"
            >
              <option value="standard">Produits et stock actuel</option>
              <option value="complet">Fichier complet AUDITEX : produits uniquement</option>
            </select>
          </div>
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-600">Fichier CSV</label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:font-semibold"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={uploading}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Import...' : 'Importer'}
            </button>
          </div>
        </form>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Import terminé : <strong>{result.imported}</strong> produit(s) importé(s)
              {result.ignored > 0 && `, ${result.ignored} ligne(s) ignorée(s)`}
              {result.categories_creees?.length > 0 &&
                `. Catégories créées : ${result.categories_creees.join(', ')}`}
            </span>
          </div>
        )}
      </div>

      {/* Formats & Templates */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Formats à respecter</h2>
        <p className="mt-1 text-xs text-slate-600">
          UTF-8, séparateur point-virgule (<code>;</code>), en-têtes exacts, 5 Mo et 5 000 lignes maximum par fichier.
        </p>

        {/* Table 1: Standard */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Produits et stock actuel
            </h3>
            <button
              type="button"
              onClick={() =>
                apiDownload('/api/produits/import/template/standard', 'modele-produits.csv').catch((e) =>
                  notify(e.message, 'error')
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
            >
              <Download className="h-3.5 w-3.5" />
              Télécharger le modèle CSV
            </button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="w-48 px-4 py-2">Colonne</th>
                  <th className="px-4 py-2">Règle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {STANDARD_COLS.map(([col, rule]) => (
                  <tr key={col}>
                    <td className="px-4 py-2 font-mono text-[11px] font-semibold text-pink-700">
                      {col}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table 2: Complete format */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Fichier complet AUDITEX : produits uniquement
            </h3>
            <button
              type="button"
              onClick={() =>
                apiDownload('/api/produits/import/template/complet', 'modele-complet.csv').catch((e) =>
                  notify(e.message, 'error')
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
            >
              <Download className="h-3.5 w-3.5" />
              Télécharger le modèle CSV
            </button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="w-72 px-4 py-2">Colonne</th>
                  <th className="px-4 py-2">Règle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPLET_COLS.map(([col, rule]) => (
                  <tr key={col}>
                    <td className="px-4 py-2 font-mono text-[11px] font-semibold text-pink-700">
                      {col}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
