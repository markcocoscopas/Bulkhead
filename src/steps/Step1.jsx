import { useState } from 'react';
import { Card, Button, Input, Textarea, StepHeader, Alert } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { downloadStep1Template, importStep1 } from '../importEngine';

const CATEGORIES = [
  { value: 'material', label: 'Material' },
  { value: 'labour', label: 'Labour' },
  { value: 'time', label: 'Time' },
  { value: 'logistical', label: 'Logistical' },
  { value: 'environmental', label: 'Environmental' },
  { value: 'technological', label: 'Technological' },
];

export default function Step1({ project, onUpdate }) {
  const s = project.cbef.step1;
  const locked = s.locked;

  const update = (field, val) => {
    if (locked) return;
    onUpdate({
      ...project,
      cbef: { ...project.cbef, step1: { ...s, [field]: val } },
    });
  };

  const handleLock = () => {
    if (!s.domain || !s.claim) return;
    const confirmedAt = Date.now();
    onUpdate({
      ...project,
      cbef: { ...project.cbef, step1: { ...s, locked: true, confirmedAt } },
      auditLog: [...project.auditLog, { ts: confirmedAt, action: 'Step 1 locked', detail: s.claim.slice(0, 80) }],
    });
  };

  const canLock = s.domain.trim() && s.claim.trim() && s.scopeIncluded.trim();

  const handleImport = (data) => {
    if (locked) return;
    onUpdate({
      ...project,
      cbef: { ...project.cbef, step1: { ...s, ...data } },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={1} title="Problem Bounding" locked={locked} stage={1} />
        {!locked && (
          <ImportPanel
            label="problem statement"
            accept=".json"
            onDownloadTemplate={downloadStep1Template}
            onParse={importStep1}
            onConfirm={handleImport}
            preview={d => <span className="text-gray-300">Claim: <em>{d.claim?.slice(0, 80)}…</em></span>}
          />
        )}
      </div>

      {locked && (
        <Alert type="success">
          Step 1 is locked. The problem statement cannot be modified. Locked at {new Date(s.confirmedAt).toLocaleString()}.
        </Alert>
      )}

      <Card>
        <div className="space-y-4">
          <Input
            label="Domain / Subject"
            value={s.domain}
            onChange={v => update('domain', v)}
            placeholder="e.g. Fourth Dynasty pyramid construction"
            required
          />
          <Textarea
            label="Claim under evaluation"
            value={s.claim}
            onChange={v => update('claim', v)}
            placeholder="State the specific claim you are evaluating…"
            rows={3}
            required
          />
          <Textarea
            label="Scope — what is included"
            value={s.scopeIncluded}
            onChange={v => update('scopeIncluded', v)}
            placeholder="What falls within the scope of this evaluation?"
            rows={2}
            required
          />
          <Textarea
            label="Scope — what is excluded"
            value={s.scopeExcluded}
            onChange={v => update('scopeExcluded', v)}
            placeholder="What is explicitly out of scope?"
            rows={2}
          />
          <Input
            label="Source restriction"
            value={s.sourceRestriction}
            onChange={v => update('sourceRestriction', v)}
            placeholder="e.g. Orthodox published sources only"
          />
        </div>
      </Card>

      {!locked && (
        <div className="flex justify-end">
          <Button onClick={handleLock} disabled={!canLock}>
            Confirm and Lock Step 1 →
          </Button>
        </div>
      )}

      {!canLock && !locked && (
        <Alert type="warn">Domain, claim, and included scope are required before locking.</Alert>
      )}
    </div>
  );
}
