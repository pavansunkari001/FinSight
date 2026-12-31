import { Calendar } from 'lucide-react';

const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'this_quarter', label: 'This Quarter' },
  { key: 'this_year', label: 'This Year' },
  { key: 'all_time', label: 'All Time' },
  { key: 'custom', label: 'Custom' },
];

export default function DateRangeFilter({ value, onChange }) {
  const handlePresetChange = (e) => {
    const period = e.target.value;
    if (period === 'custom') {
      const today = new Date().toISOString().slice(0, 10);
      const firstOfMonth = `${today.slice(0, 7)}-01`;
      onChange({
        period: 'custom',
        startDate: value.startDate || firstOfMonth,
        endDate: value.endDate || today,
      });
    } else {
      onChange({ period, startDate: '', endDate: '' });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative flex items-center">
        <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
        <select
          value={value.period}
          onChange={handlePresetChange}
          aria-label="Date range"
          className="rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          {PRESETS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {value.period === 'custom' && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={value.startDate}
            onChange={(e) => onChange({ ...value, startDate: e.target.value })}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={value.endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
        </div>
      )}
    </div>
  );
}
