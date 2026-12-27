/**
 * DateRangePicker - Flexible date range selector for analysis
 */
export function DateRangePicker({ 
  currentRange = { preset: 14, customStart: null, customEnd: null },
  onChange,
  className = '',
  presets = [
    { value: 7, label: '7 days' },
    { value: 14, label: '14 days' },
    { value: 28, label: '28 days' },
    { value: 90, label: '90 days' },
    { value: 'custom', label: 'Custom…' }
  ]
}) {
  const isCustom = currentRange.preset === 'custom';
  
  return `
    <div class="date-range-picker ${className}">
      <label class="range-label">Range:</label>
      <select class="range-preset" onchange="window.dispatchEvent(new CustomEvent('range-change', {detail:{preset:this.value}}))">
        ${presets.map(p => `
          <option value="${p.value}" ${currentRange.preset === p.value ? 'selected' : ''}>${p.label}</option>
        `).join('')}
      </select>
      ${isCustom ? `
        <div class="range-custom">
          <input type="date" class="range-start" value="${currentRange.customStart || ''}" 
                 onchange="window.dispatchEvent(new CustomEvent('range-change', {detail:{customStart:this.value}}))">
          <span>to</span>
          <input type="date" class="range-end" value="${currentRange.customEnd || ''}"
                 onchange="window.dispatchEvent(new CustomEvent('range-change', {detail:{customEnd:this.value}}))">
          <button class="range-apply" onclick="window.dispatchEvent(new CustomEvent('range-apply'))">Apply</button>
        </div>
      ` : ''}
    </div>
  `;
}

export function initDateRangePicker(container, { currentRange, onChange }) {
  const select = container.querySelector('.range-preset');
  const startInput = container.querySelector('.range-start');
  const endInput = container.querySelector('.range-end');
  const applyBtn = container.querySelector('.range-apply');

  select?.addEventListener('change', (e) => {
    const preset = e.target.value;
    const newRange = preset === 'custom' 
      ? { ...currentRange, preset: 'custom' }
      : { preset: Number(preset), customStart: null, customEnd: null };
    
    if (preset !== 'custom') {
      onChange(newRange);
    }
    // Re-render to show/hide custom inputs
    container.innerHTML = DateRangePicker({ currentRange: newRange, onChange });
    initDateRangePicker(container, { currentRange: newRange, onChange });
  });

  startInput?.addEventListener('change', (e) => {
    onChange({ ...currentRange, customStart: e.target.value });
  });

  endInput?.addEventListener('change', (e) => {
    onChange({ ...currentRange, customEnd: e.target.value });
  });

  applyBtn?.addEventListener('click', () => {
    if (currentRange.customStart && currentRange.customEnd) {
      onChange({ ...currentRange });
    }
  });
}