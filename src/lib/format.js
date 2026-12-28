export function formatMoney(value, suffix = 'F') {
  const num = Math.round(Number(value || 0));
  const formatted = num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function formatNumber(value) {
  const num = Math.round(Number(value || 0));
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatDateFr(dateStr) {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function todayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function weekBoundsIso() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dow = (now.getDay() + 6) % 7;
  const start = new Date(now);
  start.setDate(now.getDate() - dow);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { du: fmt(start), au: fmt(end) };
}

export function monthBoundsIso() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    du: `${y}-${pad(m)}-01`,
    au: `${y}-${pad(m)}-${pad(lastDay)}`,
  };
}

export function roleLabel(role) {
  if (role === 'admin') return 'Administrateur';
  if (role === 'gerant') return 'Gérant';
  return 'Caissier';
}

export function paymentModeLabel(mode) {
  const map = {
    especes: 'Espèces',
    mobile_money: 'Mobile Money (TMoney / Flooz)',
    carte: 'Carte bancaire',
    virement: 'Virement',
  };
  return map[mode] || mode;
}

export function initialsOf(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  return parts[0][0].toUpperCase();
}
