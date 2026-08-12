// Wizard step navigation sidebar

const STEPS = [
  { n: 1, label: 'Problem Bounding', stage: 1 },
  { n: 2, label: 'Constraints', stage: 1 },
  { n: 3, label: 'Parameters', stage: 1 },
  { n: 4, label: 'Scenario Modelling', stage: 1 },
  { n: 5, label: 'Bottleneck Analysis', stage: 1 },
  { n: 6, label: 'Evidence Generation', stage: 1 },
  { n: 'WALL', label: 'THE WALL', stage: null },
  { n: 7, label: 'Hypotheses', stage: 2 },
  { n: 8, label: 'Additional Evidence', stage: 2 },
  { n: 9, label: 'Matrix Scoring', stage: 2 },
  { n: 10, label: 'Diagnosticity', stage: 2 },
  { n: 11, label: 'Sensitivity Analysis', stage: 2 },
  { n: 12, label: 'Results & Export', stage: 2 },
];

export default function StepNav({ currentStep, project, onNavigate }) {
  const cbefLocked = project?.cbef?.locked;

  const isAccessible = (n) => {
    if (n === 'WALL') return cbefLocked;
    if (typeof n === 'number' && n <= 6) return true;
    if (n === 7) return cbefLocked;
    if (typeof n === 'number' && n > 7) return cbefLocked && project?.ach?.step7?.locked;
    return false;
  };

  const isComplete = (n) => {
    if (n === 'WALL') return cbefLocked;
    if (n === 1) return project?.cbef?.step1?.locked;
    if (n === 2) return project?.cbef?.step2?.locked;
    if (n === 3) return project?.cbef?.step3?.locked;
    if (n === 6) return project?.cbef?.step6?.locked;
    if (n === 7) return project?.ach?.step7?.locked;
    if (n === 9) return project?.ach?.step9?.locked;
    return false;
  };

  return (
    <nav className="w-56 shrink-0 flex flex-col gap-0.5">
      <div className="text-xs font-semibold uppercase tracking-wider text-indigo-400 px-3 py-2">Stage 1 — CBEF</div>
      {STEPS.filter(s => s.stage === 1).map(s => (
        <NavItem key={s.n} step={s} current={currentStep === s.n} accessible={isAccessible(s.n)} complete={isComplete(s.n)} onNavigate={onNavigate} />
      ))}
      <div className="my-1 border-t border-dashed border-amber-600/50" />
      <NavItem step={{ n: 'WALL', label: '⚡ THE WALL', stage: null }} current={currentStep === 'WALL'} accessible={isAccessible('WALL')} complete={isComplete('WALL')} onNavigate={onNavigate} isWall />
      <div className="my-1 border-t border-dashed border-amber-600/50" />
      <div className="text-xs font-semibold uppercase tracking-wider text-violet-400 px-3 py-2">Stage 2 — ACH</div>
      {STEPS.filter(s => s.stage === 2).map(s => (
        <NavItem key={s.n} step={s} current={currentStep === s.n} accessible={isAccessible(s.n)} complete={isComplete(s.n)} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}

function NavItem({ step, current, accessible, complete, onNavigate, isWall = false }) {
  const base = 'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer';
  let cls;
  if (isWall) {
    cls = current ? 'bg-amber-700 text-white' : accessible ? 'text-amber-400 hover:bg-amber-900/40' : 'text-gray-600 cursor-not-allowed';
  } else if (current) {
    cls = step.stage === 1 ? 'bg-indigo-700 text-white' : 'bg-violet-700 text-white';
  } else if (!accessible) {
    cls = 'text-gray-600 cursor-not-allowed';
  } else {
    cls = 'text-gray-300 hover:bg-gray-800';
  }

  return (
    <button
      className={`${base} ${cls}`}
      onClick={() => accessible && onNavigate(step.n)}
      disabled={!accessible}
    >
      <span className="w-5 h-5 flex items-center justify-center text-xs font-bold">
        {complete ? '✓' : typeof step.n === 'number' ? step.n : '—'}
      </span>
      <span className="truncate">{step.label}</span>
    </button>
  );
}
