import { useState } from 'react';
import { Card, Button, Input, Textarea, Select, StepHeader, Alert, Badge } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { downloadStep2Template, importStep2 } from '../importEngine';
import { exportStep2CSV } from '../export';

const CATEGORIES = [
  { value: 'material', label: 'Material' },
  { value: 'labour', label: 'Labour' },
  { value: 'time', label: 'Time' },
  { value: 'logistical', label: 'Logistical' },
  { value: 'environmental', label: 'Environmental' },
  { value: 'technological', label: 'Technological' },
];

const CATEGORY_COLORS = { material: 'blue', labour: 'green', time: 'amber', logistical: 'purple', environmental: 'green', technological: 'blue' };

function empty() {
  return { id: crypto.randomUUID(), name: '', description: '', unit: '', category: 'material', conservative: { value: '', source: '' }, central: { value: '', source: '' }, aggressive: { value: '', source: '' } };
}

export default function Step2({ project, onUpdate }) {
  const s = project.cbef.step2;
  const locked = s.locked;
  const step1Locked = project.cbef.step1.locked;
  const [editing, setEditing] = useState(null);

  const setConstraints = (constraints) => {
    onUpdate({ ...project, cbef: { ...project.cbef, step2: { ...s, constraints } } });
  };

  const addConstraint = () => {
    const c = empty();
    setConstraints([...s.constraints, c]);
    setEditing(c.id);
  };

  const updateConstraint = (id, field, val) => {
    setConstraints(s.constraints.map(c => c.id === id ? { ...c, [field]: val } : c));
  };

  const updateParam = (id, scenario, field, val) => {
    setConstraints(s.constraints.map(c => c.id === id ? { ...c, [scenario]: { ...c[scenario], [field]: val } } : c));
  };

  const removeConstraint = (id) => {
    setConstraints(s.constraints.filter(c => c.id !== id));
    if (editing === id) setEditing(null);
  };

  const handleLock = () => {
    const now = Date.now();
    onUpdate({
      ...project,
      cbef: { ...project.cbef, step2: { ...s, locked: true } },
      auditLog: [...project.auditLog, { ts: now, action: 'Step 2 locked', detail: `${s.constraints.length} constraints` }],
    });
  };

  const canLock = s.constraints.length > 0 && s.constraints.every(c => c.name.trim() && c.unit.trim());

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={2} title="Constraint Identification" locked={locked} stage={1} />
        <div className="flex items-center gap-2">
          {s.constraints.length > 0 && (
            <button
              onClick={() => { try { exportStep2CSV(project); } catch (e) { alert(e.message); } }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700/30 border border-emerald-600/60 text-emerald-300 hover:bg-emerald-700/60 hover:border-emerald-500 hover:text-emerald-100 transition-colors"
            >
              <span className="text-base leading-none">↓</span> Export CSV
            </button>
          )}
          {!locked && (
            <ImportPanel
              label="constraints"
              onDownloadTemplate={downloadStep2Template}
              onParse={text => importStep2(text)}
              onConfirm={imported => setConstraints(imported)}
              preview={d => (
                <ul className="text-xs text-gray-300 space-y-0.5">
                  {d.slice(0, 5).map((c, i) => <li key={i}>C{i+1}: {c.name} [{c.category}]</li>)}
                  {d.length > 5 && <li className="text-gray-500">…and {d.length - 5} more</li>}
                </ul>
              )}
            />
          )}
        </div>
      </div>

      {!step1Locked && <Alert type="warn">Complete and lock Step 1 before adding constraints.</Alert>}

      {locked && <Alert type="success">Step 2 is locked. {s.constraints.length} constraints recorded.</Alert>}

      <div className="space-y-3">
        {s.constraints.map(c => (
          <ConstraintCard
            key={c.id}
            c={c}
            open={editing === c.id}
            locked={locked}
            onToggle={() => setEditing(editing === c.id ? null : c.id)}
            onUpdate={(field, val) => updateConstraint(c.id, field, val)}
            onRemove={() => removeConstraint(c.id)}
          />
        ))}
      </div>

      {!locked && step1Locked && (
        <Button onClick={addConstraint} variant="secondary">+ Add Constraint</Button>
      )}

      {!locked && step1Locked && s.constraints.length > 0 && (
        <div className="flex justify-end gap-3 pt-4 border-t border-gray-700">
          {!canLock && <p className="text-sm text-amber-400 self-center">All constraints need a name and unit before locking.</p>}
          <Button onClick={handleLock} disabled={!canLock}>
            Lock Step 2 →
          </Button>
        </div>
      )}
    </div>
  );
}

function ConstraintCard({ c, open, locked, onToggle, onUpdate, onRemove }) {
  return (
    <Card>
      <div className="flex items-center justify-between cursor-pointer" onClick={onToggle}>
        <div className="flex items-center gap-3">
          <Badge color={CATEGORY_COLORS[c.category] || 'gray'}>{c.category}</Badge>
          <span className="font-medium text-gray-100">{c.name || <span className="italic text-gray-500">Unnamed constraint</span>}</span>
          <span className="text-gray-500 text-sm">{c.unit && `[${c.unit}]`}</span>
        </div>
        <div className="flex items-center gap-2">
          {!locked && <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="text-red-400 hover:text-red-300 text-sm">✕</button>}
          <span className="text-gray-400 text-sm">{open ? '▲' : '▼'}</span>
        </div>
      </div>

      {open && (
        <div className="mt-4 space-y-3 pt-4 border-t border-gray-700">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Name" value={c.name} onChange={v => onUpdate('name', v)} required placeholder="e.g. Labour availability" />
            <Select label="Category" value={c.category} onChange={v => onUpdate('category', v)} options={CATEGORIES} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Unit of measurement" value={c.unit} onChange={v => onUpdate('unit', v)} placeholder="e.g. workers × days/year" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-300 block mb-1">Description</label>
            <textarea
              value={c.description}
              onChange={e => onUpdate('description', e.target.value)}
              rows={2}
              placeholder="Describe what this constraint measures…"
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2">
            {['conservative', 'central', 'aggressive'].map(scenario => (
              <div key={scenario} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{scenario}</p>
                <input
                  value={c[scenario]?.value || ''}
                  onChange={e => { const el = e; onUpdate(scenario, { ...c[scenario], value: el.target.value }); }}
                  placeholder="Value"
                  className="w-full bg-gray-800 border border-gray-600 rounded-lg px-2 py-1.5 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <input
                  value={c[scenario]?.source || ''}
                  onChange={e => onUpdate(scenario, { ...c[scenario], source: e.target.value })}
                  placeholder="Source citation"
                  className="w-full bg-gray-800 border border-gray-600 rounded-lg px-2 py-1.5 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
