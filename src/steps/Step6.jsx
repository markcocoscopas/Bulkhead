import { useState } from 'react';
import { Card, Button, Input, Select, StepHeader, Alert, Badge } from '../components/ui';
import { addAuditEntry } from '../db';
import { computeStage1Hash, STAGE1_HASH_SCOPE } from '../integrity.js';
import ImportPanel from '../components/ImportPanel';
import { downloadStep6Template, importStep6 } from '../importEngine';
import { exportStep6CSV } from '../export';

const CATEGORIES = [
  { value: 'material', label: 'Material throughput' },
  { value: 'labour', label: 'Labour capacity' },
  { value: 'time', label: 'Timeline' },
  { value: 'logistical', label: 'Logistical' },
  { value: 'environmental', label: 'Environmental' },
  { value: 'technological', label: 'Technological' },
  { value: 'negative', label: 'Negative evidence' },
  { value: 'convergent', label: 'Convergent constraint' },
  { value: 'other', label: 'Other' },
];

const CONFIDENCE = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const CONF_COLORS = { high: 'green', medium: 'amber', low: 'red' };

function emptyItem(n) {
  return { id: `CBEF-${String(n).padStart(3, '0')}`, description: '', source: '', category: 'material', confidence: 'medium' };
}

export default function Step6({ project, onUpdate }) {
  const s = project.cbef.step6;
  const locked = project.cbef.locked;
  const step3Locked = project.cbef.step3.locked;
  const [editing, setEditing] = useState(null);

  const setItems = (items) => {
    onUpdate({ ...project, cbef: { ...project.cbef, step6: { ...s, evidenceItems: items } } });
  };

  const addItem = () => {
    const item = emptyItem((s.evidenceItems?.length || 0) + 1);
    setItems([...(s.evidenceItems || []), item]);
    setEditing(item.id);
  };

  const updateItem = (id, field, val) => {
    setItems((s.evidenceItems || []).map(e => e.id === id ? { ...e, [field]: val } : e));
  };

  const removeItem = (id) => {
    setItems((s.evidenceItems || []).filter(e => e.id !== id));
    if (editing === id) setEditing(null);
  };

  const handleLock = async () => {
    const now = Date.now();
    const preLocked = {
      ...project,
      cbef: { ...project.cbef, step6: { ...s, locked: true } },
    };
    const hash = await computeStage1Hash(preLocked);
    const withHash = {
      ...preLocked,
      cbef: { ...preLocked.cbef, locked: true, lockedAt: now, lockedHash: hash, lockedHashScope: STAGE1_HASH_SCOPE },
    };
    const withAudit = addAuditEntry(withHash, 'Stage 1 (CBEF) LOCKED — THE WALL', `hash: ${hash.slice(0, 16)}… | ${s.evidenceItems?.length || 0} evidence items`);
    onUpdate(withAudit);
  };

  const canLock = (s.evidenceItems?.length || 0) > 0 && (s.evidenceItems || []).every(e => e.description.trim() && e.source.trim());

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={6} title="Evidence Item Generation" locked={locked} stage={1} />
        <div className="flex items-center gap-2">
          {(s.evidenceItems || []).length > 0 && (
            <button
              onClick={() => { try { exportStep6CSV(project); } catch (e) { alert(e.message); } }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700/30 border border-emerald-600/60 text-emerald-300 hover:bg-emerald-700/60 hover:border-emerald-500 hover:text-emerald-100 transition-colors"
            >
              <span className="text-base leading-none">↓</span> Export CSV
            </button>
          )}
          {!locked && (
            <ImportPanel
            label="evidence items"
            onDownloadTemplate={downloadStep6Template}
            onParse={text => importStep6(text, 0)}
            onConfirm={imported => setItems(imported)}
            preview={d => (
              <ul className="text-xs text-gray-300 space-y-0.5">
                {d.slice(0, 4).map((e, i) => <li key={i}><span className="text-indigo-400">{e.id}</span> {e.description.slice(0, 60)}{e.description.length > 60 ? '…' : ''}</li>)}
                {d.length > 4 && <li className="text-gray-500">…and {d.length - 4} more</li>}
              </ul>
            )}
          />
          )}
        </div>
      </div>

      {!step3Locked && <Alert type="warn">Complete Steps 3–5 before generating evidence items.</Alert>}

      {locked && (
        <Alert type="success">
          Stage 1 is permanently locked. {s.evidenceItems?.length || 0} evidence items sealed.
          Hash: <code className="ml-2 text-xs bg-gray-800 px-2 py-0.5 rounded">{project.cbef.lockedHash?.slice(0, 32)}…</code>
        </Alert>
      )}

      {step3Locked && (
        <>
          {!locked && (
            <Alert type="warn">
              <strong>Important:</strong> Once you lock Step 6, Stage 1 closes permanently. Evidence items cannot be modified after this point. Hypotheses must be generated <em>before</em> reviewing evidence.
            </Alert>
          )}

          <div className="space-y-3">
            {(s.evidenceItems || []).map(e => (
              <Card key={e.id} className={editing === e.id ? 'border-indigo-600' : ''}>
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-mono text-xs text-indigo-400">{e.id}</span>
                      <Badge color={CONF_COLORS[e.confidence]}>{e.confidence} confidence</Badge>
                      <Badge color="blue">{e.category}</Badge>
                    </div>
                    <p className="text-sm text-gray-200">{e.description || <span className="italic text-gray-500">No description yet</span>}</p>
                    {e.source && <p className="text-xs text-gray-400 mt-1">Source: {e.source}</p>}
                  </div>
                  {!locked && (
                    <div className="flex gap-2 ml-3 shrink-0">
                      <button onClick={() => setEditing(editing === e.id ? null : e.id)} className="text-gray-400 hover:text-white text-sm">
                        {editing === e.id ? 'Done' : 'Edit'}
                      </button>
                      <button onClick={() => removeItem(e.id)} className="text-red-400 hover:text-red-300 text-sm">✕</button>
                    </div>
                  )}
                </div>

                {editing === e.id && !locked && (
                  <div className="mt-4 pt-4 border-t border-gray-700 space-y-3">
                    <div>
                      <label className="text-sm font-medium text-gray-300 block mb-1">Description <span className="text-red-400">*</span></label>
                      <textarea
                        value={e.description}
                        onChange={ev => updateItem(e.id, 'description', ev.target.value)}
                        rows={3}
                        className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                        placeholder="Describe this evidence item precisely…"
                      />
                    </div>
                    <Input label="Source citation" value={e.source} onChange={v => updateItem(e.id, 'source', v)} placeholder="Author, year, page…" required />
                    <div className="grid grid-cols-2 gap-3">
                      <Select label="Category" value={e.category} onChange={v => updateItem(e.id, 'category', v)} options={CATEGORIES} />
                      <Select label="Confidence" value={e.confidence} onChange={v => updateItem(e.id, 'confidence', v)} options={CONFIDENCE} />
                    </div>
                  </div>
                )}
              </Card>
            ))}
          </div>

          {!locked && (
            <Button onClick={addItem} variant="secondary">+ Add Evidence Item</Button>
          )}

          {!locked && (s.evidenceItems?.length || 0) > 0 && (
            <div className="pt-6 border-t-2 border-amber-600/50">
              <Card className="border-amber-600 bg-amber-950/20">
                <h3 className="text-lg font-bold text-amber-300 mb-2">⚡ Proceed to THE WALL</h3>
                <p className="text-sm text-amber-200 mb-4">
                  Locking Stage 1 is permanent and irreversible. Once locked, evidence items are sealed and Stage 2 begins. Ensure all evidence items have descriptions and source citations.
                </p>
                {!canLock && <Alert type="warn">All evidence items must have descriptions and source citations before locking.</Alert>}
                <div className="mt-4">
                  <Button variant="wall" onClick={handleLock} disabled={!canLock} size="lg">
                    Lock Stage 1 and Proceed to THE WALL
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
