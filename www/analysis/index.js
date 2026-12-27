import { analysisStore } from './store/AnalysisStore.js';
import * as AnalysisComponents from './components/index.js';
import {
  syncAnalysisStoreState,
  switchAnalysisTab,
  renderAnalysisTab,
  renderTimeAnalysis,
  renderYadoroAnalysis,
  renderGeneralAnalysis,
  renderNotesAndBlocks,
  toggleAnalysisDrawer,
  canonicalAnalysisTab,
  openAnalysisTab,
  updateAnalysisRangeControls,
  setAnalysisRangePreset,
  applyCustomAnalysisRange,
  showMoreAnalysisNotes,
  showMoreAnalysisPerma,
  resetAnalysisUiState
} from './renderers.js';

window.AnalysisStore = analysisStore;
window.analysisStore = analysisStore;
window.AnalysisComponents = AnalysisComponents;
window.__chronosAnalysis = {
  syncAnalysisStoreState,
  switchAnalysisTab,
  renderAnalysisTab,
  renderTimeAnalysis,
  renderYadoroAnalysis,
  renderGeneralAnalysis,
  renderNotesAndBlocks,
  toggleAnalysisDrawer,
  canonicalAnalysisTab,
  openAnalysisTab,
  updateAnalysisRangeControls,
  setAnalysisRangePreset,
  applyCustomAnalysisRange,
  showMoreAnalysisNotes,
  showMoreAnalysisPerma,
  resetAnalysisUiState
};
window.__chronosAnalysisReady = () => {
  if (typeof window.syncAnalysisStoreState === 'function') {
    window.syncAnalysisStoreState();
  }
  if (window.analysisOpen && window.activeAnalysisTab) {
    window.renderAnalysisTab(window.activeAnalysisTab);
  }
};

window.syncAnalysisStoreState = syncAnalysisStoreState;
window.switchAnalysisTab = switchAnalysisTab;
window.renderAnalysisTab = renderAnalysisTab;
window.renderTimeAnalysis = renderTimeAnalysis;
window.renderYadoroAnalysis = renderYadoroAnalysis;
window.renderGeneralAnalysis = renderGeneralAnalysis;
window.renderNotesAndBlocks = renderNotesAndBlocks;
window.toggleAnalysisDrawer = toggleAnalysisDrawer;
window.canonicalAnalysisTab = canonicalAnalysisTab;
window.openAnalysisTab = openAnalysisTab;
window.updateAnalysisRangeControls = updateAnalysisRangeControls;
window.setAnalysisRangePreset = setAnalysisRangePreset;
window.applyCustomAnalysisRange = applyCustomAnalysisRange;
window.showMoreAnalysisNotes = showMoreAnalysisNotes;
window.showMoreAnalysisPerma = showMoreAnalysisPerma;
window.resetAnalysisUiState = resetAnalysisUiState;

if (!window.__chronosAnalysisBooted) {
  window.__chronosAnalysisBooted = true;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', window.__chronosAnalysisReady, { once: true });
} else {
  window.__chronosAnalysisReady();
}
