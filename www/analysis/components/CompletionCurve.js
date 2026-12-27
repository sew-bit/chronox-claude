/**
 * CompletionCurve - Yadoro completion rate by hour of day
 */
export function CompletionCurve({ hourlyData = [], className = '', height = 160 }) {
  // hourlyData: [{ hour: 0-23, started: n, completed: n, rate: 0-1 }]
  if (!hourlyData.length) {
    return '<div class="curve-empty">No session data yet</div>';
  }

  const maxRate = Math.max(1, ...hourlyData.map(d => d.rate || 0));
  const points = hourlyData.map((d, i) => {
    const x = (i / (hourlyData.length - 1)) * 100;
    const y = 100 - (d.rate / maxRate) * 80; // Invert Y (0 at bottom)
    return `${x},${y}`;
  }).join(' ');

  // Area under curve
  const areaPoints = ['0,100', ...points, '100,100'].join(' ');

  return `
    <div class="completion-curve ${className}" style="height:${height}px">
      <svg class="curve-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="curveGradient" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="var(--green)" stop-opacity="0.3"/>
            <stop offset="100%" stop-color="var(--blue)" stop-opacity="0.1"/>
          </linearGradient>
        </defs>
        <polygon class="curve-area" points="${areaPoints}" fill="url(#curveGradient)"/>
        <polyline class="curve-line" points="${points}" fill="none" stroke="var(--green)" stroke-width="2"/>
        ${hourlyData.map((d, i) => {
          if (!d.started) return '';
          const x = (i / (hourlyData.length - 1)) * 100;
          const y = 100 - (d.rate / maxRate) * 80;
          return `<circle class="curve-point" cx="${x}" cy="${y}" r="3" fill="var(--green)" 
            data-hour="${d.hour}" data-rate="${(d.rate * 100).toFixed(0)}%" data-started="${d.started}" data-completed="${d.completed}"/>`;
        }).join('')}
      </svg>
      <div class="curve-axis">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>23:00</span>
      </div>
      <div class="curve-legend">
        <span>Completion Rate</span>
        <span class="curve-max">${(maxRate * 100).toFixed(0)}%</span>
      </div>
    </div>
  `;
}

export function HourlyCompletionTable({ hourlyData = [] }) {
  return `
    <table class="hourly-completion-table">
      <thead>
        <tr><th>Hour</th><th>Started</th><th>Completed</th><th>Rate</th></tr>
      </thead>
      <tbody>
        ${hourlyData.map(d => `
          <tr>
            <td>${String(d.hour).padStart(2, '0')}:00</td>
            <td>${d.started || 0}</td>
            <td>${d.completed || 0}</td>
            <td>${d.started ? ((d.completed / d.started) * 100).toFixed(1) : 0}%</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}