/**
 * LoadingSkeleton - Placeholder loading states for analysis components
 */
export function LoadingSkeleton({ width = '100%', height = '20px', className = '' } = {}) {
  return `<div class="loading-skeleton ${className}" style="width:${width};height:${height}" aria-hidden="true"></div>`;
}

export function KPISkeleton({ count = 3, className = '' } = {}) {
  return `
    <div class="u-kpi-row ${className}" aria-busy="true" aria-label="Loading metrics">
      ${Array.from({ length: count }, () => `
        <div class="u-kpi skeleton-card">
          <div class="loading-skeleton" style="width:60%;height:28px;margin:0 auto 8px"></div>
          <div class="loading-skeleton" style="width:40%;height:12px;margin:0 auto"></div>
        </div>
      `).join('')}
    </div>
  `;
}

export function ChartSkeleton({ height = 160, className = '' } = {}) {
  return `
    <div class="chart-skeleton ${className}" style="height:${height}px" aria-busy="true" aria-label="Loading chart">
      <div class="loading-skeleton" style="width:100%;height:100%;border-radius:var(--radius-sm, 6px)"></div>
    </div>
  `;
}
