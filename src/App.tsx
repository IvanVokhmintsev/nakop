/**
 * Temporary shell so the team can install/run while features land in parallel.
 * Replace with real router in pages/app once auth + groups slice is ready.
 */
export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto max-w-3xl px-4 py-16">
        <p className="text-sm font-medium tracking-wide text-slate-500">ADSS</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Academic Decision Support System
        </h1>
        <p className="mt-4 text-slate-600 leading-relaxed">
          Каркас репозитория готов для параллельной работы. Читайте{' '}
          <code className="rounded bg-slate-200 px-1">docs/TEAM_BOOTSTRAP.md</code>,{' '}
          <code className="rounded bg-slate-200 px-1">AGENTS.md</code> и{' '}
          <code className="rounded bg-slate-200 px-1">CONTRIBUTING.md</code>.
        </p>
        <ul className="mt-8 list-disc space-y-2 pl-5 text-slate-700">
          <li>Контракты: <code>src/domain/types.ts</code>, <code>src/data/repositories.ts</code></li>
          <li>Engines: <code>src/domain/grade-engine.ts</code>, <code>priority-engine.ts</code></li>
          <li>ТЗ: <code>SPEC.md</code></li>
        </ul>
      </main>
    </div>
  )
}
