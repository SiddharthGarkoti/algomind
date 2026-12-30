import { useEffect, useState, useRef } from 'react';
import miloImg from '../../assets/milo.png';

const PERIODIC_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes
const AUTO_HIDE_MS = 8500;

export default function MiloTutorPeek({
  isDark,
  topicName,
  tutorEvent,
  onAskFocus,
}) {
  const [visible, setVisible] = useState(false);
  const [caption, setCaption] = useState('Ask me anytime about this topic.');
  const hideTimerRef = useRef(null);

  const scheduleHide = (ms = AUTO_HIDE_MS) => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), ms);
  };

  // Show Milo whenever the user asks a question or Milo is thinking/replying/speaking
  useEffect(() => {
    if (!tutorEvent || !tutorEvent.id) return;
    setCaption(tutorEvent.message || `Helping with ${topicName || 'this topic'}.`);
    setVisible(true);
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
      setVisible(true);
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
  const border = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(9,9,11,0.12)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const hatFill = isDark ? '#09090B' : '#18181B';
  const hatBand = isDark ? '#A78BFA' : '#7C3AED';
  const caneColor = isDark ? '#D4A85E' : '#92400E';

  return (
    <aside
      aria-label="Milo tutor assistant"
      className={`milo-tutor-panel fixed right-4 bottom-5 z-[180] w-[264px] rounded-2xl p-3.5 shadow-2xl ${
        visible ? 'milo-tutor-visible' : 'milo-tutor-hidden'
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
        {/* Milo avatar with animated tutor top hat + cane */}
        <button
          type="button"
          onClick={() => {
            onAskFocus?.();
            setVisible(false);
          }}
          className="relative shrink-0 w-16 h-16 cursor-pointer bg-transparent border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
          title="Ask Milo a question"
        >
          <div className="milo-bob relative w-full h-full flex items-end justify-center">
            {/* Tutor Top Hat SVG */}
            <svg
              viewBox="0 0 64 28"
              className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-12 h-6 z-10 pointer-events-none"
              aria-hidden="true"
            >
              <rect x="16" y="4" width="32" height="16" rx="3" fill={hatFill} stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
              <rect x="16" y="15" width="32" height="3.5" fill={hatBand} />
              <ellipse cx="32" cy="21" rx="26" ry="4" fill={hatFill} stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
            </svg>

            {/* Real Milo Cat Mascot */}
            <img
              src={miloImg}
              alt="Milo tutor"
              className="w-12 h-12 rounded-xl object-cover border"
              style={{ borderColor: border }}
            />

            {/* Wooden Tutor Cane SVG */}
            <svg
              viewBox="0 0 20 52"
              className="milo-cane absolute -right-1 bottom-0 w-5 h-12 z-10 pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M6 10 C6 4, 15 4, 15 10 L15 49"
                fill="none"
                stroke={caneColor}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle cx="15" cy="49" r="1.7" fill={isDark ? '#F4F4F5' : '#18181B'} />
            </svg>
          </div>
        </button>

        {/* Speech Bubble Copy */}
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: textSec }}>
              Milo Tutor
            </span>
            <button
              type="button"
              onClick={() => setVisible(false)}
              className="w-5 h-5 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80"
              style={{ color: textSec, background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(9,9,11,0.06)' }}
              aria-label="Dismiss Milo tutor"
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
              setVisible(false);
            }}
            className="mt-2 text-[11px] font-semibold cursor-pointer hover:opacity-80"
            style={{ color: hatBand }}
          >
            Ask a question
          </button>
        </div>
      </div>
    </aside>
  );
}
