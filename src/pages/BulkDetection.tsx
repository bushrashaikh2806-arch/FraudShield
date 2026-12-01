import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Search,
  ServerOff,
  Trash2,
} from 'lucide-react';
import { PredictionLabel, RiskIndicator } from '../components/common/RiskIndicator';
import { buildSampleTestCsv } from '../data/sampleData';
import type { BackendState } from '../hooks/useBackendStatus';
import { BackendConnectionError, fraudShieldApi } from '../services/api';
import type {
  BatchPredictResponse,
  BatchPredictionRow,
  NavPage,
} from '../types/fraud';

interface BulkDetectionProps {
  backend: BackendState;
  onNavigate: (page: NavPage) => void;
  onBatchCompleted?: () => void;
}

const REQUIRED_COLUMNS = [
  'transaction_id',
  'amount',
  'transaction_hour',
  'transaction_type',
  'device_type',
  'new_device',
  'failed_attempts',
  'location_risk',
  'merchant_risk',
  'account_age_days',
  'previous_transactions',
  'average_transaction_amount',
  'transactions_last_1h',
  'international_transaction',
];

const NUMERIC_COLUMNS = new Set([
  'amount',
  'transaction_hour',
  'new_device',
  'failed_attempts',
  'location_risk',
  'merchant_risk',
  'account_age_days',
  'previous_transactions',
  'average_transaction_amount',
  'transactions_last_1h',
  'international_transaction',
]);

const VALID_TYPES = new Set(['UPI', 'Card', 'NetBanking', 'Wallet']);
const VALID_DEVICES = new Set(['Android', 'iOS', 'Windows', 'Mac', 'Other']);

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function sanitizeCsvCell(value: string): string {
  if (value && ['=', '+', '-', '@', '\t', '\r'].includes(value[0])) {
    return `'${value}`;
  }
  return value;
}

interface DataQualitySummary {
  rowsWithMissing: number;
  rowsWithInvalid: number;
  totalMissingCells: number;
  totalInvalidCells: number;
}

function parseCsvRows(text: string): {
  headers: string[];
  rows: BatchPredictionRow[];
  errors: string[];
  quality: DataQualitySummary;
} {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const emptyQuality: DataQualitySummary = {
    rowsWithMissing: 0,
    rowsWithInvalid: 0,
    totalMissingCells: 0,
    totalInvalidCells: 0,
  };

  if (lines.length < 2) {
    return {
      headers: [],
      rows: [],
      errors: ['CSV must include a header row and at least 1 transaction row.'],
      quality: emptyQuality,
    };
  }

  const headers = splitCsvLine(lines[0]);
  const missingCols = REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    return {
      headers,
      rows: [],
      errors: [`Missing required column(s): ${missingCols.join(', ')}`],
      quality: emptyQuality,
    };
  }

  const idx = (name: string) => headers.indexOf(name);
  const rows: BatchPredictionRow[] = [];
  let rowsWithMissing = 0;
  let rowsWithInvalid = 0;
  let totalMissingCells = 0;
  let totalInvalidCells = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const txId = cols[idx('transaction_id')] ?? '';
    if (!txId) {
      rowsWithInvalid++;
      totalInvalidCells++;
      continue;
    }

    const missingFields: string[] = [];
    const invalidFields: string[] = [];

    for (const col of REQUIRED_COLUMNS) {
      if (col === 'transaction_id') continue;
      const val = cols[idx(col)] ?? '';
      if (val === '' || val.toLowerCase() === 'nan' || val.toLowerCase() === 'null') {
        missingFields.push(col);
      } else if (NUMERIC_COLUMNS.has(col)) {
        const num = Number(val);
        if (!Number.isFinite(num)) {
          invalidFields.push(col);
        } else if (col === 'transaction_hour' && (num < 0 || num > 23)) {
          invalidFields.push(col);
        } else if ((col === 'new_device' || col === 'international_transaction') && num !== 0 && num !== 1) {
          invalidFields.push(col);
        } else if ((col === 'location_risk' || col === 'merchant_risk') && (num < 0 || num > 100)) {
          invalidFields.push(col);
        } else if (col === 'amount' && num < 0) {
          invalidFields.push(col);
        }
      } else if (col === 'transaction_type' && !VALID_TYPES.has(val)) {
        invalidFields.push(col);
      } else if (col === 'device_type' && !VALID_DEVICES.has(val)) {
        invalidFields.push(col);
      }
    }

    if (missingFields.length > 0) {
      rowsWithMissing++;
      totalMissingCells += missingFields.length;
    }
    if (invalidFields.length > 0) {
      rowsWithInvalid++;
      totalInvalidCells += invalidFields.length;
    }

    const amountRaw = cols[idx('amount')] ?? '';
    const amountVal = amountRaw !== '' ? Number(amountRaw) : NaN;
    const locRaw = cols[idx('location_risk')] ?? '';
    const merchRaw = cols[idx('merchant_risk')] ?? '';

    rows.push({
      transaction_id: txId,
      amount: Number.isFinite(amountVal) ? amountVal : null,
      transaction_type: cols[idx('transaction_type')] || null,
      device_type: cols[idx('device_type')] || null,
      location_risk:
        locRaw !== '' && Number.isFinite(Number(locRaw)) ? Number(locRaw) : null,
      merchant_risk:
        merchRaw !== '' && Number.isFinite(Number(merchRaw)) ? Number(merchRaw) : null,
      fraud: null,
      fraud_probability: null,
      risk_level: null,
      missing_fields: missingFields,
      invalid_fields: invalidFields,
    });
  }

  if (rows.length === 0) {
    return {
      headers,
      rows: [],
      errors: ['No valid transaction rows with transaction_id were found.'],
      quality: emptyQuality,
    };
  }

  return {
    headers,
    rows,
    errors: [],
    quality: {
      rowsWithMissing,
      rowsWithInvalid,
      totalMissingCells,
      totalInvalidCells,
    },
  };
}

