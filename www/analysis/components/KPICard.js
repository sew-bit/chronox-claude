/**
 * KPICard - Reusable KPI metric card component
 */
export function KPICard({ value, label, icon = '', trend = null, className = '' }) {
  const trendHtml = trend ? `
    <div class="kpi-trend ${trend.type}">
      <span class="trend-arrow">${trend.type === 'up' ? '▲' : '▼'}</span>
      <span class="trend-value">${trend.value}</span>
      <span class="trend-label">${trend.label}</span>
    </div>
  ` : '';

  return `
    <div class="u-kpi ${className}">
      ${icon ? `<div class="kpi-icon">${icon}</div>` : ''}
      <div class="u-kpi-val">${value}</div>
      <div class="u-kpi-lbl">${label}</div>
      ${trendHtml}
    </div>
  `;
}

export function KPIRow(cards) {
  return `
    <div class="u-kpi-row">
      ${cards.map(card => KPICard(card)).join('')}
    </div>
  `;
}