/**
 * FunnelChart - Yadoro session funnel (started → survived → completed)
 */
export function FunnelChart({ started = 0, survived = 0, completed = 0, className = '' }) {
  const stages = [
    { label: 'Started', value: started, key: 'started', color: 'var(--blue)' },
    { label: 'Survived', value: survived, key: 'survived', color: 'var(--green)' },
    { label: 'Completed', value: completed, key: 'completed', color: 'var(--purple)' }
  ];

  const maxVal = Math.max(...stages.map(s => s.value), 1);

  return `
    <div class="funnel-chart ${className}">
      ${stages.map((stage, i) => {
        const width = (stage.value / maxVal) * 100;
        const prevValue = i > 0 ? stages[i - 1].value : stage.value;
        const conversion = prevValue ? ((stage.value / prevValue) * 100).toFixed(1) : 100;
        
        return `
          <div class="funnel-stage" style="--stage-width:${width}%; --stage-color:${stage.color}">
            <div class="funnel-bar">
              <span class="funnel-label">${stage.label}</span>
              <span class="funnel-value">${stage.value}</span>
              ${i > 0 ? `<span class="funnel-conversion">${conversion}%</span>` : ''}
            </div>
            <div class="funnel-visual" style="width:${width}%; background:${stage.color}"></div>
          </div>
        `;
      }).join('')}
      <div class="funnel-summary">
        <span>Completion rate: ${started ? ((completed / started) * 100).toFixed(1) : 0}%</span>
        <span>Drop-off: ${started - completed} sessions</span>
      </div>
    </div>
  `;
}

export function FunnelChartDetailed({ sessions = [], className = '' }) {
  // sessions: [{ started: timestamp, survived: timestamp, completed: timestamp, duration: minutes }]
  const started = sessions.length;
  const survived = sessions.filter(s => s.survived).length;
  const completed = sessions.filter(s => s.completed).length;
  const avgDuration = completed ? sessions.filter(s => s.completed).reduce((a, s) => a + (s.duration || 0), 0) / completed : 0;

  return `
    <div class="funnel-detailed ${className}">
      ${FunnelChart({ started, survived, completed })}
      <div class="funnel-metrics">
        <div class="funnel-metric">
          <span class="metric-value">${avgDuration.toFixed(0)}</span>
          <span class="metric-label">Avg Duration (min)</span>
        </div>
        <div class="funnel-metric">
          <span class="metric-value">${completed}</span>
          <span class="metric-label">Completed</span>
        </div>
        <div class="funnel-metric">
          <span class="metric-value">${started - completed}</span>
          <span class="metric-label">Incomplete</span>
        </div>
      </div>
    </div>
  `;
}