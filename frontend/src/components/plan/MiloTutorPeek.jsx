import { useEffect, useState, useRef } from 'react';
import miloImg from '../../assets/milo.png';

const PERIODIC_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes
const AUTO_HIDE_MS = 8000;

function MiloAvatar({ border, hatFill, hatBand, caneColor, ferruleColor, size = 'md' }) {
  const isSm = size === 'sm';
  return (
    <div className={`milo-bob relative ${isSm ? 'w-11 h-11' : 'w-16 h-16'} flex items-end justify-center shrink-0`}>
      {/* Tilted Tutor Top Hat SVG */}
      <svg
        viewBox="0 0 64 30"
        className={`absolute ${isSm ? '-top-2.5 w-8 h-4' : '-top-3.5 w-11 h-6'} left-1/2 -translate-x-1/2 z-10 pointer-events-none`}
        style={{ transform: 'translateX(-50%) rotate(-8deg)' }}
        aria-hidden="true"
      >
        <rect x="17" y="4" width="30" height="17" rx="3" fill={hatFill} stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
        <rect x="17" y="15.5" width="30" height="3.6" fill={hatBand} />
        <ellipse cx="32" cy="22" rx="25" ry="4" fill={hatFill} stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
      </svg>

      {/* Milo Cat Mascot */}
      <img
        src={miloImg}
        alt="Milo tutor"
        className={`${isSm ? 'w-9 h-9 rounded-full' : 'w-12 h-12 rounded-xl'} object-contain bg-white/95 p-0.5`}
        style={{ border: `1px solid ${border}` }}
      />

      {/* Wooden Tutor Cane SVG */}
      <svg
        viewBox="0 0 20 52"
        className={`milo-cane absolute ${isSm ? '-right-1.5 w-3.5 h-8' : '-right-1 w-4 h-11'} bottom-0 z-10 pointer-events-none`}
        aria-hidden="true"
      >
        <path
          d="M6 10 C6 4, 15 4, 15 10 L15 49"
          fill="none"
          stroke={caneColor}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="15" cy="49" r="2" fill={ferruleColor} />
      </svg>
    </div>
  );
}

export default function MiloTutorPeek({
  isDark,
  topicName,
  tutorEvent,
  onAskFocus,
}) {
  const [expanded, setExpanded] = useState(false);
  const [caption, setCaption] = useState('Ask me anytime about this topic.');
  const hideTimerRef = useRef(null);

  const scheduleHide = (ms = AUTO_HIDE_MS) => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setExpanded(false), ms);
  };

  // Greet briefly when user first enters the Plan page so Milo is immediately visible
  useEffect(() => {
    const enterTimer = setTimeout(() => {
      setCaption(`I am Milo. Ask me anything about ${topicName || 'this topic'}.`);
      setExpanded(true);
      scheduleHide(7000);
    }, 500);
    return () => {
      clearTimeout(enterTimer);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Show Milo whenever the user asks a question or Milo is thinking/replying/speaking
  useEffect(() => {
    if (!tutorEvent || !tutorEvent.id) return;
    setCaption(tutorEvent.message || `Helping with ${topicName || 'this topic'}.`);
    setExpanded(true);
    if (tutorEvent.persist) {
      if (hideTimerRef.current) { clearTimeout(hideTimerRef.current); hideTimerRef.current = null; }
    } else {
      scheduleHide(7500);
    }
  }, [tutorEvent?.id, tutorEvent?.message, tutorEvent?.persist, topicName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Periodic check-in: once every 5 minutes while tab is visible
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setCaption(`Quick check-in on ${topicName || 'your lesson'}. Stuck on anything?`);
      setExpanded(true);
      scheduleHide(AUTO_HIDE_MS);
    }, PERIODIC_INTERVAL_MS);

    return () => {
      clearInterval(id);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [topicName]);

  const cardBg = isDark
    ? 'linear-gradient(145deg, #18181c 0%, #111114 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F4F4F6 100%)';
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(9,9,11,0.14)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const hatFill = '#09090B';
  const hatBand = isDark ? '#A78BFA' : '#7C3AED';
  const caneColor = isDark ? '#D4A85E' : '#92400E';
  const ferruleColor = isDark ? '#F4F4F5' : '#18181B';

  return (
    <div className="fixed right-4 bottom-5 z-[180] flex flex-col items-end">
      {/* Expanded Speech Bubble Card */}
      <aside
        aria-label="Milo tutor assistant"
        className={`milo-tutor-panel w-[272px] rounded-2xl p-3.5 shadow-2xl ${
          expanded ? 'milo-tutor-visible' : 'milo-tutor-hidden absolute right-0 bottom-0'
        }`}
        style={{
          background: cardBg,
          border: `1px solid ${border}`,
          boxShadow: isDark
            ? '0 20px 44px -18px rgba(0,0,0,0.85)'
            : '0 18px 36px -18px rgba(9,9,11,0.20)',
        }}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => {
              onAskFocus?.();
              setExpanded(false);
            }}
            className="cursor-pointer bg-transparent border-0 p-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            title="Ask Milo a question"
          >
            <MiloAvatar
              border={border}
              hatFill={hatFill}
              hatBand={hatBand}
              caneColor={caneColor}
              ferruleColor={ferruleColor}
            />
          </button>

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: textSec }}>
                Milo Tutor
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80"
                style={{ color: textSec, background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.06)' }}
                aria-label="Minimize Milo tutor"
              >
                <span className="material-symbols-outlined !text-[13px]">close</span>
              </button>
            </div>
            <p className="text-xs leading-relaxed mt-1" style={{ color: textPri }}>
              {caption}
            </p>
            <button
              type="button"
              onClick={() => {
                onAskFocus?.();
                setExpanded(false);
              }}
              className="mt-2 text-[11px] font-semibold cursor-pointer hover:opacity-80"
              style={{ color: hatBand }}
            >
              Ask a question
            </button>
          </div>
        </div>
      </aside>

      {/* Always-visible compact Milo dock button when minimized */}
      {!expanded && (
        <button
          type="button"
          onClick={() => {
            setCaption(`Need help with ${topicName || 'this lesson'}?`);
            setExpanded(true);
            scheduleHide(AUTO_HIDE_MS);
          }}
          className="cursor-pointer rounded-2xl p-2 flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5"
          style={{
            background: cardBg,
            border: `1px solid ${border}`,
            boxShadow: isDark
              ? '0 14px 32px -12px rgba(0,0,0,0.8)'
              : '0 12px 26px -12px rgba(9,9,11,0.18)',
          }}
          title="Open Milo Tutor"
          aria-label="Open Milo Tutor"
        >
          <MiloAvatar
            border={border}
            hatFill={hatFill}
            hatBand={hatBand}
            caneColor={caneColor}
            ferruleColor={ferruleColor}
            size="sm"
          />
          <span className="text-xs font-semibold pr-1" style={{ color: textPri }}>
            Milo
          </span>
        </button>
      )}
    </div>
  );
}
