import { useState } from 'react';
import { Card, Button, Input, Select, StepHeader, Alert, Badge } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { downloadStep8Template, importStep8 } from '../importEngine';
import { exportStep8CSV } from '../export';

const CATEGORIES = [
  { value: 'empirical', label: 'Empirical measurement' },
  { value: 'archaeological', label: 'Archaeological data' },
  { value: 'negative', label: 'Negative evidence' },
  { value: 'textual', label: 'Textual / documentary' },
  { value: 'contested', label: 'Contested / disputed' },
  { value: 'comparative', label: 'Comparative' },
  { value: 'other', label: 'Other' },
];

function emptyItem(n) {
  return { id: `E-${String(n).padStart(3, '0')}`, description: '', source: '', category: 'empirical', contested: false, correlationClusterId: '' };
}

function emptyCluster(n) {
  return { id: `CL-${n}`, label: '', items: [], rationale: '' };
}

export default function Step8({ project, onUpdate }) {
  const s = project.ach.step8;
  const step7Locked = project.ach.step7.locked;
  const [editingItem, setEditingItem] = useState(null);
  const [showCluster, setShowCluster] = useState(false);
  const [clusterDraft, setClusterDraft] = useState(null);

  const allEvidence = [...(project.cbef.step6.evidenceItems || []), ...(s.additionalEvidence || [])];

  const setEvidence = (items) => onUpdate({ ...project, ach: { ...project.ach, step8: { ...s, additionalEvidence: items } } });
  const setClusters = (clusters) => onUpdate({ ...project, ach: { ...project.ach, step8: { ...s, correlationClusters: clusters } } });

  const addItem = () => {
    const item = emptyItem((s.additionalEvidence?.length || 0) + 1);
    setEvidence([...(s.additionalEvidence || []), item]);
    setEditingItem(item.id);
  };

  const updateItem = (id, field, val) => setEvidence((s.additionalEvidence || []).map(e => e.id === id ? { ...e, [field]: val } : e));
  const removeItem = (id) => { setEvidence((s.additionalEvidence || []).filter(e => e.id !== id)); if (editingItem === id) setEditingItem(null); };

  const addCluster = () => {
    setClusterDraft(emptyCluster((s.correlationClusters?.length || 0) + 1));
    setShowCluster(true);
  };

  const saveCluster = () => {
    if (!clusterDraft.label || clusterDraft.items.length < 2) return;
    const updated = clusterDraft.editing
      ? (s.correlationClusters || []).map(c => c.id === clusterDraft.id ? clusterDraft : c)
      : [...(s.correlationClusters || []), clusterDraft];
    setClusters(updated);
    setClusterDraft(null);
    setShowCluster(false);
  };

  const toggleClusterItem = (id) => {
    const items = clusterDraft.items.includes(id)
      ? clusterDraft.items.filter(i => i !== id)
      : [...clusterDraft.items, id];
    setClusterDraft({ ...clusterDraft, items });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={8} title="Additional Evidence Items" locked={false} stage={2} />
        <div className="flex items-center gap-2">
          {(s.additionalEvidence || []).length > 0 && (
            <button
              onClick={() => { try { exportStep8CSV(project); } catch (e) { alert(e.message); } }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700/30 border border-emerald-600/60 text-emerald-300 hover:bg-emerald-700/60 hover:border-emerald-500 hover:text-emerald-100 transition-colors"
            >
              <span className="text-base leading-none">↓</span> Export CSV
            </button>
          )}
          <ImportPanel
            label="additional evidence"
            onDownloadTemplate={downloadStep8Template}
            onParse={text => importStep8(text, 0)}
            onConfirm={imported => setEvidence(imported)}
            preview={d => (
              <ul className="text-xs text-gray-300 space-y-0.5">
                {d.slice(0, 4).map((e, i) => (
                  <li key={i}>
                    <span className="text-violet-400">{e.id}</span>{e.contested ? ' [contested]' : ''} {e.description.slice(0, 55)}{e.description.length > 55 ? '…' : ''}
                  </li>
                ))}
                {d.length > 4 && <li className="text-gray-500">…and {d.length - 4} more</li>}
              </ul>
            )}
          />
        </div>
      </div>

      {!step7Locked && <Alert type="warn">Lock Step 7 before adding additional evidence.</Alert>}

      {step7Locked && (
        <>
          <Alert type="info">
            Add empirical, archaeological, negative, or contested evidence items not derived from the CBEF analysis. CBEF items are shown below for reference but cannot be modified.
          </Alert>

          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-2">CBEF-Derived Items (locked)</h3>
            <div className="space-y-2">
              {(project.cbef.step6.evidenceItems || []).map(e => (
                <div key={e.id} className="flex items-center gap-3 py-2 px-3 bg-gray-800/50 rounded-lg border border-indigo-900/50">
                  <span className="font-mono text-xs text-indigo-400 shrink-0">{e.id}</span>
                  <p className="text-sm text-gray-300 flex-1 truncate">{e.description}</p>
                  <Badge color="blue">{e.category}</Badge>
                </div>
              ))}
              {(project.cbef.step6.evidenceItems || []).length === 0 && (
                <p className="text-sm text-gray-500 italic">No CBEF items.</p>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-violet-400 uppercase tracking-wide mb-2">Additional Evidence</h3>
            <div className="space-y-3">
              {(s.additionalEvidence || []).map(e => (
                <Card key={e.id} className={editingItem === e.id ? 'border-violet-600' : ''}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-xs text-violet-400">{e.id}</span>
                        {e.contested && <Badge color="red">Contested</Badge>}
                        <Badge color="gray">{e.category}</Badge>
                        {e.correlationClusterId && <Badge color="amber">Cluster: {e.correlationClusterId}</Badge>}
                      </div>
                      <p className="text-sm text-gray-200">{e.description || <span className="italic text-gray-500">No description</span>}</p>
                      {e.source && <p className="text-xs text-gray-400 mt-1">{e.source}</p>}
                    </div>
                    <div className="flex gap-2 ml-3 shrink-0">
                      <button onClick={() => setEditingItem(editingItem === e.id ? null : e.id)} className="text-gray-400 hover:text-white text-sm">
                        {editingItem === e.id ? 'Done' : 'Edit'}
                      </button>
                      <button onClick={() => removeItem(e.id)} className="text-red-400 hover:text-red-300 text-sm">✕</button>
                    </div>
                  </div>

                  {editingItem === e.id && (
                    <div className="mt-4 pt-4 border-t border-gray-700 space-y-3">
                      <div>
                        <label className="text-sm font-medium text-gray-300 block mb-1">Description <span className="text-red-400">*</span></label>
                        <textarea
                          value={e.description}
                          onChange={ev => updateItem(e.id, 'description', ev.target.value)}
                          rows={2}
                          className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-violet-500 resize-y"
                        />
                      </div>
                      <Input label="Source citation" value={e.source} onChange={v => updateItem(e.id, 'source', v)} />
                      <div className="grid grid-cols-2 gap-3">
                        <Select label="Category" value={e.category} onChange={v => updateItem(e.id, 'category', v)} options={CATEGORIES} />
                        <Input label="Correlation cluster ID (optional)" value={e.correlationClusterId || ''} onChange={v => updateItem(e.id, 'correlationClusterId', v)} placeholder="e.g. CL-1" />
                      </div>
                      <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                        <input type="checkbox" checked={e.contested} onChange={ev => updateItem(e.id, 'contested', ev.target.checked)} className="w-4 h-4 accent-red-500" />
                        Flag as contested / disputed evidence
                      </label>
                    </div>
                  )}
                </Card>
              ))}
            </div>
            <Button onClick={addItem} variant="secondary" className="mt-3">+ Add Evidence Item</Button>
          </div>

          <div className="pt-4 border-t border-gray-700">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-amber-400 uppercase tracking-wide">Correlated Evidence Clusters</h3>
              <Button onClick={addCluster} variant="secondary" size="sm">+ Add Cluster</Button>
            </div>

            {(s.correlationClusters || []).length === 0 && (
              <p className="text-sm text-gray-500 italic">No clusters defined. Items are treated as independent.</p>
            )}

            {(s.correlationClusters || []).map(cl => (
              <Card key={cl.id} className="border-amber-800/50 mb-2">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge color="amber">{cl.id}</Badge>
                      <span className="font-medium text-gray-200">{cl.label}</span>
                    </div>
                    <p className="text-sm text-gray-400 mt-1">Items: {cl.items.join(', ')}</p>
                    {cl.rationale && <p className="text-xs text-gray-500 mt-1">{cl.rationale}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setClusterDraft({ ...cl, editing: true }); setShowCluster(true); }} className="text-gray-400 hover:text-white text-sm">Edit</button>
                    <button onClick={() => setClusters((s.correlationClusters || []).filter(c => c.id !== cl.id))} className="text-red-400 hover:text-red-300 text-sm">✕</button>
                  </div>
                </div>
              </Card>
            ))}

            {showCluster && clusterDraft && (
              <Card className="border border-amber-600 mt-3">
                <h3 className="font-semibold text-amber-300 mb-3">{clusterDraft.editing ? 'Edit Cluster' : 'New Correlation Cluster'}</h3>
                <div className="space-y-3">
                  <Input label="Cluster label" value={clusterDraft.label} onChange={v => setClusterDraft({ ...clusterDraft, label: v })} placeholder="e.g. Transport evidence cluster" />
                  <div>
                    <label className="text-sm font-medium text-gray-300 block mb-2">Select correlated items (min 2)</label>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {allEvidence.map(e => (
                        <label key={e.id} className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer py-1">
                          <input type="checkbox" checked={clusterDraft.items.includes(e.id)} onChange={() => toggleClusterItem(e.id)} className="w-4 h-4 accent-amber-500" />
                          <span className="font-mono text-xs text-indigo-400 w-20 shrink-0">{e.id}</span>
                          <span className="truncate">{e.description}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-300 block mb-1">Rationale for clustering</label>
                    <textarea value={clusterDraft.rationale} onChange={e => setClusterDraft({ ...clusterDraft, rationale: e.target.value })} rows={2} className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-y" placeholder="Why are these items correlated?" />
                  </div>
                  <div className="flex gap-3">
                    <Button onClick={saveCluster} disabled={clusterDraft.items.length < 2 || !clusterDraft.label}>Save Cluster</Button>
                    <Button variant="ghost" onClick={() => { setShowCluster(false); setClusterDraft(null); }}>Cancel</Button>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}
