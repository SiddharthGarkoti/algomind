import AICoach from './AICoach.jsx';

/* Compute the next milestone above the current solved count */
function nextMilestone(solved) {
  const milestones = [10, 25, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000];
  const target = milestones.find(m => m > solved) ?? solved + 100;
  const prev   = milestones[milestones.indexOf(target) - 1] ?? 0;
  return { target, prev, left: target - solved };
}

function RightPanel({ isDark }) {
  const surface = isDark ? '#111113' : '#F5F5F7';
  const border  = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(9, 9, 11, 0.10)';

  return (
    <aside className="fixed-right-panel flex flex-col gap-4">
      <div
        className="rounded-2xl p-5 min-h-[340px]"
        style={{ background: surface, border: `1px solid ${border}` }}
      />
      <div
        className="rounded-2xl p-5 min-h-[140px]"
        style={{ background: surface, border: `1px solid ${border}` }}
      />
    </aside>
  );
}

export default RightPanel;
