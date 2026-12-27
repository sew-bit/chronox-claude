/**
 * ChartContainer - Stacked bar chart for time spent analysis
 */
export function ChartContainer({ chartData = [], height = 160, className = '' }) {
  if (!chartData.length) {
    return `<div class="chart-empty">No data to display</div>`;
  }

  const maxH = Math.max(1, ...chartData.map(d => d.maxH || d.total));
  const barWidth = 100 / chartData.length;
  const gap = 2;
  const showLabelEvery = chartData.length > 9 ? Math.max(2, Math.ceil(chartData.length / 5)) : 1;

  const barsHtml = chartData.map((day, i) => {
    const totalH = (day.total / maxH) * 100;
    const procrastH = (day.procrast / maxH) * 100;
    const unloggedH = (day.unlogged / maxH) * 100;
    const positiveH = (day.positive / maxH) * 100;
    const neutralH = (day.neutral / maxH) * 100;
    const negativeH = (day.negative / maxH) * 100;

    const isToday = day.isToday;
    const isTracked = day.isTracked;
    const showLabel = i === 0 || i === chartData.length - 1 || i % showLabelEvery === 0;
    const label = showLabel ? day.label.replace(/,\s*/g, ' ') : '';

    const segments = [];
    let currentBottom = 0;

    if (positiveH > 0) {
      segments.push(`<div class="chart-segment positive" style="height:${positiveH}%; bottom:${currentBottom}%" title="Positive: ${day.positive.toFixed(1)}h"></div>`);
      currentBottom += positiveH;
    }
    if (neutralH > 0) {
      segments.push(`<div class="chart-segment neutral" style="height:${neutralH}%; bottom:${currentBottom}%" title="Neutral: ${day.neutral.toFixed(1)}h"></div>`);
      currentBottom += neutralH;
    }
    if (negativeH > 0) {
      segments.push(`<div class="chart-segment negative" style="height:${negativeH}%; bottom:${currentBottom}%" title="Negative: ${day.negative.toFixed(1)}h"></div>`);
      currentBottom += negativeH;
    }
    if (procrastH > 0) {
      segments.push(`<div class="chart-segment procrast" style="height:${procrastH}%; bottom:${currentBottom}%" title="Unplanned: ${day.procrast.toFixed(1)}h"></div>`);
      currentBottom += procrastH;
    }
    if (unloggedH > 0) {
      segments.push(`<div class="chart-segment unlogged" style="height:${unloggedH}%; bottom:${currentBottom}%" title="Unlogged: ${day.unlogged.toFixed(1)}h"></div>`);
    }

    return `
      <div class="chart-bar-wrapper ${isToday ? 'today' : ''} ${!isTracked ? 'empty' : ''}" 
           style="width:${barWidth - gap}%; left:${i * barWidth}%" 
           data-date="${day.dateKey}"
           data-label="${day.label}"
           data-total="${day.total.toFixed(1)}"
           data-positive="${day.positive.toFixed(1)}"
           data-neutral="${day.neutral.toFixed(1)}"
           data-negative="${day.negative.toFixed(1)}"
           data-procrast="${day.procrast.toFixed(1)}"
           data-unlogged="${day.unlogged.toFixed(1)}">
        <div class="chart-bar">
          ${segments.join('')}
        </div>
        ${showLabel ? `<div class="chart-bar-label">${label}</div>` : ''}
        ${isToday ? '<div class="chart-today-badge">Today</div>' : ''}
      </div>
    `;
  }).join('');

  return `
    <div class="chart-container ${className}" style="height:${height}px">
      <div class="chart-bars" role="img" aria-label="Time spent stacked bar chart">
        ${barsHtml}
      </div>
      <div class="chart-legend">
        <span class="legend-item positive"><i></i>Positive</span>
        <span class="legend-item neutral"><i></i>Neutral</span>
        <span class="legend-item negative"><i></i>Negative</span>
        <span class="legend-item procrast"><i></i>Unplanned</span>
        <span class="legend-item unlogged"><i></i>Unlogged</span>
      </div>
    </div>
  `;
}

export function SimpleBarChart({ data = [], maxValue = 100, height = 100, className = '', getValue = d => d.value, getLabel = d => d.label, getColor = () => 'var(--blue)' }) {
  if (!data.length) return '<div class="chart-empty">No data</div>';
  
  const max = Math.max(maxValue, ...data.map(getValue));
  
  return `
    <div class="simple-bar-chart ${className}" style="height:${height}px">
      ${data.map((d, i) => {
        const value = getValue(d);
        const pct = max ? (value / max) * 100 : 0;
        const color = getColor(d, i);
        return `
          <div class="simple-bar" style="height:${pct}%; --bar-color:${color}" title="${getLabel(d)}: ${value}">
            <span class="bar-value">${value}</span>
          </div>
        `;
      }).join('')}
      <div class="simple-bar-labels">
        ${data.map(d => `<span>${getLabel(d)}</span>`).join('')}
      </div>
    </div>
  `;
}