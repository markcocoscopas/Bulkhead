import { useState, useEffect, useCallback, useRef } from 'react';
import { saveProject } from './db';
import { verifyStage1 } from './integrity.js';
import StepNav from './components/StepNav';
import Step1 from './steps/Step1';
import Step2 from './steps/Step2';
import Step3 from './steps/Step3';
import Step4 from './steps/Step4';
import Step5 from './steps/Step5';
import Step6 from './steps/Step6';
import TheWall from './steps/TheWall';
import Step7 from './steps/Step7';
import Step8 from './steps/Step8';
import Step9 from './steps/Step9';
import Step10 from './steps/Step10';
import Step11 from './steps/Step11';
import Step12 from './steps/Step12';
import { Button, Alert } from './components/ui';
import { exportJSON, exportAuditLogCSV } from './export';

const STEP_MAP = {
  1: Step1, 2: Step2, 3: Step3, 4: Step4, 5: Step5, 6: Step6,
  WALL: TheWall,
  7: Step7, 8: Step8, 9: Step9, 10: Step10, 11: Step11, 12: Step12,
};

export default function ProjectWorkspace({ initialProject, onBack }) {
  const [project, setProject] = useState(initialProject);
  const [currentStep, setCurrentStep] = useState(initialStep(initialProject));
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);
  const [integrity, setIntegrity] = useState(null);

  // Re-verify Stage 1 against the hash recorded at THE WALL on open and after
  // every change, so a mismatch is shown for as long as it exists.
  useEffect(() => {
    let cancelled = false;
    verifyStage1(project).then(r => { if (!cancelled) setIntegrity(r); });
    return () => { cancelled = true; };
  }, [project]);

  const wasLocked = useRef(!!initialProject.cbef?.locked);

  const handleUpdate = useCallback(async (updated) => {
    setProject(updated);
    // Auto-advance to THE WALL the moment Step 6 locks Stage 1.
    const nowLocked = !!updated.cbef?.locked;
    if (nowLocked && !wasLocked.current) setCurrentStep(step => (step === 6 ? 'WALL' : step));
    wasLocked.current = nowLocked;
    setSaving(true);
    try {
      await saveProject(updated);
      setLastSaved(Date.now());
    } finally {
      setSaving(false);
    }
  }, []);

  const StepComponent = STEP_MAP[currentStep];

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-gray-800 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="text-gray-400 hover:text-white text-sm flex items-center gap-1">
            ← Projects
          </button>
          <div className="w-px h-5 bg-gray-700" />
          <div>
            <span className="font-semibold text-white">{project.title}</span>
            {project.author && <span className="text-gray-500 text-sm ml-2">— {project.author}</span>}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-gray-600">
            {saving ? 'Saving…' : lastSaved ? `Saved ${new Date(lastSaved).toLocaleTimeString()}` : 'Auto-saves'}
          </span>
          <Button variant="ghost" size="sm" onClick={() => exportJSON(project)}>↓ Backup</Button>
          <Button variant="ghost" size="sm" onClick={() => { try { exportAuditLogCSV(project); } catch (e) { alert(e.message); } }}>↓ Audit Log</Button>
        </div>
      </header>

      {(integrity?.status === 'failed' || integrity?.status === 'missing_hash') && (
        <div className="px-6 pt-4">
          <Alert type="error">
            <strong>Stage 1 integrity check failed.</strong>{' '}
            {integrity.status === 'failed'
              ? 'The evidence and analysis sealed at THE WALL no longer match the hash recorded when it was crossed. The file may have been edited outside Bulkhead. Treat the Stage 1 results as unverified.'
              : 'Stage 1 is locked but no integrity hash was recorded, so it cannot be verified.'}
          </Alert>
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-60 border-r border-gray-800 overflow-y-auto p-3 shrink-0">
          <StepNav currentStep={currentStep} project={project} onNavigate={setCurrentStep} />
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto p-8">
          <div className="max-w-4xl mx-auto">
            {StepComponent && (
              <StepComponent project={project} onUpdate={handleUpdate} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function initialStep(project) {
  if (!project.cbef.step1.locked) return 1;
  if (!project.cbef.step2.locked) return 2;
  if (!project.cbef.step3.locked) return 3;
  if (!project.cbef.step6.locked) return 4;
  if (!project.cbef.locked) return 6;
  if (!project.ach.step7.locked) return 7;
  if (!project.ach.step9.locked) return 9;
  return 12;
}
