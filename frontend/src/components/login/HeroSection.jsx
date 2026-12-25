/**
 * HeroSection.jsx
 *
 * Renders the left branding column with background decorations.
 * Purely presentational — no props required.
 */
function HeroSection() {
  return (
    <section className="flex-1 flex flex-col justify-center px-8 md:px-16 py-12 md:py-0 relative">
      {/* Background decorations */}
      <div className="absolute inset-0 node-pattern -z-10"></div>
      <div className="absolute -left-20 top-1/4 w-[400px] h-[400px] luminous-glow -z-10"></div>

      <div className="max-w-2xl">
        {/* Headline — 125px desktop scale */}
        <h1 className="font-headline font-extrabold tracking-tighter mb-6 text-zinc-950 dark:text-white">
          AlgoMind
        </h1>

        {/* Sub-headline — 24px */}
        <h2 className="font-headline font-medium text-zinc-600 dark:text-zinc-400 mb-8">
          Stop guessing what to practice.{' '}
          <span className="text-purple-600 dark:text-purple-400">
            Start improving systematically.
          </span>
        </h2>

        {/* Description block — 18px h3 / 12px h4 */}
        <div className="flex items-center gap-4 py-6 border-t border-zinc-200 dark:border-zinc-800">
          <div className="h-10 w-1 bg-purple-600 dark:bg-purple-500 rounded-full shrink-0"></div>
          <div className="space-y-1.5">
            <h3 className="text-zinc-700 dark:text-zinc-300 font-normal">
              Built for serious DSA preparation. We analyze your solved problems to identify gaps
              and generate a structured daily plan.
            </h3>
            <h4 className="font-semibold tracking-wide text-purple-600 dark:text-purple-400 font-label">
              Supports LeetCode + Codeforces
            </h4>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroSection;
