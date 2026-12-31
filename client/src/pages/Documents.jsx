import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { documentService } from '../services/documentService.js';
import { extractApiError } from '../services/api.js';
import { formatDate, formatLabel } from '../utils/formatters.js';

const DOC_TYPES = [
  'bank_statement',
  'purchase_invoice',
  'sales_invoice',
  'profit_loss',
  'balance_sheet',
  'cash_flow_statement',
  'financial_report',
  'supplier_document',
  'other',
];

const STATUS_STYLE = {
  pending: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  processing: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  extracted: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  failed: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
};

const formatSize = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export default function Documents() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('documents:write');
  const canDelete = hasPermission('documents:delete');

  const [documents, setDocuments] = useState([]);
  const [filters, setFilters] = useState({ q: '', documentType: '', processingStatus: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [docType, setDocType] = useState('bank_statement');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  // Preview state
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadDocuments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      const res = await documentService.list(params);
      setDocuments(res.data.documents);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load documents.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  // Poll silently while any document is pending or processing
  useEffect(() => {
    const hasPending = documents.some((d) => ['pending', 'processing'].includes(d.processingStatus));
    if (!hasPending) return undefined;
    const timer = setInterval(() => loadDocuments(true), 2500);
    return () => clearInterval(timer);
  }, [documents, loadDocuments]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Select a PDF, PNG, JPEG, WebP, or TXT file first.');
      return;
    }
    setUploading(true);
    setError('');
    setSuccess('');
    try {
      await documentService.upload(selectedFile, docType, notes);
      setSuccess(`Uploaded "${selectedFile.name}". Extraction / OCR processing has started.`);
      setSelectedFile(null);
      setNotes('');
      await loadDocuments();
    } catch (err) {
      setError(extractApiError(err, 'Document upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const openPreview = async (doc) => {
    setPreviewLoading(true);
    setPreviewDoc({ ...doc, extractedText: '', pages: [] });
    try {
      const res = await documentService.getById(doc.id);
      setPreviewDoc(res.data.document);
    } catch (err) {
      setError(extractApiError(err));
      setPreviewDoc(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleReprocess = async (doc) => {
    try {
      await documentService.reprocess(doc.id);
      setSuccess(`Reprocessing queued for "${doc.originalName}".`);
      await loadDocuments();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Permanently delete "${doc.originalName}" and its private file?`)) return;
    try {
      await documentService.remove(doc.id);
      setSuccess(`Deleted "${doc.originalName}".`);
      await loadDocuments();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Financial Documents &amp; OCR Intelligence
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Files are stored privately per organization (never public URLs) with page-preserving PDF extraction and Tesseract OCR.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Upload Form */}
      {canWrite && (
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            Upload Financial Document
          </h2>
          <div className="grid gap-4 md:grid-cols-4">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-700 transition hover:border-brand-400 hover:bg-brand-50/40 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 md:col-span-2">
              <Upload className="h-4 w-4 text-brand-600" />
              <span className="truncate">
                {selectedFile ? selectedFile.name : 'Choose PDF, PNG, JPEG, WebP, or TXT (max 10 MB)'}
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {formatLabel(t)}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
              {uploading ? 'Uploading...' : 'Upload & Process'}
            </button>
          </div>
          <input
            type="text"
            placeholder="Optional notes (e.g. FY26 Q3 HDFC statement)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </form>
      )}

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            placeholder="Search filename, notes, or extracted text..."
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <select
          value={filters.documentType}
          onChange={(e) => setFilters({ ...filters, documentType: e.target.value })}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">All Document Types</option>
          {DOC_TYPES.map((t) => (
            <option key={t} value={t}>
              {formatLabel(t)}
            </option>
          ))}
        </select>
        <select
          value={filters.processingStatus}
          onChange={(e) => setFilters({ ...filters, processingStatus: e.target.value })}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="extracted">Extracted</option>
          <option value="completed">Completed (Indexed)</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {/* Document List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Loading documents...
          </div>
        ) : documents.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No documents uploaded yet. Upload a PDF invoice, bank statement, or scanned receipt image above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60">
                <tr>
                  <th className="px-5 py-3">Document</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Extraction</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Uploaded</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-brand-600" />
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">{doc.originalName}</p>
                          <p className="text-[11px] text-slate-500">
                            {formatSize(doc.sizeBytes)} · {doc.pageCount || 0} page(s)
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                      {formatLabel(doc.documentType)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {formatLabel(doc.extractionMethod)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${STATUS_STYLE[doc.processingStatus] || STATUS_STYLE.pending}`}>
                        {['pending', 'processing'].includes(doc.processingStatus) && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {formatLabel(doc.processingStatus)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">
                      {formatDate(doc.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openPreview(doc)}
                          title="Preview Extracted Text"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => documentService.download(doc)}
                          title="Authenticated Download"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => handleReprocess(doc)}
                            title="Reprocess"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            title="Delete"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Extracted Text Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                  {previewDoc.originalName}
                </h2>
                <p className="text-xs text-slate-500">
                  {formatLabel(previewDoc.documentType)} · {formatLabel(previewDoc.extractionMethod)} · {previewDoc.pageCount} page(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {previewLoading ? (
                <div className="flex items-center justify-center p-10 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading extracted content...
                </div>
              ) : previewDoc.processingError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
                  Processing Error: {previewDoc.processingError}
                </div>
              ) : (
                <>
                  {previewDoc.processingNote && (
                    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                      {previewDoc.processingNote}
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    {previewDoc.extractedText || 'No extracted text available yet.'}
                  </pre>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
