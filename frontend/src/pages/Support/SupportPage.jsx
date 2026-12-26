import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api.js';

const FAQS = [
  { q: 'How does AlgoMind analyze my profile?',       a: 'We fetch your solved problems from LeetCode and Codeforces via their public APIs, then identify weak topics and generate a personalized daily plan.' },
  { q: 'Is my data stored anywhere?',                  a: 'Currently all data is stored locally in your browser. Full account persistence will be available once backend integration is complete.' },
  { q: 'What programming language does the IDE support?', a: 'The custom IDE currently supports C++ only. LeetCode and Codeforces redirects support all languages those platforms offer.' },
  { q: 'How do I reset my plan?',                      a: 'Visit the Plan page and click "Customise Plan" to modify topics and intensity. You can also use Settings to reconnect your platform handles.' },
  { q: 'Why is my streak not saving?',                  a: 'Streak is stored in localStorage. Clearing browser data will reset it. Backend-persisted streaks are coming with the next major update.' },
];

function SupportPage({ isDark, toggleTheme, embedded = false }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', msg: '' });
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.msg.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post('/auth/contact/', {
        name: form.name.trim(),
        email: form.email.trim(),
        message: form.msg.trim(),
      });
      setSent(true);
    } catch (err) {
      setError(err?.detail || err?.message || 'Failed to deliver message. Please try again or email us directly.');
    } finally {
      setSubmitting(false);
    }
  };

  const bg      = isDark ? '#09090B' : '#EDEDEF';
  const surface = isDark ? '#141416' : '#F5F5F7';
  const surfLow = isDark ? '#1E1E22' : '#E4E4E7';
  const border  = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';

  const inner = (
      <div className={embedded ? 'space-y-8' : 'max-w-5xl mx-auto px-6 py-14 space-y-16'}>

        {/* Hero */}
        <div className="text-center">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4"
            style={{ background: surfLow, border: `1px solid ${border}` }}>
            <span className="material-symbols-outlined text-2xl" style={{ color: '#7C3AED' }}>support_agent</span>
          </div>
          <h1 className={embedded ? 'text-xl font-headline font-bold tracking-tight mb-2' : 'text-4xl font-headline font-extrabold tracking-tight mb-4'} style={{ color: textPri }}>Support Center</h1>
          <p className="text-base leading-relaxed mb-4" style={{ color: textSec }}>
            Find answers to common questions or reach out to us directly.
          </p>
          <a href="mailto:AlgoMind.Support@gmail.com"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold hover:opacity-85 transition-opacity"
            style={{ background: surfLow, border: `1px solid ${border}`, color: '#6366F1' }}>
            <span className="material-symbols-outlined text-sm">mail</span>
            AlgoMind.Support@gmail.com
          </a>
        </div>

        {/* FAQ */}
        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest mb-6" style={{ color: textSec }}>Frequently Asked Questions</h2>
          <div className="space-y-3">
            {FAQS.map(({ q, a }, i) => (
              <div key={i} className="rounded-2xl overflow-hidden cursor-pointer"
                style={{ background: surface, border: `1px solid ${open === i ? 'rgba(99,102,241,0.3)' : border}` }}
                onClick={() => setOpen(open === i ? null : i)}>
                <div className="px-6 py-4 flex items-center justify-between">
                  <p className="text-sm font-semibold pr-4" style={{ color: textPri }}>{q}</p>
                  <span className="material-symbols-outlined text-lg shrink-0 transition-transform duration-200"
                    style={{ color: '#6366F1', transform: open === i ? 'rotate(180deg)' : 'none' }}>
                    expand_more
                  </span>
                </div>
                {open === i && (
                  <div className="px-6 pb-5" style={{ borderTop: `1px solid ${border}` }}>
                    <p className="text-sm leading-relaxed pt-4" style={{ color: textSec }}>{a}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Contact Form */}
        <div className="rounded-2xl p-8" style={{ background: surface, border: `1px solid ${border}` }}>
          <h2 className="text-lg font-headline font-bold mb-6" style={{ color: textPri }}>Contact Us</h2>
          {sent ? (
            <div className="text-center py-8">
              <span className="material-symbols-outlined text-5xl mb-4 block" style={{ color: '#5FA885', fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              <p className="font-headline font-bold text-lg mb-2" style={{ color: textPri }}>Message Sent!</p>
              <p style={{ color: textSec }}>We'll get back to you within 24 hours.</p>
              <button
                type="button"
                onClick={() => { setSent(false); setForm({ name: '', email: '', msg: '' }); }}
                className="mt-6 px-5 py-2 rounded-xl text-xs font-semibold hover:opacity-85 transition-opacity"
                style={{ background: surfLow, border: `1px solid ${border}`, color: '#6366F1' }}
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              {error && (
                <div className="p-3 rounded-xl text-xs text-center" style={{ background: 'rgba(239,68,68,0.1)', color: '#EF4444' }}>
                  {error}
                </div>
              )}
              {[
                { label: 'Your Name', key: 'name', type: 'text', placeholder: 'Alex Chen' },
                { label: 'Email',     key: 'email', type: 'email', placeholder: 'alex@example.com' },
              ].map(({ label, key, type, placeholder }) => (
                <div key={key}>
                  <label className="text-xs font-bold uppercase tracking-widest block mb-1.5" style={{ color: textSec }}>{label}</label>
                  <input type={type} placeholder={placeholder} value={form[key]}
                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                    required className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                    style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }} />
                </div>
              ))}
              <div>
                <label className="text-xs font-bold uppercase tracking-widest block mb-1.5" style={{ color: textSec }}>Message</label>
                <textarea rows={4} placeholder="Describe your issue or question..." value={form.msg}
                  onChange={e => setForm(f => ({ ...f, msg: e.target.value }))} required
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none resize-none"
                  style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }} />
              </div>
              <button type="submit" disabled={submitting}
                className="w-full py-3.5 rounded-xl font-headline font-bold text-white transition-gpu hover:opacity-90 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                style={{ backgroundColor: '#7C3AED' }}>
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send Message'
                )}
              </button>
            </form>
          )}
        </div>

      </div>
  );

  if (embedded) return inner;

  return (
    <div className="min-h-screen font-body" style={{ background: bg, color: textPri }}>
      <nav className="w-full h-16 px-8 flex items-center justify-between sticky top-0 z-50"
        style={{ background: isDark ? 'rgba(9,9,11,0.9)' : 'rgba(237,237,239,0.92)', backdropFilter: 'blur(20px)', borderBottom: `1px solid ${border}` }}>
        <button onClick={() => navigate('/')} className="flex items-center gap-2.5 hover:opacity-80 transition-opacity cursor-pointer">
          <img src="/logo-symbol.png" alt="AlgoMind" className="w-7 h-7 object-contain shrink-0" />
          <span className="font-headline font-extrabold text-xl tracking-tighter" style={{ color: textPri }}>AlgoMind</span>
        </button>
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-xs font-semibold flex items-center gap-1 hover:opacity-70" style={{ color: '#7C3AED' }}>
            <span className="material-symbols-outlined text-sm">arrow_back</span> Back
          </button>
          <button onClick={toggleTheme} className="p-2 rounded-xl hover:opacity-70" style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}>
            <span className="material-symbols-outlined text-lg">{isDark ? 'dark_mode' : 'light_mode'}</span>
          </button>
        </div>
      </nav>
      {inner}
    </div>
  );
}

export default SupportPage;
