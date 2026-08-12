import { useState, useRef } from 'react';
import { Button, Alert } from './ui';

// Generic import panel: shows a download-template button, a file picker, a preview
// of how many rows were parsed, and a confirm button.
export default function ImportPanel({
  label,           // e.g. "constraints"
  accept = '.csv', // file extension filter
  onDownloadTemplate,
  onParse,         // (text) => parsed data (throws on error)
  onConfirm,       // (parsed) => void — called when user confirms
  preview,         // (parsed) => React node — short summary shown before confirm
  disabled = false,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState('');
  const [filename, setFilename] = useState('');
  const fileRef = useRef();

  const reset = () => { setParsed(null); setError(''); setFilename(''); if (fileRef.current) fileRef.current.value = ''; };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setError('');
    setParsed(null);
    try {
      const text = await file.text();
      const result = onParse(text);
      setParsed(result);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleConfirm = () => {
    if (!parsed) return;
    onConfirm(parsed);
    reset();
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-indigo-700/30 border border-indigo-600/60 text-indigo-300 hover:bg-indigo-700/60 hover:border-indigo-500 hover:text-indigo-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
      >
        <span className="text-base leading-none">↑</span> Import {label}
      </button>
    );
  }

  return (
    <div className="border border-indigo-700/50 bg-indigo-950/20 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-indigo-300">Import {label}</h4>
        <button onClick={() => { setOpen(false); reset(); }} className="text-gray-500 hover:text-gray-300 text-xs">✕ close</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {onDownloadTemplate && (
          <button
            onClick={() => { try { onDownloadTemplate(); } catch(e) { setError(e.message); } }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors"
          >
            ↓ Download template
          </button>
        )}
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-700 hover:bg-indigo-600 text-white cursor-pointer transition-colors">
          Choose file {accept !== '.csv' ? `(${accept})` : '(CSV)'}
          <input ref={fileRef} type="file" accept={accept} className="hidden" onChange={handleFile} />
        </label>
        {filename && <span className="text-xs text-gray-400 self-center">{filename}</span>}
      </div>

      {error && <Alert type="error">{error}</Alert>}

      {parsed && !error && (
        <>
          <div className="bg-gray-800 rounded-lg p-3 text-sm">
            {preview ? preview(parsed) : (
              <span className="text-gray-300">
                {Array.isArray(parsed) ? `${parsed.length} item(s) ready to import` : 'Data parsed successfully'}
              </span>
            )}
          </div>
          <Alert type="warn">
            This will <strong>replace</strong> any existing {label} in this step. This action cannot be undone.
          </Alert>
          <div className="flex gap-2">
            <Button onClick={handleConfirm} variant="primary" size="sm">Confirm import</Button>
            <Button onClick={() => { reset(); }} variant="ghost" size="sm">Clear</Button>
          </div>
        </>
      )}
    </div>
  );
}
