import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Upload, X } from 'lucide-react';
import { financeService } from '../../services/financeService.js';
import { extractApiError } from '../../services/api.js';

const SAMPLE_CSV = `type,amount,currency,category,counterparty,description,transactionDate,paymentMethod,referenceNumber
income,75000.00,INR,sales,Acme Corp,Monthly retainer,2026-12-05,bank_transfer,INV-1001
expense,12500.00,INR,software,Zoho Suite,CRM renewal,2026-12-10,card,REC-2041`;

export default function CsvImportModal({ isOpen, onClose, onImported }) {
  const [csvContent, setCsvContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvContent(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvContent.trim()) {
      setError('Please upload a CSV file or paste CSV rows first.');
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await financeService.importTransactionsCsv(csvContent);
      setResult(res.data);
      if (res.data.importedCount > 0) {
        onImported();
      }
    } catch (err) {
      setError(extractApiError(err, 'CSV import failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Import Transactions from CSV
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Upload className="h-4 w-4" />
              Choose CSV File
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setCsvContent(SAMPLE_CSV)}
              className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
            >
              Load sample CSV template
            </button>
          </div>

          <textarea
            rows={7}
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
            placeholder="type,amount,currency,category,counterparty,description,transactionDate,paymentMethod,referenceNumber"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                Imported {result.importedCount} row(s), skipped {result.failedCount} row(s).
              </div>
              {result.errors?.length > 0 && (
                <ul className="mt-2 max-h-24 list-disc space-y-1 overflow-y-auto pl-5 text-amber-800 dark:text-amber-300">
                  {result.errors.map((e) => (
                    <li key={e.row}>
                      Row {e.row}: {e.errors.join('; ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Import Transactions
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
