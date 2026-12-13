/**
 * Per-stage generation profiler with p50/p95 statistics and CSV export (FG-056).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

export const PIPELINE_STAGE_NAMES = [
  'validate',
  'graph',
  'geometry',
  'materials',
  'upload',
  'appearance-only',
  'export',
  'total',
] as const;

export type PipelineStageName = typeof PIPELINE_STAGE_NAMES[number];

export interface StageSample {
  readonly scenario: string;
  readonly stage: PipelineStageName;
  readonly durationMs: number;
  readonly timestampMs: number;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface StagePercentiles {
  readonly scenario: string;
  readonly stage: PipelineStageName;
  readonly samples: number;
  readonly minMs: number;
  readonly meanMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly maxMs: number;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Computes a linear-interpolated percentile (0..100) from a pre-sorted numeric array.
 * Returns 0 for empty input.
 */
export function computePercentile(sortedValues: readonly number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  const clamped = Math.min(100, Math.max(0, percentile));
  const rank = (clamped / 100) * (sortedValues.length - 1);
  const lowerIndex = Math.floor(rank);
  const upperIndex = Math.ceil(rank);
  const lowerValue = sortedValues[lowerIndex] ?? 0;
  const upperValue = sortedValues[upperIndex] ?? lowerValue;
  const weight = rank - lowerIndex;
  return lowerValue + (upperValue - lowerValue) * weight;
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  if (text.includes(',') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export class StageProfiler {
  private readonly records: StageSample[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples = 2000) {
    this.maxSamples = Math.max(10, Math.trunc(maxSamples));
  }

  record(
    scenario: string,
    stage: PipelineStageName,
    durationMs: number,
    metadata?: Readonly<Record<string, string | number | boolean>>,
  ): void {
    const safeDuration = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0;
    this.records.push({
      scenario,
      stage,
      durationMs: safeDuration,
      timestampMs: Date.now(),
      ...(metadata ? { metadata } : {}),
    });
    if (this.records.length > this.maxSamples) {
      this.records.splice(0, this.records.length - this.maxSamples);
    }
  }

  measure<Result>(
    scenario: string,
    stage: PipelineStageName,
    task: () => Result,
    metadata?: Readonly<Record<string, string | number | boolean>>,
  ): Result {
    const start = nowMs();
    try {
      return task();
    } finally {
      this.record(scenario, stage, nowMs() - start, metadata);
    }
  }

  async measureAsync<Result>(
    scenario: string,
    stage: PipelineStageName,
    task: () => Promise<Result>,
    metadata?: Readonly<Record<string, string | number | boolean>>,
  ): Promise<Result> {
    const start = nowMs();
    try {
      return await task();
    } finally {
      this.record(scenario, stage, nowMs() - start, metadata);
    }
  }

  getSamples(scenario?: string): readonly StageSample[] {
    if (!scenario) return [...this.records];
    return this.records.filter(sample => sample.scenario === scenario);
  }

  countStage(stage: PipelineStageName, scenario?: string): number {
    return this.records.filter(
      sample => sample.stage === stage && (!scenario || sample.scenario === scenario),
    ).length;
  }

  summarize(scenarioFilter?: string): readonly StagePercentiles[] {
    const grouped = new Map<string, { scenario: string; stage: PipelineStageName; values: number[] }>();
    for (const sample of this.records) {
      if (scenarioFilter && sample.scenario !== scenarioFilter) continue;
      const key = `${sample.scenario}\u0000${sample.stage}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = { scenario: sample.scenario, stage: sample.stage, values: [] };
        grouped.set(key, entry);
      }
      entry.values.push(sample.durationMs);
    }

    const results: StagePercentiles[] = [];
    for (const entry of grouped.values()) {
      const sorted = [...entry.values].sort((a, b) => a - b);
      const sum = sorted.reduce((acc, value) => acc + value, 0);
      results.push({
        scenario: entry.scenario,
        stage: entry.stage,
        samples: sorted.length,
        minMs: sorted[0] ?? 0,
        meanMs: sorted.length > 0 ? sum / sorted.length : 0,
        p50Ms: computePercentile(sorted, 50),
        p95Ms: computePercentile(sorted, 95),
        maxMs: sorted[sorted.length - 1] ?? 0,
      });
    }

    return results.sort(
      (a, b) => a.scenario.localeCompare(b.scenario) || a.stage.localeCompare(b.stage),
    );
  }

  exportCsv(scenarioFilter?: string): string {
    const header = 'scenario,stage,samples,min_ms,mean_ms,p50_ms,p95_ms,max_ms';
    const rows = this.summarize(scenarioFilter).map(row =>
      [
        escapeCsvCell(row.scenario),
        escapeCsvCell(row.stage),
        row.samples,
        row.minMs.toFixed(3),
        row.meanMs.toFixed(3),
        row.p50Ms.toFixed(3),
        row.p95Ms.toFixed(3),
        row.maxMs.toFixed(3),
      ].join(','),
    );
    return `${[header, ...rows].join('\n')}\n`;
  }

  exportJson(scenarioFilter?: string): string {
    return `${JSON.stringify({ summary: this.summarize(scenarioFilter) }, null, 2)}\n`;
  }

  reset(): void {
    this.records.length = 0;
  }
}

export const sharedStageProfiler = new StageProfiler();
