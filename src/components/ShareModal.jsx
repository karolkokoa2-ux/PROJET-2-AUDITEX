import { useState } from 'react';
import { Copy, Check, ExternalLink, MessageCircle, Share2 } from 'lucide-react';
import { Modal } from './UI.jsx';

export function ShareModal({ open, onClose, boutique }) {
  const [copied, setCopied] = useState(false);
  const slug = boutique?.slug || '';
  const url = `${window.location.origin}/catalogue/${slug}`;
  const shareText = encodeURIComponent(
    `Découvrez le catalogue en ligne de ${boutique?.nom || 'MaBoutique'} : ${url}`
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Partager mon site" icon={Share2} maxWidth="max-w-md">
      <p className="text-sm text-slate-600">
        Partagez ce lien public avec vos clients pour leur permettre de consulter les articles visibles de{' '}
        <span className="font-semibold text-slate-900">{boutique?.nom}</span>.
      </p>

      <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <input
          type="text"
          readOnly
          value={url}
          className="w-full bg-transparent px-1 text-xs font-medium text-slate-700 outline-none"
        />
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copié' : 'Copier'}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <a
          href={`https://wa.me/?text=${shareText}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-95"
        >
          <MessageCircle className="h-4 w-4" />
          WhatsApp
        </a>
        <a
          href={`/catalogue/${slug}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <ExternalLink className="h-4 w-4" />
          Ouvrir la vitrine
        </a>
      </div>
    </Modal>
  );
}
