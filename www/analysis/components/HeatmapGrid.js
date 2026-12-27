/**
 * HeatmapGrid - Activity heatmap grid (GitHub-style)
 */
export function HeatmapGrid({ heatmapData = [], cellSize = 14, gap = 2, className = '', onCellClick }) {
  if (!heatmapData.length) {
    return '<div class="heatmap-empty">No data for heatmap</div>';
  }

  const maxTotal = Math.max(1, ...heatmapData.map(d => d.total));
  
  // Group by week for layout
  const weeks = {};
  heatmapData.forEach(day => {
    const date = new Date(day.dateKey.split('-').map(Number).reduce((d, v, i) => i === 0 ? v : (i === 1 ? v - 1 : v)));
    const weekKey = `${date.getFullYear()}-W${String(getWeekNumber(date)).padStart(2, '0')}`;
    if (!weeks[weekKey]) weeks[weekKey] = [];
    weeks[weekKey].push(day);
  });

  // Ensure each week has 7 days (fill missing with empty)
  Object.keys(weeks).forEach(weekKey => {
    const days = weeks[weekKey];
    for (let d = 0; d < 7; d++) {
      if (!days[d] || new Date(days[d].dateKey).getDay() !== d) {
        days.splice(d, 0, { dateKey: '', total: 0, dopamine: { good: 0, neutral: 0, bad: 0 }, label: '', empty: true });
      }
    }
  });

  const weekHtml = Object.entries(weeks).map(([weekKey, days]) => `
    <div class="heatmap-week" data-week="${weekKey}">
      ${days.map(day => {
        if (day.empty) {
          return `<div class="heatmap-cell empty" style="width:${cellSize}px;height:${cellSize}px"></div>`;
        }
        const intensity = Math.min(1, day.total / maxTotal);
        const dopamine = day.dopamine || { good: 0, neutral: 0, bad: 0 };
        const dominant = dopamine.good >= dopamine.neutral && dopamine.good >= dopamine.bad ? 'good' :
                        dopamine.neutral >= dopamine.bad ? 'neutral' : 'bad';
        
        return `
          <div class="heatmap-cell ${dominant}" 
               style="width:${cellSize}px;height:${cellSize}px;opacity:${0.3 + intensity * 0.7}"
               data-date="${day.dateKey}"
               data-total="${day.total}"
               data-good="${dopamine.good}"
               data-neutral="${dopamine.neutral}"
               data-bad="${dopamine.bad}"
               onclick="window.dispatchEvent(new CustomEvent('heatmap-cell-click', {detail:${JSON.stringify(day)}}))"
               title="${day.label}: ${day.total}h (🟢${dopamine.good.toFixed(1)} 🟡${dopamine.neutral.toFixed(1)} 🔴${dopamine.bad.toFixed(1)})">
          </div>
        `;
      }).join('')}
    </div>
  `).join('');

  return `
    <div class="heatmap-grid ${className}">
      <div class="heatmap-weeks">
        ${weekHtml}
      </div>
      <div class="heatmap-legend">
        <span>Less</span>
        <div class="heatmap-legend-gradient">
          <div class="legend-stop good"></div>
          <div class="legend-stop neutral"></div>
          <div class="legend-stop bad"></div>
        </div>
        <span>More</span>
      </div>
    </div>
  `;
}

function getWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

export function MiniHeatmap({ heatmapData = [], weeks = 4, className = '' }) {
  // Show only last N weeks
  const recentData = heatmapData.slice(-weeks * 7);
  return HeatmapGrid({ heatmapData: recentData, cellSize: 10, gap: 1, className });
}