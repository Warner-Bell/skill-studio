import { useEffect, useState } from 'react';
import { useAuthenticator } from '@aws-amplify/ui-react';
import {
  Sparkles,
  PencilLine,
  FileText,
  LibraryBig,
  Download as DownloadIcon,
  LogOut,
  ArrowUp,
  type LucideIcon,
} from 'lucide-react';
import { DescribeForm } from './screens/DescribeForm';
import { DraftView } from './screens/DraftView';
import { Library } from './screens/Library';
import { DownloadById } from './screens/Download';
import { ErrorBoundary } from './components/ErrorBoundary';
import './App.css';

type View = 'describe' | 'draft' | 'library' | 'download';

const NAV: { id: View; label: string; Icon: LucideIcon }[] = [
  { id: 'describe', label: 'Describe', Icon: PencilLine },
  { id: 'draft', label: 'Draft', Icon: FileText },
  { id: 'library', label: 'Library', Icon: LibraryBig },
  { id: 'download', label: 'Download', Icon: DownloadIcon },
];

/**
 * Floating "return to top" button. Appears once the user scrolls past ~320px and smooth-scrolls
 * back to the top. Rendered globally so it works on every screen (Draft, Library, etc.).
 */
function ScrollTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 320);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!show) return null;
  return (
    <button
      className="scroll-top"
      aria-label="Return to top"
      title="Return to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <ArrowUp size={20} strokeWidth={2.5} />
    </button>
  );
}

/**
 * Authenticated SPA shell (R1). The Authenticator in main.tsx gates access. This shell
 * routes between the five screens and threads the active skill id through the flow:
 * describe -> draft -> download, with the library as an entry point back into any skill.
 */
function App() {
  const { user, signOut } = useAuthenticator((ctx) => [ctx.user]);
  const [view, setView] = useState<View>('describe');
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);

  const openSkill = (id: string, next: View) => {
    setActiveSkillId(id);
    setView(next);
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>
          <Sparkles className="brand-mark" size={22} strokeWidth={2.5} />
          Skill Studio
        </h1>
        <nav className="app-nav">
          {NAV.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={view === id ? 'active' : ''}
              onClick={() => setView(id)}
            >
              <Icon size={16} strokeWidth={2.25} />
              {label}
            </button>
          ))}
        </nav>
        <div className="app-user">
          <span>{user?.signInDetails?.loginId ?? user?.username}</span>
          <button onClick={signOut}>
            <LogOut size={15} strokeWidth={2.25} />
            Sign out
          </button>
        </div>
      </header>

      <main className="app-main">
        <ErrorBoundary key={view}>
          {view === 'describe' && (
            <DescribeForm onDraft={(id) => openSkill(id, 'draft')} />
          )}
          {view === 'draft' &&
            (activeSkillId ? (
              <DraftView skillId={activeSkillId} />
            ) : (
              <p>Start from Describe or open a skill from the Library.</p>
            ))}
          {view === 'library' && (
            <Library onOpen={(id) => openSkill(id, 'draft')} />
          )}
          {view === 'download' &&
            (activeSkillId ? (
              <DownloadById skillId={activeSkillId} />
            ) : (
              <p>Open a skill first.</p>
            ))}
        </ErrorBoundary>
      </main>

      <ScrollTop />
    </div>
  );
}

export default App;
