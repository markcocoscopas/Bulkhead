import { useState, useEffect } from 'react';
import { Card, Alert, Badge } from '../components/ui';
import { verifyStage1, describeIntegrity } from '../integrity.js';

export default function TheWall({ project }) {
  const cbef = project.cbef;
  const items = cbef.step6.evidenceItems || [];
  const [integrity, setIntegrity] = useState(null);

  useEffect(() => {
    let cancelled = false;
    verifyStage1(project).then(r => { if (!cancelled) setIntegrity(r); });
    return () => { cancelled = true; };
  }, [project]);

  return (
    <div className="space-y-8">
      <div className="text-center py-8">
        <div className="text-6xl mb-4">⚡</div>
        <h2 className="text-3xl font-bold text-amber-300 mb-2">THE WALL</h2>
        <p className="text-amber-200/80 text-lg mb-1">Stage 1 is locked. Evidence is sealed.</p>
        <p className="text-gray-400 text-sm">The wall between evidence generation and hypothesis evaluation is enforced.</p>
      </div>

      <div className="max-w-2xl mx-auto space-y-4">
        <Card className="border-amber-600 bg-amber-950/20">
          <h3 className="font-semibold text-amber-300 mb-3">Stage 1 Seal</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">Locked at</span>
              <span className="text-gray-200">{cbef.lockedAt ? new Date(cbef.lockedAt).toLocaleString() : '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Evidence items sealed</span>
              <span className="text-gray-200">{items.length}</span>
            </div>
            <div className="flex justify-between items-start">
              <span className="text-gray-400">Integrity hash</span>
              <code className="text-xs text-amber-300 ml-4 text-right break-all">{cbef.lockedHash}</code>
            </div>
            <div className="flex justify-between items-start">
              <span className="text-gray-400">Integrity check</span>
              <span className={`text-xs ml-4 text-right ${integrity?.status === 'failed' || integrity?.status === 'missing_hash' ? 'text-red-400' : 'text-emerald-400'}`}>
                {integrity ? describeIntegrity(integrity) : 'Checking…'}
              </span>
            </div>
          </div>
        </Card>

        <Alert type="info">
          <strong>What the wall means:</strong> Evidence items were generated from constraint analysis, without knowledge of hypotheses. Hypotheses will now be generated without reference to the evidence scoring. The tool enforces this separation — neither stage can be modified once locked.
        </Alert>

        <Card>
          <h3 className="font-semibold text-gray-200 mb-3">Sealed Evidence Items ({items.length})</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {items.map(e => (
              <div key={e.id} className="flex items-start gap-3 py-2 border-b border-gray-700 last:border-0">
                <span className="font-mono text-xs text-indigo-400 shrink-0 mt-0.5">{e.id}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-200">{e.description}</p>
                  <p className="text-xs text-gray-500">{e.source}</p>
                </div>
                <Badge color="blue">{e.category}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <div className="text-center pt-4">
          <p className="text-gray-300 mb-2">Proceed to <strong className="text-violet-300">Stage 2 — Step 7</strong> to generate hypotheses.</p>
          <p className="text-xs text-gray-500">Use the navigation on the left to continue.</p>
        </div>
      </div>
    </div>
  );
}
