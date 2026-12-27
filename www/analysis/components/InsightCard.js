/**
 * InsightCard - Actionable insight card with dismiss/snooze
 */
export function InsightCard({ type = 'info', title, detail, action = null, dismissible = true, onDismiss, onAction }) {
  const icons = {
    info: 'ℹ️',
    warning: '⚠️',
    success: '✅',
    error: '❌'
  };

  const actionHtml = action ? `
    <button class="insight-action" data-action="${action}" onclick="window.dispatchEvent(new CustomEvent('insight-action', {detail:'${action}'}))">
      ${action}
    </button>
  ` : '';

  const dismissHtml = dismissible ? `
    <button class="insight-dismiss" onclick="window.dispatchEvent(new CustomEvent('insight-dismiss', {detail:'${title}'}))" aria-label="Dismiss">
      ×
    </button>
  ` : '';

  return `
    <div class="insight-card ${type}" data-title="${title}">
      <div class="insight-icon">${icons[type] || icons.info}</div>
      <div class="insight-content">
        <div class="insight-title">${title}</div>
        <div class="insight-detail">${detail}</div>
      </div>
      <div class="insight-actions">
        ${actionHtml}
        ${dismissHtml}
      </div>
    </div>
  `;
}

export function InsightList({ insights = [], onDismiss, onAction }) {
  if (!insights.length) return '<div class="insight-empty">No insights available</div>';
  
  return `
    <div class="insight-list">
      ${insights.map(insight => InsightCard({ ...insight, onDismiss, onAction })).join('')}
    </div>
  `;
}