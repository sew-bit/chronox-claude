/**
 * DopamineBar - Visual dopamine tier breakdown bar
 */
export function DopamineBar({ good = 0, neutral = 0, bad = 0, total = null, label = '', showLegend = true, className = '' }) {
  const computedTotal = total ?? (good + neutral + bad);
  const pctG = computedTotal ? (good / computedTotal) * 100 : 0;
  const pctN = computedTotal ? (neutral / computedTotal) * 100 : 0;
  const pctB = computedTotal ? (bad / computedTotal) * 100 : 0;

  const legendHtml = showLegend ? `
    <div class="dopamine-legend">
      <span class="legend-item good" title="Positive: ${good.toFixed(1)}h">
        <i class="legend-dot"></i>Positive ${good.toFixed(1)}h
      </span>
      <span class="legend-item neutral" title="Neutral: ${neutral.toFixed(1)}h">
        <i class="legend-dot"></i>Neutral ${neutral.toFixed(1)}h
      </span>
      <span class="legend-item bad" title="Negative: ${bad.toFixed(1)}h">
        <i class="legend-dot"></i>Negative ${bad.toFixed(1)}h
      </span>
    </div>
  ` : '';

  return `
    <div class="dopamine-bar-container ${className}">
      ${label ? `<div class="dopamine-bar-label">${label}</div>` : ''}
      <div class="dopamine-bar" role="img" aria-label="${good.toFixed(1)}h positive, ${neutral.toFixed(1)}h neutral, ${bad.toFixed(1)}h negative">
        ${pctG > 0 ? `<div class="segment good" style="width:${pctG}%"></div>` : ''}
        ${pctN > 0 ? `<div class="segment neutral" style="width:${pctN}%"></div>` : ''}
        ${pctB > 0 ? `<div class="segment bad" style="width:${pctB}%"></div>` : ''}
      </div>
      ${legendHtml}
    </div>
  `;
}

export function DopamineBreakdownCards({ good = 0, neutral = 0, bad = 0 }) {
  return `
    <div class="dopamine-breakdown-cards">
      ${KPICard({ value: good.toFixed(1), label: 'Positive', icon: '🟢', className: 'good' })}
      ${KPICard({ value: neutral.toFixed(1), label: 'Neutral', icon: '🟡', className: 'neutral' })}
      ${KPICard({ value: bad.toFixed(1), label: 'Negative', icon: '🔴', className: 'bad' })}
    </div>
  `;
}

// Need to import KPICard
import { KPICard } from './KPICard.js';