import { Card, Button, StepHeader, Alert, Badge } from '../components/ui';

export default function Step3({ project, onUpdate }) {
  const s = project.cbef.step3;
  const locked = s.locked;
  const step2Locked = project.cbef.step2.locked;
  const constraints = project.cbef.step2.constraints || [];

  const allParametersComplete = constraints.every(c =>
    c.conservative?.value && c.conservative?.source &&
    c.central?.value && c.central?.source &&
    c.aggressive?.value && c.aggressive?.source
  );

  const handleLock = () => {
    const now = Date.now();
    onUpdate({
      ...project,
      cbef: { ...project.cbef, step3: { ...s, locked: true } },
      auditLog: [...project.auditLog, { ts: now, action: 'Step 3 locked', detail: 'Parameters confirmed' }],
    });
  };

  return (
    <div className="space-y-6">
      <StepHeader number={3} title="Parameter Estimation" locked={locked} stage={1} />

      {!step2Locked && <Alert type="warn">Complete and lock Step 2 before reviewing parameters.</Alert>}

      {locked && <Alert type="success">Step 3 is locked. All parameters confirmed.</Alert>}

      {step2Locked && constraints.length === 0 && (
        <Alert type="warn">No constraints found. Add constraints in Step 2 first.</Alert>
      )}

      {step2Locked && constraints.length > 0 && (
        <div className="space-y-4">
          <Alert type="info">
            Review the parameter estimates entered in Step 2. Each constraint requires Conservative, Central, and Aggressive values with source citations. Return to Step 2 to make corrections.
          </Alert>

          {constraints.map(c => (
            <Card key={c.id}>
              <div className="flex items-center gap-3 mb-4">
                <Badge color="blue">{c.category}</Badge>
                <span className="font-medium text-white">{c.name}</span>
                <span className="text-gray-400 text-sm">[{c.unit}]</span>
              </div>

              <div className="grid grid-cols-3 gap-4">
                {['conservative', 'central', 'aggressive'].map(scenario => {
                  const param = c[scenario] || {};
                  const ok = param.value && param.source;
                  return (
                    <div key={scenario} className={`rounded-lg p-3 border ${ok ? 'border-gray-600 bg-gray-800/50' : 'border-red-700 bg-red-950/20'}`}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">{scenario}</p>
                      <p className="text-sm text-gray-100 font-medium">{param.value || <span className="text-red-400 italic">Missing</span>}</p>
                      <p className="text-xs text-gray-400 mt-1">{param.source || <span className="text-red-400 italic">No source</span>}</p>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {!locked && step2Locked && constraints.length > 0 && (
        <div className="flex justify-between items-center pt-4 border-t border-gray-700">
          {!allParametersComplete && (
            <Alert type="warn">Some parameters are missing values or source citations. Return to Step 2 to complete them.</Alert>
          )}
          <div className="ml-auto">
            <Button onClick={handleLock} disabled={!allParametersComplete}>
              Confirm Parameters and Lock Step 3 →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
