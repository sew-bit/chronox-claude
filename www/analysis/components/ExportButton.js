/**
 * ExportButton - Reusable export button for CSV/JSON/Print
 */
export function ExportButton({ format = 'csv', label = null, className = '', title = null }) {
  const defaultLabel = format.toUpperCase();
  const defaultTitle = format === 'print' ? 'Print report' : `Export range as ${defaultLabel}`;
  const displayLabel = label || defaultLabel;
  const displayTitle = title || defaultTitle;
  
  return `
    <button type="button" class="analysis-tool-btn export-btn ${className}" 
            data-format="${format}" 
            title="${displayTitle}"
            onclick="window.dispatchEvent(new CustomEvent('analysis-export', {detail:{format:'${format}'}}))">
      ${displayLabel}
    </button>
  `;
}

export function ExportButtonGroup({ formats = ['csv', 'json', 'print'], className = '' }) {
  return `
    <div class="analysis-export-tools ${className}" role="group" aria-label="Export actions">
      ${formats.map(fmt => ExportButton({ format: fmt })).join('')}
    </div>
  `;
}
