import { useState } from 'react';
import ProjectHome from './ProjectHome';
import ProjectWorkspace from './ProjectWorkspace';

export default function App() {
  const [activeProject, setActiveProject] = useState(null);

  if (activeProject) {
    return (
      <ProjectWorkspace
        initialProject={activeProject}
        onBack={() => setActiveProject(null)}
      />
    );
  }

  return <ProjectHome onOpen={setActiveProject} />;
}