export function BulkDetection({
  backend,
  onNavigate,
  onBatchCompleted,
}: BulkDetectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedHeaders, setParsedHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<BatchPredictionRow[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [quality, setQuality] = useState<DataQualitySummary>({
    rowsWithMissing: 0,
    rowsWithInvalid: 0,
    totalMissingCells: 0,
    totalInvalidCells: 0,
  });
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  const [batchMeta, setBatchMeta] = useState<Omit<BatchPredictResponse, 'predictions'> | null>(
    null
  );
  const [apiError, setApiError] = useState<string | null>(null);
  const [resultFilter, setResultFilter] = useState<'all' | 'fraud' | 'legit' | 'high_risk'>(
    'all'
  );
  const [searchId, setSearchId] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const hasModelPredictions = batchMeta !== null;

  const handleFile = async (file: File) => {
    setApiError(null);
    setBatchMeta(null);
    setUploadProgress(0);
    setResultFilter('all');
    setSearchId('');
    setPage(1);

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setSelectedFile(null);
      setRows([]);
      setValidationErrors(['Invalid file type. Please upload a .csv file.']);
      return;
    }

    const content = await file.text();
    const parsed = parseCsvRows(content);
    setSelectedFile(file);
    setParsedHeaders(parsed.headers);
    setRows(parsed.rows);
    setValidationErrors(parsed.errors);
    setQuality(parsed.quality);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleRunBatchInference = async () => {
    if (!selectedFile || validationErrors.length > 0) return;
    setProcessing(true);
    setApiError(null);
    setUploadProgress(15);

    try {
      const response = await fraudShieldApi.predictBatch(selectedFile, (pct) =>
        setUploadProgress(pct)
      );
      setRows(response.predictions);
      setBatchMeta({
        total_rows: response.total_rows,
        fraud_count: response.fraud_count,
        legitimate_count: response.legitimate_count,
        fraud_rate: response.fraud_rate,
        high_risk_count: response.high_risk_count,
        model_version: response.model_version,
        processed_at: response.processed_at,
      });
      setPage(1);
      onBatchCompleted?.();
    } catch (err) {
      setUploadProgress(0);
      if (err instanceof BackendConnectionError) {
        setApiError(err.message);
      } else {
        setApiError('Failed to execute batch inference on FastAPI backend.');
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleDownloadSampleTemplate = () => {
    const csv = buildSampleTestCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample_test_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPredictions = () => {
    if (!hasModelPredictions) return;
    const header = 'transaction_id,fraud';
    const lines = rows.map(
      (r) => `${sanitizeCsvCell(r.transaction_id)},${r.fraud === 1 ? 1 : 0}`
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'predictions.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDetailedReport = () => {
    if (!hasModelPredictions || !batchMeta) return;
    const header =
      'transaction_id,fraud,fraud_probability,risk_level,amount,transaction_type,device_type';
    const lines = rows.map((r) =>
      [
        sanitizeCsvCell(r.transaction_id),
        r.fraud === 1 ? 1 : 0,
        r.fraud_probability !== null && r.fraud_probability !== undefined
          ? r.fraud_probability.toFixed(6)
          : '',
        r.risk_level ?? '',
        r.amount !== null && r.amount !== undefined ? r.amount.toFixed(2) : '',
        sanitizeCsvCell(r.transaction_type ?? ''),
        sanitizeCsvCell(r.device_type ?? ''),
      ].join(',')
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'batch_analysis_report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleClear = () => {
    setSelectedFile(null);
    setParsedHeaders([]);
    setRows([]);
    setValidationErrors([]);
    setQuality({
      rowsWithMissing: 0,
      rowsWithInvalid: 0,
      totalMissingCells: 0,
      totalInvalidCells: 0,
    });
    setUploadProgress(0);
    setBatchMeta(null);
    setApiError(null);
    setResultFilter('all');
    setSearchId('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const summary = useMemo(() => {
    const fraudCount = rows.filter((r) => r.fraud === 1).length;
    const legitCount = rows.filter((r) => r.fraud === 0).length;
    const highRiskCount = rows.filter(
      (r) => r.risk_level === 'High' || r.risk_level === 'Critical'
    ).length;
    const fraudRatePct =
      rows.length > 0 && hasModelPredictions ? (fraudCount / rows.length) * 100 : 0;
    return {
      total: rows.length,
      fraudCount,
      legitCount,
      highRiskCount,
      fraudRatePct,
    };
  }, [rows, hasModelPredictions]);

  const filteredRows = useMemo(() => {
    const q = searchId.trim().toLowerCase();
    return rows.filter((r) => {
      if (resultFilter === 'fraud' && r.fraud !== 1) return false;
      if (resultFilter === 'legit' && r.fraud !== 0) return false;
      if (
        resultFilter === 'high_risk' &&
        r.risk_level !== 'High' &&
        r.risk_level !== 'Critical'
      ) {
        return false;
      }
      if (q && !r.transaction_id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, resultFilter, searchId]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#202938]">
            Bulk Detection
          </h1>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Upload a CSV file containing <span className="font-mono text-[#202938]">transaction_id</span> and 13 transaction features to run batch scoring and export <span className="font-mono text-[#202938]">predictions.csv</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSampleTemplate}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#315E91]" />
          <span>Sample test.csv</span>
        </button>
      </div>

      {/* Simple Bordered CSV Upload Area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`border border-dashed rounded-lg p-7 text-center transition-colors ${
          dragActive
            ? 'border-[#315E91] bg-[#EEF3F8]'
            : 'border-[#D1D5DB] bg-[#FFFFFF] hover:border-[#9CA3AF]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
          className="hidden"
        />

        <h2 className="text-[15px] font-semibold text-[#202938]">
          {selectedFile ? selectedFile.name : 'Drop CSV file here or select from your computer'}
        </h2>
        <p className="text-[13px] text-[#6B7280] mt-1 max-w-lg mx-auto">
          {selectedFile
            ? `${(selectedFile.size / 1024).toFixed(1)} KB · ${rows.length.toLocaleString()} parsed row(s) · ${parsedHeaders.length} column(s)`
            : 'Requires .csv format (up to 15 MB) with all 14 schema columns. Row ordering is preserved on export.'}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 text-[13px] font-medium text-[#202938] bg-[#FFFFFF] hover:bg-[#F7F8FA] border border-[#E5E7EB] rounded-md transition-colors cursor-pointer"
          >
            Choose CSV File
          </button>
          {selectedFile && validationErrors.length === 0 && (
            <button
              type="button"
              disabled={processing || quality.rowsWithInvalid > 0}
              onClick={() => void handleRunBatchInference()}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium text-[#FFFFFF] bg-[#315E91] hover:bg-[#284E79] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
            >
              {processing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>Run Batch Detection</span>
              )}
            </button>
          )}
          {selectedFile && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[12px] text-[#6B7280] hover:text-[#C44545] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {(processing || uploadProgress > 0) && (
          <div className="mt-5 max-w-md mx-auto text-left">
            <div className="flex items-center justify-between text-[12px] text-[#6B7280] mb-1.5">
              <span>Processing status</span>
              <span className="tabular-nums font-medium text-[#202938]">
                {uploadProgress}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-[#E5E7EB] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#315E91] transition-[width] duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <div className="p-4 rounded-lg bg-[#FDF2F2] border border-[#F3D2D2] text-[13px] text-[#C44545] space-y-1">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>CSV Schema Validation Failed</span>
          </div>
          {validationErrors.map((err) => (
            <p key={err} className="text-[12px] text-[#202938]">
              {err}
            </p>
          ))}
        </div>
      )}

      {/* Pre-upload Audit */}
      {rows.length > 0 && !hasModelPredictions && (
        <div
          className={`p-4 rounded-lg border text-[13px] flex items-start gap-2.5 ${
            quality.rowsWithInvalid > 0
              ? 'bg-[#FDF2F2] border-[#F3D2D2] text-[#202938]'
              : quality.rowsWithMissing > 0
                ? 'bg-[#FEF9EE] border-[#F3E2BA] text-[#202938]'
                : 'bg-[#F1F8F5] border-[#CBE6D9] text-[#202938]'
          }`}
        >
          {quality.rowsWithInvalid > 0 ? (
            <AlertCircle className="w-4 h-4 text-[#C44545] shrink-0 mt-0.5" />
          ) : quality.rowsWithMissing > 0 ? (
            <AlertTriangle className="w-4 h-4 text-[#B7791F] shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#27845B] shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-medium">
              Staged {rows.length.toLocaleString()} row(s)
            </p>
            <p className="text-[12px] text-[#6B7280] mt-0.5 leading-relaxed">
              {quality.rowsWithInvalid > 0
                ? `${quality.rowsWithInvalid} row(s) contain ${quality.totalInvalidCells} invalid value(s). Correct invalid values before submitting.`
                : quality.rowsWithMissing > 0
                  ? `All 14 columns verified. ${quality.rowsWithMissing} row(s) have ${quality.totalMissingCells} missing cell(s) that the backend pipeline will impute automatically.`
                  : 'All 14 required columns verified with zero missing or invalid values.'}
            </p>
          </div>
        </div>
      )}

      {/* Backend Error */}
      {apiError && (
        <div className="p-4 rounded-lg bg-[#FEF9EE] border border-[#F3E2BA] text-[13px] space-y-2">
          <div className="flex items-center gap-2 font-medium text-[#B7791F]">
            <ServerOff className="w-4 h-4 shrink-0" />
            <span>FastAPI Batch Endpoint Unavailable</span>
          </div>
          <p className="text-[12px] text-[#202938] leading-relaxed">{apiError}</p>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="text-[12px] font-medium text-[#315E91] hover:underline cursor-pointer"
          >
            Open Settings
          </button>
        </div>
      )}

      {/* Summary & Results Table */}
      {rows.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4">
              <div className="text-[12px] text-[#6B7280]">Validated Rows</div>
              <div className="mt-1.5 text-[20px] font-semibold text-[#202938] tabular-nums">
                {summary.total.toLocaleString()}
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4">
              <div className="text-[12px] text-[#6B7280]">Predicted Fraud</div>
              <div className="mt-1.5 text-[20px] font-semibold text-[#C44545] tabular-nums">
                {hasModelPredictions ? summary.fraudCount.toLocaleString() : '—'}
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4">
              <div className="text-[12px] text-[#6B7280]">Predicted Legitimate</div>
              <div className="mt-1.5 text-[20px] font-semibold text-[#27845B] tabular-nums">
                {hasModelPredictions ? summary.legitCount.toLocaleString() : '—'}
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-4">
              <div className="text-[12px] text-[#6B7280]">Fraud Rate</div>
              <div className="mt-1.5 text-[20px] font-semibold text-[#B7791F] tabular-nums">
                {hasModelPredictions ? `${summary.fraudRatePct.toFixed(2)}%` : '—'}
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg p-3.5 flex flex-col justify-center gap-2">
              <button
                type="button"
                disabled={!hasModelPredictions}
                onClick={handleDownloadPredictions}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors bg-[#315E91] text-[#FFFFFF] hover:bg-[#284E79] disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF] disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download predictions.csv</span>
              </button>
              <button
                type="button"
                disabled={!hasModelPredictions}
                onClick={handleDownloadDetailedReport}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors bg-[#FFFFFF] text-[#202938] hover:bg-[#F7F8FA] border border-[#E5E7EB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#6B7280]" />
                <span>Detailed Report CSV</span>
              </button>
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[14px]">
                <span className="font-semibold text-[#202938]">
                  {hasModelPredictions
                    ? `Results (${filteredRows.length.toLocaleString()})`
                    : `Staged Preview (${rows.length.toLocaleString()} rows)`}
                </span>
                {batchMeta?.model_version && (
                  <span className="text-[12px] text-[#6B7280]">
                    · {batchMeta.model_version}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchId}
                    onChange={(e) => {
                      setSearchId(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Filter transaction_id..."
                    aria-label="Filter batch rows by transaction ID"
                    className="pl-8 pr-2.5 py-1.5 bg-[#FFFFFF] border border-[#E5E7EB] focus:border-[#315E91] rounded-md text-[12px] text-[#202938] placeholder:text-[#6B7280] focus:outline-none"
                  />
                </div>

                {hasModelPredictions && (
                  <div className="inline-flex items-center p-0.5 bg-[#F7F8FA] border border-[#E5E7EB] rounded-md">
                    {(
                      [
                        { id: 'all', label: `All (${rows.length})` },
                        { id: 'fraud', label: `Fraud (${summary.fraudCount})` },
                        { id: 'legit', label: `Legitimate (${summary.legitCount})` },
                        { id: 'high_risk', label: `High/Crit (${summary.highRiskCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setResultFilter(tab.id);
                          setPage(1);
                        }}
                        className={`px-2.5 py-1 text-[12px] rounded transition-colors cursor-pointer ${
                          resultFilter === tab.id
                            ? 'bg-[#FFFFFF] text-[#315E91] font-medium border border-[#E5E7EB]'
                            : 'text-[#6B7280] hover:text-[#202938]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280] bg-[#F7F8FA]">
                    <th className="py-2.5 px-4">Transaction ID</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Device</th>
                    {!hasModelPredictions && <th className="py-2.5 px-4">Quality</th>}
                    <th className="py-2.5 px-4 text-right">Probability</th>
                    <th className="py-2.5 px-4">Risk Level</th>
                    <th className="py-2.5 px-4">Prediction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                  {paginatedRows.map((row, idx) => {
                    const hasInvalid = (row.invalid_fields?.length ?? 0) > 0;
                    const hasMissing = (row.missing_fields?.length ?? 0) > 0;
                    return (
                      <tr
                        key={`${row.transaction_id}-${idx}`}
                        className="hover:bg-[#F7F8FA]"
                      >
                        <td className="py-2.5 px-4 font-mono text-[12px] text-[#202938] whitespace-nowrap">
                          {row.transaction_id}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[#202938] tabular-nums whitespace-nowrap">
                          {row.amount !== null && row.amount !== undefined
                            ? `$${row.amount.toFixed(2)}`
                            : 'Missing'}
                        </td>
                        <td className="py-2.5 px-4 text-[#6B7280] whitespace-nowrap">
                          {row.transaction_type || 'Missing'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {row.device_type ? (
                            <span className="text-[#6B7280]">{row.device_type}</span>
                          ) : (
                            <span className="text-[#B7791F]">Missing</span>
                          )}
                        </td>
                        {!hasModelPredictions && (
                          <td className="py-2.5 px-4 text-[12px] whitespace-nowrap">
                            {hasInvalid ? (
                              <span className="text-[#C44545]">
                                Invalid: {row.invalid_fields?.join(', ')}
                              </span>
                            ) : hasMissing ? (
                              <span className="text-[#B7791F]">
                                Missing: {row.missing_fields?.join(', ')}
                              </span>
                            ) : (
                              <span className="text-[#27845B]">Valid</span>
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-4 text-right text-[#202938] tabular-nums whitespace-nowrap">
                          {row.fraud_probability !== null &&
                          row.fraud_probability !== undefined
                            ? `${(row.fraud_probability * 100).toFixed(1)}%`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {row.risk_level ? (
                            <RiskIndicator level={row.risk_level} />
                          ) : (
                            <span className="text-[#6B7280]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <PredictionLabel prediction={row.fraud} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[#E5E7EB] flex items-center justify-between text-[12px]">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-md bg-[#FFFFFF] border border-[#E5E7EB] text-[#202938] hover:bg-[#F7F8FA] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-[#6B7280] tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-md bg-[#FFFFFF] border border-[#E5E7EB] text-[#202938] hover:bg-[#F7F8FA] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
