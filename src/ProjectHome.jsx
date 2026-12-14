import { useState, useEffect } from 'react';
import { Card, Button, Input, Alert } from './components/ui';
import { listProjects, createProject, deleteProject, db, migrateProject, validateProjectFile } from './db';
import { verifyStage1 } from './integrity.js';

export default function ProjectHome({ onOpen }) {
  const [projects, setProjects] = useState([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [creating, setCreating] = useState(false);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    listProjects().then(setProjects);
  }, []);

  const handleCreate = async () => {
    if (!title.trim()) return;
    const p = await createProject({ title: title.trim(), author: author.trim() });
    setTitle('');
    setAuthor('');
    setCreating(false);
    onOpen(p);
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!confirm('Delete this project permanently?')) return;
    await deleteProject(id);
    setProjects(ps => ps.filter(p => p.id !== id));
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      validateProjectFile(data);
      const migrated = migrateProject(data);
      // Imported projects are accepted even if Stage 1 fails verification, so a
      // damaged file can still be inspected, but the failure is logged and the
      // workspace shows a warning for as long as the mismatch remains.
      const integrity = await verifyStage1(migrated);
      if (integrity.status === 'failed' || integrity.status === 'missing_hash') {
        migrated.auditLog = [...(migrated.auditLog || []), { ts: Date.now(), action: 'Import: Stage 1 integrity check did not pass', detail: integrity.status }];
      }
      const id = await db.projects.add({ ...migrated, id: undefined, createdAt: Date.now(), updatedAt: Date.now() });
      const imported = await db.projects.get(id);
      setProjects(ps => [imported, ...ps]);
      onOpen(imported);
    } catch (err) {
      setImportError(err.message);
    }
  };

  const stageLabel = (p) => {
    if (p.cbef?.locked) return { label: 'Stage 2: ACH', color: 'text-violet-400' };
    if (p.cbef?.step6?.locked) return { label: 'At THE WALL', color: 'text-amber-400' };
    if (p.cbef?.step1?.locked) return { label: 'Stage 1: CBEF', color: 'text-indigo-400' };
    return { label: 'Not started', color: 'text-gray-500' };
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-3 mb-4">
            <span className="text-4xl">⚡</span>
            <h1 className="text-4xl font-bold text-white">Bulkhead</h1>
          </div>
          <p className="text-xl text-gray-300 mb-2">A hash-sealed, constraint-first workflow for Analysis of Competing Hypotheses</p>
          <p className="text-sm text-gray-500 max-w-xl mx-auto">
            A two-stage analytical tool enforcing structural separation between evidence generation (CBEF) and hypothesis evaluation (ACH). Evidence is generated blind to hypotheses; hypotheses are evaluated blind to evidence source.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8 text-center">
          <div className="bg-gray-900 rounded-xl p-4 border border-indigo-900/50">
            <p className="text-indigo-400 font-semibold mb-1">Stage 1: CBEF</p>
            <p className="text-sm text-gray-400">Constraint-based evidence generation, blind to hypotheses</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-4 border border-amber-900/50">
            <p className="text-amber-400 font-semibold mb-1">⚡ THE WALL</p>
            <p className="text-sm text-gray-400">Permanent, irreversible separation point</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-4 border border-violet-900/50">
            <p className="text-violet-400 font-semibold mb-1">Stage 2: ACH</p>
            <p className="text-sm text-gray-400">Hypothesis evaluation with automated sensitivity testing</p>
          </div>
        </div>

        {/* New project */}
        <Card className="mb-6">
          {!creating ? (
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-white">Start a new evaluation</h2>
                <p className="text-sm text-gray-400">Each project walks through all 12 steps with enforced separation.</p>
              </div>
              <div className="flex gap-3">
                <Button onClick={() => setCreating(true)}>New Project</Button>
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-100 rounded-lg text-sm font-medium cursor-pointer transition-colors">
                  Import JSON
                  <input type="file" accept=".json" className="hidden" onChange={handleImport} />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <h2 className="font-semibold text-white">New Project</h2>
              <div className="grid grid-cols-2 gap-4">
                <Input label="Project title" value={title} onChange={setTitle} placeholder="e.g. Great Pyramid construction feasibility" required />
                <Input label="Author" value={author} onChange={setAuthor} placeholder="Your name" />
              </div>
              {importError && <Alert type="error">{importError}</Alert>}
              <div className="flex gap-3">
                <Button onClick={handleCreate} disabled={!title.trim()}>Create Project</Button>
                <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
              </div>
            </div>
          )}
        </Card>

        {/* Project list */}
        {projects.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-3">Recent Projects</h2>
            <div className="space-y-3">
              {projects.map(p => {
                const stage = stageLabel(p);
                return (
                  <div
                    key={p.id}
                    onClick={() => onOpen(p)}
                    className="bg-gray-900 border border-gray-700 rounded-xl px-5 py-4 flex items-center justify-between cursor-pointer hover:border-gray-500 transition-colors"
                  >
                    <div>
                      <p className="font-medium text-white">{p.title}</p>
                      <div className="flex items-center gap-3 mt-1">
                        {p.author && <span className="text-xs text-gray-500">{p.author}</span>}
                        <span className={`text-xs font-medium ${stage.color}`}>{stage.label}</span>
                        <span className="text-xs text-gray-600">{new Date(p.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <button
                      onClick={(e) => handleDelete(p.id, e)}
                      className="text-gray-600 hover:text-red-400 transition-colors text-sm ml-4"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {projects.length === 0 && !creating && (
          <div className="text-center py-8 text-gray-600">
            <p>No projects yet. Create one to begin.</p>
          </div>
        )}

        <div className="mt-12 pt-6 border-t border-gray-800 text-center text-xs text-gray-600 space-y-1">
          <p>All data stored locally in your browser (IndexedDB). No server. No account required.</p>
          <p>Methodology: Copas (2026h, 2026k) · Heuer (1999) · Heuer & Pherson (2020)</p>
        </div>
      </div>
    </div>
  );
}
