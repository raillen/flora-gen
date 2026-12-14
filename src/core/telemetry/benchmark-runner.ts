/**
 * Multi-scenario deterministic benchmark evaluator and budget gate (FG-057).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

import { StageProfiler } from './stage-profiler';

export interface BenchmarkRunMetrics {
  readonly triangles: number;
  readonly drawCalls: number;
  readonly organCount?: number;
}

export interface BenchmarkScenarioSpec {
  readonly id: string;
  readonly label: string;
  readonly iterations: number;
  readonly budgetP95Ms: number;
  readonly maxTriangles: number;
  readonly run: () => BenchmarkRunMetrics;
}

export interface BenchmarkScenarioResult {
  readonly id: string;
  readonly label: string;
  readonly samples: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly budgetP95Ms: number;
  readonly triangles: number;
  readonly maxTriangles: number;
  readonly drawCalls: number;
  readonly organCount?: number;
  readonly withinTimeBudget: boolean;
  readonly withinTriangleBudget: boolean;
  readonly passed: boolean;
}

export interface BenchmarkReport {
  readonly generatedAtIso: string;
  readonly passed: boolean;
  readonly totalScenarios: number;
  readonly passedScenarios: number;
  readonly scenarios: readonly BenchmarkScenarioResult[];
  readonly csv: string;
}

/**
 * Executes a deterministic multi-scenario benchmark suite with a 1-iteration warmup per scenario,
 * recording per-iteration timings in StageProfiler and verifying p95 latency and triangle budgets.
 */
export function runMultiScenarioBenchmark(
  scenarios: readonly BenchmarkScenarioSpec[],
): BenchmarkReport {
  const profiler = new StageProfiler(Math.max(200, scenarios.length * 32));
  const results: BenchmarkScenarioResult[] = [];

  for (const scenario of scenarios) {
    const iterations = Math.max(1, Math.trunc(scenario.iterations));
    // Single warmup pass removes JIT compilation noise from p50/p95 timing.
    let lastMetrics = scenario.run();

    for (let index = 0; index < iterations; index++) {
      lastMetrics = profiler.measure(scenario.id, 'total', () => scenario.run());
    }

    const summary = profiler.summarize(scenario.id).find(row => row.stage === 'total');
    const p50Ms = summary?.p50Ms ?? 0;
    const p95Ms = summary?.p95Ms ?? 0;
    const maxMs = summary?.maxMs ?? 0;
    const withinTimeBudget = p95Ms <= scenario.budgetP95Ms;
    const withinTriangleBudget = lastMetrics.triangles <= scenario.maxTriangles;

    results.push({
      id: scenario.id,
      label: scenario.label,
      samples: summary?.samples ?? iterations,
      p50Ms,
      p95Ms,
      maxMs,
      budgetP95Ms: scenario.budgetP95Ms,
      triangles: lastMetrics.triangles,
      maxTriangles: scenario.maxTriangles,
      drawCalls: lastMetrics.drawCalls,
      ...(lastMetrics.organCount !== undefined ? { organCount: lastMetrics.organCount } : {}),
      withinTimeBudget,
      withinTriangleBudget,
      passed: withinTimeBudget && withinTriangleBudget,
    });
  }

  const passedScenarios = results.filter(result => result.passed).length;

  return {
    generatedAtIso: new Date().toISOString(),
    passed: passedScenarios === results.length,
    totalScenarios: results.length,
    passedScenarios,
    scenarios: results,
    csv: profiler.exportCsv(),
  };
}

/** Renders a concise Markdown report table suitable for CI logs and documentation. */
export function formatBenchmarkMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [
    '# Flora Gen — Multi-Scenario Benchmark Report',
    '',
    `Status: **${report.passed ? 'PASS' : 'FAIL'}** (${report.passedScenarios}/${report.totalScenarios} scenarios within budget)`,
    '',
    '| Scenario | p50 (ms) | p95 (ms) | Budget p95 (ms) | Triangles | Max Tris | Draw Calls | Status |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
  ];

  for (const row of report.scenarios) {
    lines.push(
      `| ${row.label} | ${row.p50Ms.toFixed(2)} | ${row.p95Ms.toFixed(2)} | ${row.budgetP95Ms.toFixed(0)} | ${row.triangles.toLocaleString('en-US')} | ${row.maxTriangles.toLocaleString('en-US')} | ${row.drawCalls} | ${row.passed ? 'PASS' : 'FAIL'} |`,
    );
  }

  return `${lines.join('\n')}\n`;
}
