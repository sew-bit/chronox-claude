
const STORAGE_KEY    = 'chronos_data_v2';
const SETTINGS_KEY   = 'chronos_settings_v2';
const ACTIVITIES_KEY = 'chronos_activities_v1';
const AUTO_BACKUP_KEY= 'chronos_last_autobackup';
const PERMA_NOTES_KEY= 'chronos_perma_notes';
const PERMA_ITEMS_KEY= 'chronos_perma_items_v1';
const BLOCK_SCHEDULE_KEY = 'chronos_block_schedule_v1';
const BLOCK_NOTES_KEY    = 'chronos_block_notes_v1';
const BLOCK_SUMMARY_KEY  = 'chronos_block_summary_v1';
const PERMA_SHORTCUT_KEY = 'chronos_perma_shortcut';
const DEFAULT_BLOCKS = [
  {name:'Tasks',          start:null, noExpand:false},
  {name:'Sleep',          start:23,   duration:8, noExpand:false},
];
const AUTO_BACKUP_MS = 24*60*60*1000;
const HEATMAP_SCALE  = 6;
let dopamineDayCache=new Map();

const DEFAULT_ACTIVITIES = [
  {id:'study',         label:'Study',    emoji:'📚',color:'#86efac',key:'1',dopamine:90},
  {id:'sleep',         label:'Sleep',    emoji:'😴',color:'#d8b4fe',key:'2',dopamine:0},
  {id:'rest',          label:'Rest',     emoji:'🌿',color:'#93c5fd',key:'3',dopamine:0},
  {id:'procrastination',label:'Unplanned',emoji:'⏳',color:'#fde047',key:'4',dopamine:-40},
  {id:'wasted',        label:'Low Yield',emoji:'🌀',color:'#fca5a5',key:'5',dopamine:-60},
  {id:'activity',      label:'Exercise', emoji:'🏃',color:'#f9a8d4',key:'6',dopamine:80},
  {id:'reading',       label:'Reading',  emoji:'📖',color:'#7dd3fc',key:'7',dopamine:70},
  {id:'social',        label:'Social',   emoji:'👥',color:'#c4b5fd',key:'8',dopamine:60},
  {id:'scrolling',     label:'Scrolling',emoji:'📱',color:'#fda4af',key:'9',dopamine:-80},
  {id:'gambling',      label:'Gambling', emoji:'🎰',color:'#f87171',key:'',  dopamine:-95},
  {id:'videos',        label:'Videos',   emoji:'📺',color:'#fdba74',key:'',  dopamine:-60},
  {id:'browsing',      label:'Browsing', emoji:'🌀',color:'#e879f9',key:'',  dopamine:-70},
];

function ensureActivityTiers(list){
  (list||[]).forEach(a=>{ if(typeof a.dopamine!=='number') a.dopamine=0; });
  return list;
}
function dopamineBucketOfActivity(id){
  const a=ACTIVITIES.find(x=>x.id===id);
  const v=a?(a.dopamine||0):0;
  return v>0?'good':v<0?'bad':'neutral';
}
function dopamineHoursForDay(key){
  const cacheKey=`${key}|${_dataVersion}`;
  if(dopamineDayCache.has(cacheKey))return dopamineDayCache.get(cacheKey);
  const data=allData[key]||{};
  const tot={good:0,neutral:0,bad:0};
  Object.values(data).forEach(v=>{
    if(typeof v==='string'){ const b=dopamineBucketOfActivity(v); tot[b]=(tot[b]||0)+1; }
    else if(v&&typeof v==='object'){
      if(v.a){ const b=dopamineBucketOfActivity(v.a); tot[b]=(tot[b]||0)+0.5; }
      if(v.b){ const b=dopamineBucketOfActivity(v.b); tot[b]=(tot[b]||0)+0.5; }
    }
  });
  dopamineDayCache.set(cacheKey,tot);
  if(dopamineDayCache.size>366)dopamineDayCache.delete(dopamineDayCache.keys().next().value);
  return tot;
}

let allData        = {};
let isLightTheme   = false;
let themeVariant    = 'modern';
let themeMix        = 100;
let themeTextFlip   = 50;
let themeContrastPreset = 'aa';
let ACTIVITIES = JSON.parse(JSON.stringify(DEFAULT_ACTIVITIES));
let selectedActivity  = 'study';
let isSplitMode       = false;
let dayStartHour      = 0;
let uiZoom            = 1;
let gridFlow           = 'row';
let gridShape          = '3x8';
let showBlockHues      = true;
let analysisOpen      = false;
let activeAnalysisTab = 'general';
let selectedDate      = new Date();
let streakViewMode    = 'heatmap';
let analysisGoals = {studyWeekly:10,sleepDaily:8};
let isDragPainting = false;
let dragPaintedCells = new Set();
let dragOriginHour = -1;
let pastEditUnlockedDates = new Set();
let _dataVersion = 0;
const Y_SK   = 'yadoro_v2';
Object.defineProperties(window,{
  allData:{get:()=>allData},
  LOG:{get:()=>LOG},
  BLOCKS:{get:()=>BLOCKS},
  BLOCK_NOTES:{get:()=>BLOCK_NOTES},
  PERMA_ITEMS:{get:()=>PERMA_ITEMS},
  analysisGoals:{get:()=>analysisGoals},
  selectedDate:{get:()=>selectedDate},
  analysisOpen:{get:()=>analysisOpen,set:value=>analysisOpen=value},
  activeAnalysisTab:{get:()=>activeAnalysisTab,set:value=>activeAnalysisTab=value}
});
function getAnalysisGoalProgress(endKey){
  const weekEnd=dateFromAnalysisKey(endKey),weekStart=new Date(weekEnd);
  weekStart.setDate(weekEnd.getDate()-6);
  const weekKeys=analysisDateKeys(weekStart,weekEnd),weekData=buildDayDataForKeys(weekKeys);
  const studyHours=weekData.reduce((sum,day)=>sum+day.study,0);
  const sleepValues=weekKeys.map(dk=>activityHoursForDay(dk,'sleep')).filter(hours=>hours>0);
  const sleepAverage=sleepValues.length?sleepValues.reduce((sum,hours)=>sum+hours,0)/sleepValues.length:null;
  return {
    weekKeys,studyHours,sleepAverage,sleepDays:sleepValues.length,
    studyProgress:Math.min(100,(studyHours/Math.max(1,analysisGoals.studyWeekly))*100),
    sleepProgress:sleepAverage===null?0:Math.min(100,(sleepAverage/Math.max(1,analysisGoals.sleepDaily))*100)
  };
}
function saveAnalysisGoals(){
  const study=Number(document.getElementById('analysisStudyGoal')?.value);
  const sleep=Number(document.getElementById('analysisSleepGoal')?.value);
  if(!Number.isFinite(study)||study<1||study>168||!Number.isFinite(sleep)||sleep<1||sleep>24){
    showToast('Study goal must be 1–168h/week and sleep goal 1–24h/day.','warning');return;
  }
  analysisGoals={studyWeekly:study,sleepDaily:sleep};
  saveAll();if(analysisOpen&&activeAnalysisTab==='general')renderAnalysisTab('general');
}

let CFG = {
  maxF:25, sb:5, lb:15, sound:true, easeIn:true, adaptive:true, autoNext:false,
  durationMode:'adaptive', habitFocus:5, habitSuccesses:0,
  syncRealTime:true, notify:false, notifyPrompted:false, hourlyChime:true,
  idleNudge:true, idleNudgeMins:15, volume:1,
  floaterCustom:false, floaterText:'#f5f8ff', floaterBg:'#0d1117', floaterAlpha:0.85
};
let LOG  = [];

let BLOCKS = JSON.parse(JSON.stringify(DEFAULT_BLOCKS));
let BLOCK_NOTES = {};
let BLOCK_SUMMARY = {};
let blkCurrentIdx = 0;
let blkManualPin = false;
let blkLastIdx = null;
let blkMidFiredFor = null;

const $ = id => document.getElementById(id);
let __chronosRenderTimers = [];
let __chronosInitDone = false;

function registerRenderTimer(fn, delay) {
  const timerId = setInterval(fn, delay);
  __chronosRenderTimers.push(timerId);
  return timerId;
}

window.addEventListener('beforeunload', () => {
  __chronosRenderTimers.forEach(clearInterval);
  __chronosRenderTimers = [];
});

const MIX_LIGHT = {
  bg0:[245,247,252], bg1:[255,255,255], bg2:[238,241,248], bg3:[229,233,244],
  t0:[15,22,41],    t1:[53,66,99],    t2:[90,103,134],   t3:[107,119,148]
};
const MIX_DARK = {
  bg0:[10,12,20],   bg1:[18,21,31],   bg2:[25,29,43],    bg3:[33,37,55],
  t0:[247,249,255], t1:[210,217,236], t2:[169,178,204],  t3:[133,144,171]
};
function _mixRGB(a, b, t){
  return `rgb(${Math.round(a[0]+(b[0]-a[0])*t)}, ${Math.round(a[1]+(b[1]-a[1])*t)}, ${Math.round(a[2]+(b[2]-a[2])*t)})`;
}
const TEXT_ON_DARK  = { t0:[255,255,255], t1:[236,241,252], t2:[206,214,234], t3:[178,188,214] };
const TEXT_ON_LIGHT = { t0:[0,4,14],      t1:[14,22,46],    t2:[30,42,72],    t3:[52,64,94]    };
function _mixNum(a, b, t){ return a.map((x, i) => x + (b[i]-x)*t); }
function _relLum(c){
  const f = v => { v /= 255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
  return 0.2126*f(c[0]) + 0.7152*f(c[1]) + 0.0722*f(c[2]);
}
function _contrast(a, b){
  const l1 = _relLum(a), l2 = _relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function applyThemeMix(v){
  themeMix = Math.max(0, Math.min(100, v|0));
  const u = themeMix / 50 - 1;
  const t = 0.5 + 0.5 * Math.sign(u) * Math.pow(Math.abs(u), 0.4);
  document.body.classList.remove('light');

  const r = document.body.style;
  const bgs = {};
  ['bg0','bg1','bg2','bg3'].forEach(k => {
    bgs[k] = _mixNum(MIX_LIGHT[k], MIX_DARK[k], t);
    r.setProperty('--'+k, _mixRGB(MIX_LIGHT[k], MIX_DARK[k], t));
  });

  const bgList = Object.values(bgs);
  const worstVs = (c) => Math.min(...bgList.map(bg => _contrast(c, bg)));

  const darkText = worstVs([0,0,0]) >= worstVs([255,255,255]);
  isLightTheme = darkText;
  document.body.classList.toggle('light', darkText);
  const txt = darkText ? TEXT_ON_LIGHT : TEXT_ON_DARK;
  const extreme = darkText ? [0,0,0] : [255,255,255];
  const contrastTarget = themeContrastPreset === 'aaa' ? 7 : 4.5;
  const contrastTargets = {
    t0: contrastTarget,
    t1: contrastTarget,
    t2: contrastTarget,
    t3: contrastTarget
  };

  ['t0','t1','t2','t3'].forEach(k => {
    let c = txt[k];
    for (let m = 0; m <= 1.0001 && worstVs(c) < contrastTargets[k]; m += 0.02) {
      c = _mixNum(txt[k], extreme, m);
    }
    r.setProperty('--'+k, `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`);
  });

  const edge = darkText ? '0,0,0' : '255,255,255';
  r.setProperty('--border',   `rgba(${edge}, ${darkText ? 0.20 : 0.18})`);
  r.setProperty('--border-h', `rgba(${edge}, ${darkText ? 0.38 : 0.34})`);

  const lbl = document.getElementById('themeMixLabel');
  if (lbl) lbl.textContent = themeMix;
  const slider = document.getElementById('themeSlider');
  if (slider && +slider.value !== themeMix) slider.value = themeMix;

  document.querySelectorAll('[data-contrast-preset]').forEach((button) => {
    const selected = button.dataset.contrastPreset === themeContrastPreset;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  const contrastNote = document.getElementById('themeContrastNote');
  if (contrastNote) contrastNote.textContent = themeContrastPreset === 'aaa'
    ? 'High contrast target: 7:1 for text'
    : 'Standard contrast target: 4.5:1 for text';

  pushClockSettings();
}

function setThemeContrast(preset){
  if(!['aa','aaa'].includes(preset))return;
  themeContrastPreset=preset;
  themeTextFlip=preset==='aaa'?100:0;
  applyThemeMix(themeMix);
  saveAll();
}

function pushClockSettings(){
  if (!window.electronAPI || !window.electronAPI.updateClockSettings) return;
  let blockName = '', blockWhen = '';
  try {
    const i = blkGetCurrentIndex();
    const b = BLOCKS[i];
    if (b){ blockName = b.name; blockWhen = blkGetWhen(i) || ''; }
  } catch (_) {}
  window.electronAPI.updateClockSettings({
    light: isLightTheme,
    blockName, blockWhen,
    customFloater: {
      enabled: !!CFG.floaterCustom,
      bg: CFG.floaterBg || '#0d1117',
      text: CFG.floaterText || '#f5f8ff',
      alpha: (typeof CFG.floaterAlpha === 'number') ? CFG.floaterAlpha : 0.85
    }
  });
}

function load(){
  try{allData=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');}catch{allData={};}
  if(normalizeDuplicateSplitHours(allData)){
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(allData));}catch{}
  }
  try{
    const s=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}');
    isLightTheme=s.isLightTheme||false;
    if(THEME_VARIANTS.includes(s.themeVariant))themeVariant=s.themeVariant;
    dayStartHour=Number.isInteger(s.dayStartHour)?s.dayStartHour:0;
    if(typeof s.isSplitMode==='boolean')isSplitMode=s.isSplitMode;
    if(typeof s.uiZoom==='number' && s.uiZoom>=0.8 && s.uiZoom<=1.6)uiZoom=s.uiZoom;
    if(['heatmap','timeline'].includes(s.streakViewMode))streakViewMode=s.streakViewMode;
    if(s.gridFlow==='column'||s.gridFlow==='row')gridFlow=s.gridFlow;
    if(s.gridShape==='3x8'||s.gridShape==='6x4')gridShape=s.gridShape;
    if(typeof s.themeMix==='number') themeMix=s.themeMix;
    if(typeof s.themeTextFlip==='number') themeTextFlip=s.themeTextFlip;
    themeContrastPreset=['aa','aaa'].includes(s.themeContrastPreset)
      ? s.themeContrastPreset
      : (typeof s.themeTextFlip==='number'&&s.themeTextFlip>=87?'aaa':'aa');
    themeTextFlip=themeContrastPreset==='aaa'?100:0;
    if(typeof s.showBlockHues==='boolean')showBlockHues=s.showBlockHues;
    if(s.analysisGoals&&Number.isFinite(s.analysisGoals.studyWeekly)&&s.analysisGoals.studyWeekly>=1&&s.analysisGoals.studyWeekly<=168&&Number.isFinite(s.analysisGoals.sleepDaily)&&s.analysisGoals.sleepDaily>=1&&s.analysisGoals.sleepDaily<=24)analysisGoals={...analysisGoals,...s.analysisGoals};
  }catch{}
  try{
    const a=JSON.parse(localStorage.getItem(ACTIVITIES_KEY)||'null');
    if(Array.isArray(a)&&a.length)ACTIVITIES=ensureActivityTiers(a);
  }catch{}
  try{
    const d=JSON.parse(localStorage.getItem(Y_SK)||'{}');
    LOG=d.log||[];
    if(d.cfg) CFG={...CFG,...d.cfg};
  }catch(e){console.warn(e)}
}
let _lastStorageWarningAt=0;
function reportStorageFailure(key,error){
  console.error(`Could not access local storage key ${key}`,error);
  const now=Date.now();
  if(now-_lastStorageWarningAt>=5000&&document.getElementById('toastContainer')){
    _lastStorageWarningAt=now;
    showToast('Could not save changes. Export a backup; local storage may be full or unavailable.','warning',6000);
  }
}
function saveStorageValue(key,value){
  try{
    localStorage.setItem(key,value);
    return true;
  }catch(error){
    reportStorageFailure(key,error);
    return false;
  }
}
function saveJsonToStorage(key,value){
  try{return saveStorageValue(key,JSON.stringify(value));}
  catch(error){reportStorageFailure(key,error);return false;}
}
function saveTextToStorage(key,value){return saveStorageValue(key,String(value));}
function removeStorageValue(key){
  try{localStorage.removeItem(key);return true;}
  catch(error){reportStorageFailure(key,error);return false;}
}
function saveAll(){
  const saved=[
    saveJsonToStorage(STORAGE_KEY,allData),
    saveJsonToStorage(SETTINGS_KEY,{isLightTheme,themeVariant,dayStartHour,isSplitMode,uiZoom,gridFlow,gridShape,streakViewMode,themeMix,themeTextFlip,themeContrastPreset,showBlockHues,analysisGoals}),
    saveJsonToStorage(ACTIVITIES_KEY,ACTIVITIES),
    saveJsonToStorage(Y_SK,{log:LOG,cfg:CFG})
  ].every(Boolean);
  if(!saved){writeFolderBackup();return false;}
  _dataVersion++;
  writeFolderBackup();
  return true;
}

function dateKey(d){return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function logicalToday(){const d=new Date();if(d.getHours()<dayStartHour)d.setDate(d.getDate()-1);return d;}
function isToday(d){return dateKey(d)===dateKey(logicalToday());}
function todayKey(){return dateKey(selectedDate);}
function realTodayKey(){return dateKey(logicalToday());}
function logicalDateKeyFor(ts){
  const d=new Date(ts);
  if(d.getHours()<dayStartHour) d.setDate(d.getDate()-1);
  return dateKey(d);
}
function getActivity(id){return ACTIVITIES.find(a=>a.id===id)||null;}
function getColor(id){const a=getActivity(id);return a?a.color:'#3d4a63';}
function getEmoji(id){const a=getActivity(id);return a?a.emoji:'';}
function mondayIndex(d){return(d.getDay()+6)%7;}
function shortDateLabel(k){return new Date(k+'T00:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});}
function studyHoursForKey(key){
  const data=allData[key]||{};let h=0;
  Object.values(data).forEach(v=>{
    if(typeof v==='string'&&v==='study')h++;
    else if(v&&typeof v==='object'){if(v.a==='study')h+=0.5;if(v.b==='study')h+=0.5;}
  });return h;
}
const fmtD=ts=>dateKey(new Date(ts));
const daysSince=ts=>(Date.now()-ts)/86400000;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

function fitPillLabels(){ /* phone: the pill strip scrolls sideways */ }

function renderPills(){
  const el = document.getElementById('activityPills');
  if(!el) return;
  el.innerHTML = '';
  ACTIVITIES.forEach(act=>{
    const p = document.createElement('button');
    p.className = `act-pill${act.id===selectedActivity?' active':''}`;
    p.style.setProperty('--pill-color', act.color);
    p.innerHTML =
      `<span class="pill-dot"></span>` +
      `<span class="pill-emoji">${act.emoji}</span>` +
      `<span class="pill-lbl" data-full="${esc(act.label)}">${esc(act.label)}</span>` +
      '';
    p.onclick = ()=>selectActivity(act.id);
    el.appendChild(p);
  });
  requestAnimationFrame(()=>requestAnimationFrame(()=>fitPillLabels(el)));
}
function selectActivity(id){selectedActivity=id;renderPills();}

function openDayStartModal(){
  const sel=document.getElementById('dayStartSelect');
  sel.innerHTML='';
  for(let h=0;h<24;h++){
    const opt=document.createElement('option');
    opt.value=h;
    opt.textContent=String(h).padStart(2,'0')+':00';
    if(h===dayStartHour)opt.selected=true;
    sel.appendChild(opt);
  }
  document.getElementById('dayStartModal').classList.add('open');
}
function closeDayStartModal(){document.getElementById('dayStartModal').classList.remove('open');}
function applyDayStartHour(){
  const n=Number(document.getElementById('dayStartSelect').value);
  if(!Number.isInteger(n)||n<0||n>23){showToast('Enter a number 0-23','warning');return;}
  dayStartHour=n;saveAll();updateDayStartLabel();renderGrid();closeDayStartModal();
  showToast(`Grid now starts at ${String(n).padStart(2,'0')}:00`,'success');
}
function updateDayStartLabel(){
  const el=document.getElementById('dayStartLabel');if(!el)return;
  el.textContent=String(dayStartHour).padStart(2,'0')+':00';
}
function applyUiZoom(){ document.body.style.zoom=''; }
function changeUiZoom(delta,e){
  if(e) e.stopPropagation();
  const step=(e&&e.shiftKey)?delta*5:delta;
  uiZoom=Math.min(1.6,Math.max(0.8,Math.round((uiZoom+step)*100)/100));
  applyUiZoom();saveAll();
}
function resetUiZoom(){uiZoom=1;applyUiZoom();saveAll();}
function applyGridFlow(){
  document.documentElement.style.setProperty('--grid-flow',gridFlow);
  const label=document.getElementById('gridFlowLabel');
  if(label)label.textContent=gridFlow==='column'?'Vertical':'Horizontal';
}
function toggleGridFlow(){gridFlow=(gridFlow==='column')?'row':'column';applyGridFlow();saveAll();}
function applyGridShape(){
  const root=document.documentElement.style;
  if(gridShape==='6x4'){ root.setProperty('--grid-cols',6); root.setProperty('--grid-rows',4); }
  else{ root.setProperty('--grid-cols',8); root.setProperty('--grid-rows',3); }
  const label=document.getElementById('gridShapeLabel');
  if(label)label.textContent=gridShape==='6x4'?'6×4':'3×8';
}
function toggleGridShape(){gridShape=(gridShape==='6x4')?'3x8':'6x4';applyGridShape();saveAll();}

function parseTaskTimeRange(text){
  return window.ChronosTaskTime.parseTaskTimeRange(text);
}
function timedTaskPreview(label){
  return String(label||'').trim().split(/\s+/).slice(0,3).join(' ');
}
function getTimedTaskHours(dk){
  const byHour=Array.from({length:24},()=>[]);
  BLOCKS.forEach((block,idx)=>getBlockChecklist(dk,idx).forEach(item=>{
    const range=parseTaskTimeRange(item.text);
    if(!range)return;
    const isSleep=String(block.name||'').toLowerCase()==='sleep'||/\bsleep\b/i.test(range.label);
    const finish=range.finish<range.start?range.finish+1440:range.finish;
    for(let hour=0;hour<24;hour++){
      for(let dayOffset=0;dayOffset<=1440;dayOffset+=1440){
        const hourStart=hour*60+dayOffset;
        const start=Math.max(hourStart,range.start),end=Math.min(hourStart+60,finish);
        if(start<end)byHour[hour].push({
          text:item.text,detail:item.detail||'',label:range.label,start:start-hourStart,end:end-hourStart,order:range.start,blockIndex:idx,
          isStart:range.start>=hourStart&&range.start<hourStart+60,
          continues:finish>hourStart+60,isSleep
        });
      }
    }
  }));
  byHour.forEach(tasks=>tasks.sort((a,b)=>a.order-b.order));
  return byHour;
}

function renderGrid(){
  const grid=document.getElementById('hourGrid');grid.innerHTML='';
  const now=new Date(),key=dateKey(selectedDate),data=allData[key]||{};
  const timedTasks=getTimedTaskHours(key);
  const _isToday=isToday(selectedDate),curH=now.getHours(),curMin=now.getMinutes();
  const rotPos=hh=>(hh-dayStartHour+24)%24;
  for(let _i=0;_i<24;_i++){
    const h=(dayStartHour+_i)%24;
    const cell=document.createElement('div');
    const val=data[h];
    const isSplit=val&&typeof val==='object';
    const firstId=isSplit?val.a:val;
    const hourTasks=timedTasks[h];
    const isCur=_isToday&&h===curH;
    const isPast=_isToday&&rotPos(h)<rotPos(curH);
    const hasTimedTasks=!firstId&&hourTasks.length>0;
    const schedIdx=(!firstId&&!hasTimedTasks&&showBlockHues)?blockAtHour(h):-1;
    cell.className=`hour-cell${isCur?' current-hour':''}${isPast&&!val?' past-hour':''}${schedIdx>-1?' scheduled':''}${hasTimedTasks?' task-timed':''}`;
    cell.dataset.hour=h;
    cell.setAttribute('role','button');
    cell.setAttribute('tabindex','0');
    const ariaLabel = firstId ? `Hour ${String(h).padStart(2,'0')}:00, ${getActivity(firstId)?.label || 'logged'}` : (hasTimedTasks ? `Hour ${String(h).padStart(2,'0')}:00, task: ${hourTasks.map(task=>[task.text,task.detail].filter(Boolean).join('. ')).join(', ')}` : (schedIdx>-1 ? `Hour ${String(h).padStart(2,'0')}:00, planned ${BLOCKS[schedIdx].name}` : `Hour ${String(h).padStart(2,'0')}:00, empty`));
    cell.setAttribute('aria-label', ariaLabel);
    if(hasTimedTasks)cell.title=hourTasks.map(task=>[task.text,task.detail].filter(Boolean).join('\n')).join('\n\n');
    if(firstId){
      if(!isSplit){
        const fill=document.createElement('div');fill.className='h-fill';fill.style.background=getColor(firstId);cell.appendChild(fill);
      }
      const acc=document.createElement('div');acc.className='h-accent';acc.style.background=getColor(firstId);cell.appendChild(acc);
    }
    if(schedIdx>-1){
      const sh=BLK_HUES[schedIdx%BLK_HUES.length];
      cell.style.setProperty('--blk-hue',sh);
      const sf=document.createElement('div');sf.className='h-sched';cell.appendChild(sf);
    }
    if(hasTimedTasks){hourTasks.forEach(task=>{
      const tf=document.createElement('div');tf.className=`h-task-fill${task.isSleep?' sleep-task':''}`;
      tf.style.setProperty('--task-hue',task.isSleep?'var(--green)':BLK_HUES[task.blockIndex%BLK_HUES.length]);
      tf.style.left=(task.start/60*100)+'%';
      tf.style.width=((task.end-task.start)/60*100)+'%';
      cell.appendChild(tf);
    });}
    const lbl=document.createElement('div');lbl.className='h-label';lbl.textContent=String(h).padStart(2,'0');cell.appendChild(lbl);
    if(isSplit){
      const sp=document.createElement('div');sp.className='h-split';
      ['a','b'].forEach(half=>{
        const hel=document.createElement('div');hel.className='h-half';
        const hid=val[half];
        if(hid){ hel.style.background=getColor(hid)+'40'; hel.textContent=getEmoji(hid); }
        else { hel.dataset.empty='1'; }
        hel.onclick=e=>{e.stopPropagation();if(window.ChronosMobile&&window.ChronosMobile.tapBlocked())return;handleHalfClick(h,half);};
        sp.appendChild(hel);
      });
      cell.appendChild(sp);
    } else {
      const body=document.createElement('div');
      if(hasTimedTasks){
        const startingTasks=hourTasks.filter(task=>task.isStart);
        if(startingTasks.length){
          body.className='h-task-name';
          startingTasks.forEach(task=>{
            const taskCopy=document.createElement('span');
            taskCopy.className=`h-task-line${task.isSleep?' sleep-task':''}`;
            taskCopy.style.setProperty('--task-hue',task.isSleep?'var(--green)':BLK_HUES[task.blockIndex%BLK_HUES.length]);
            taskCopy.style.marginLeft=(task.start/60*100)+'%';
            taskCopy.style.width=(100-task.start/60*100)+'%';
            taskCopy.textContent=`${task.continues?'* ':''}• ${timedTaskPreview(task.label)}`;
            body.appendChild(taskCopy);
          });
        }
      } else if(!firstId&&schedIdx>-1){
        body.className='h-sched-name';
        body.textContent=BLOCKS[schedIdx].name;
      } else {
        body.className=`h-body${!firstId?' empty':''}`;
        body.textContent=firstId?getEmoji(firstId):getEmoji(selectedActivity);
      }
      cell.appendChild(body);
    }
    if(isCur){const n=document.createElement('div');n.className='time-needle';n.style.left=`${(curMin/60)*100}%`;cell.appendChild(n);}
    cell.onclick=()=>{ if(window.ChronosMobile&&window.ChronosMobile.tapBlocked())return; handleHourClick(h); };
    cell.addEventListener('keydown', e => {
      if(e.key==='Enter' || e.key===' '){ e.preventDefault(); handleHourClick(h); }
      else if(e.key==='Delete' || e.key==='Backspace'){ e.preventDefault(); deleteHour(h); }
    });
    grid.appendChild(cell);
  }
  renderStreakCalendar();
}
function startDragPaint(hour){isDragPainting=true;dragOriginHour=hour;dragPaintedCells.clear();}
function paintCell(hour){
  if(dragPaintedCells.has(hour))return;
  dragPaintedCells.add(hour);
  const key=dateKey(selectedDate);
  if(!allData[key])allData[key]={};
  allData[key][hour]=selectedActivity;
  document.querySelectorAll('.hour-cell').forEach(c=>{ if(parseInt(c.dataset.hour)===hour)c.classList.add('drag-paint'); });
}
function endDragPaint(){
  if(!isDragPainting) return;
  isDragPainting=false;
  if(dragPaintedCells.size>0){
    const key=dateKey(selectedDate);
    if(!allData[key])allData[key]={};
    allData[key][dragOriginHour]=selectedActivity;
    saveAll();renderGrid();
    showToast(`Logged ${dragPaintedCells.size+1}h ${getEmoji(selectedActivity)}`,'success');
  }
  dragPaintedCells.clear();
  dragOriginHour=-1;
}
function guardPastEdit(){
  const key=dateKey(selectedDate);
  if(key>=realTodayKey()) return true;
  if(pastEditUnlockedDates.has(key)) return true;
  const label=selectedDate.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
  const ok=confirm(`You're editing a PAST day (${label}), not today.\n\nThis rewrites history for that day — continue?`);
  if(ok) pastEditUnlockedDates.add(key);
  return ok;
}
function guardPastEditByKey(dk){
  if(dk >= realTodayKey()) return true;
  if(pastEditUnlockedDates.has(dk)) return true;
  const d = new Date(dk+'T00:00:00');
  const label = d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
  const ok = confirm(`You're editing a PAST day (${label}). Continue?`);
  if(ok) pastEditUnlockedDates.add(dk);
  return ok;
}
function deleteHour(hour){
  const key=dateKey(selectedDate);
  if(!allData[key] || allData[key][hour]===undefined) return;
  if(!guardPastEdit()) return;
  const prev = allData[key][hour];
  delete allData[key][hour];
  if(!Object.keys(allData[key]).length) delete allData[key];
  saveAll(); renderGrid();
  showUndo(`Cleared ${String(hour).padStart(2,'0')}:00`, () => {
    if(!allData[key]) allData[key]={};
    allData[key][hour]=prev;
    saveAll(); renderGrid();
  });
}
function handleHourClick(hour){
  if(!guardPastEdit())return;
  const key=dateKey(selectedDate);
  if(!allData[key])allData[key]={};
  if(isSplitMode){
    const cur=allData[key][hour]||{};
    if(typeof cur==='string') {
      if (cur === selectedActivity) delete allData[key][hour];
      else allData[key][hour]={a:cur,b:selectedActivity};
    }
    else if(cur.a&&!cur.b) {
      if (cur.a === selectedActivity) delete allData[key][hour];
      else allData[key][hour]={a:cur.a,b:selectedActivity};
    }
    else {
      if (cur.a === selectedActivity && cur.b === selectedActivity) delete allData[key][hour];
      else allData[key][hour]={a:selectedActivity,b:cur.b||null};
    }
    const updated=allData[key][hour];
    if(updated&&typeof updated==='object'&&updated.a&&updated.a===updated.b)allData[key][hour]=updated.a;
  } else {
    if(allData[key][hour]===selectedActivity){delete allData[key][hour];}
    else{allData[key][hour]=selectedActivity;celebrateCell(hour);}
  }
  if(allData[key] && !Object.keys(allData[key]).length)delete allData[key];
  saveAll();renderGrid();
}
function handleHalfClick(hour,half){
  if(!guardPastEdit())return;
  const key=dateKey(selectedDate);if(!allData[key])allData[key]={};
  const cur=allData[key][hour]||{};
  const obj=typeof cur==='string'?{a:cur,b:cur}:{...cur};
  obj[half]=obj[half]===selectedActivity?null:selectedActivity;
  if(!obj.a&&!obj.b)delete allData[key][hour];
  else if(obj.a&&obj.a===obj.b)allData[key][hour]=obj.a;
  else allData[key][hour]=obj;
  if(allData[key] && !Object.keys(allData[key]).length)delete allData[key];
  if(obj[half])celebrateCell(hour);
  saveAll();renderGrid();
}
function handleSplitToggle(hour){
  if(!guardPastEdit())return;
  const key=dateKey(selectedDate);if(!allData[key])allData[key]={};
  const cur=allData[key][hour];
  if(!cur)allData[key][hour]={a:selectedActivity,b:null};
  else if(typeof cur==='string')allData[key][hour]={a:cur,b:null};
  else allData[key][hour]=cur.a||selectedActivity;
  if(!Object.keys(allData[key]).length)delete allData[key];
  saveAll();renderGrid();
}
function normalizeDuplicateSplitHours(data){
  let changed=false;
  Object.values(data||{}).forEach((day)=>{
    if(!day||typeof day!=='object'||Array.isArray(day))return;
    Object.keys(day).forEach((hour)=>{
      const value=day[hour];
      if(value&&typeof value==='object'&&!Array.isArray(value)&&value.a&&value.a===value.b){
        day[hour]=value.a;
        changed=true;
      }
    });
  });
  return changed;
}
function celebrateCell(hour){
  setTimeout(()=>{
    document.querySelectorAll('.hour-cell').forEach(c=>{
      if(parseInt(c.dataset.hour)===hour){c.classList.add('logged');setTimeout(()=>c.classList.remove('logged'),400);}
    });
  },10);
}
function navigateDay(delta){
  selectedDate=new Date(selectedDate);selectedDate.setDate(selectedDate.getDate()+delta);
  updateDayNav();renderGrid();renderBlocks();
  if(analysisOpen)renderAnalysisTab(activeAnalysisTab);
}
function goToToday(){selectedDate=logicalToday();updateDayNav();renderGrid();renderBlocks();if(analysisOpen)renderAnalysisTab(activeAnalysisTab);}
function updateDayNav(){
  const dateLabel=document.getElementById('dayNavDate');
  if(dateLabel) dateLabel.textContent=isToday(selectedDate)?'Today':selectedDate.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
}
function clearDay(){
  if(!confirm(`Clear activity data for ${todayKey()}?`))return;
  delete allData[todayKey()];saveAll();renderGrid();showToast('🗑 Day cleared','warning');
}
function computeCurrentStreak(){
  let streak=0,check=new Date();
  while(true){const k=dateKey(check);if(allData[k]&&Object.keys(allData[k]).length){streak++;check.setDate(check.getDate()-1);}else break;}
  return streak;
}
function openStreakJump(){
  const inp=$('streakJumpInput');if(!inp)return;
  inp.value=dateKey(selectedDate);
  if(inp.showPicker){try{inp.showPicker();return;}catch(e){}}
  inp.click();
}
function jumpToStreakDate(val){
  if(!val)return;
  const d=new Date(val+'T00:00:00');if(isNaN(d))return;
  selectedDate=d;updateDayNav();renderGrid();renderBlocks();
}
function renderStreakCalendar(){
  const grid=document.getElementById('streakGrid');grid.innerHTML='';
  const today=new Date();today.setHours(0,0,0,0);
  const todayMon=mondayIndex(today);
  const endOfWeek=new Date(today);endOfWeek.setDate(today.getDate()+(6-todayMon));
  const start=new Date(endOfWeek);start.setDate(endOfWeek.getDate()-27);
  for(let i=0;i<28;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);
    const k=dateKey(d);const fut=d>today;const sh=fut?0:studyHoursForKey(k);
    const cell=document.createElement('div');
    cell.className=`streak-cell${isToday(d)?' today-cell':''}${fut?' future':''}`;
    if(!fut){
      const r=sh/HEATMAP_SCALE;
      cell.style.background=sh>0?(r>=1?'#34d399':r>=0.66?'#249157':r>=0.33?'#1f5c41':'#1c3a2e'):'var(--bg1)';
    }
    const num=document.createElement('span');num.className='sc-num';num.textContent=d.getDate();cell.appendChild(num);
    const tip=document.createElement('div');tip.className='streak-tip';tip.textContent=fut?k:`${k}: ${sh}h`;cell.appendChild(tip);
    cell.onclick=()=>{selectedDate=new Date(d);updateDayNav();renderGrid();renderBlocks();};
    grid.appendChild(cell);
  }
}

let timelineWeekOffset = 0;
function setStreakView(mode){
  if(mode==='stream')mode='heatmap';
  streakViewMode=mode;
  const heat=document.getElementById('streakGrid');
  const dow=document.getElementById('streakDowRow');
  const timeline=document.getElementById('timelineWrap');
  const heatBtn=document.getElementById('streakViewBtn');
  const timelineBtn=document.getElementById('timelineViewBtn');
  if(heat)heat.style.display='none';if(timeline)timeline.style.display='none';
  if(dow)dow.style.display='none';
  if(heatBtn)heatBtn.classList.remove('active');if(timelineBtn)timelineBtn.classList.remove('active');
  if(mode==='timeline'){
    if(timeline)timeline.style.display='flex';
    if(timelineBtn)timelineBtn.classList.add('active');
    renderTimelineStrips();
  }else{
    if(heat)heat.style.display='grid';
    if(dow)dow.style.display='grid';
    if(heatBtn)heatBtn.classList.add('active');
  }
}
function shiftTimelineWeek(dir){
  const next=timelineWeekOffset+dir;
  if(next>0)return;
  timelineWeekOffset=next;
  renderTimelineStrips();
}
function renderTimelineStrips(){
  const wrap=document.getElementById('timelineSvgWrap');
  if(!wrap||streakViewMode!=='timeline')return;
  const today=new Date();today.setHours(0,0,0,0);
  const todayMon=mondayIndex(today);
  const thisWeekStart=new Date(today);thisWeekStart.setDate(today.getDate()-todayMon);
  const weekStart=new Date(thisWeekStart);weekStart.setDate(thisWeekStart.getDate()+timelineWeekOffset*7);
  const dateList=[];for(let i=0;i<7;i++){const d=new Date(weekStart);d.setDate(weekStart.getDate()+i);dateList.push(d);}
  document.getElementById('timelineNextBtn').disabled=(timelineWeekOffset===0);
  const lbl=document.getElementById('timelineWeekLabel');
  lbl.textContent=timelineWeekOffset===0?'this week':(timelineWeekOffset===-1?'last week':`${Math.abs(timelineWeekOffset)} weeks ago`);
  const activeIds=ACTIVITIES.map(a=>a.id);
  const dowLabels=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const W=800,rowH=30,padL=34,padR=6,padT=6,padB=16,rowGap=4;
  const plotW=W-padL-padR;
  const H=padT+7*(rowH+rowGap)-rowGap+padB;
  const hourW=plotW/24;
  const rotPos=hh=>(hh-dayStartHour+24)%24;
  let svg=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">`;
  [0,6,12,18,24].forEach(hh=>{
    const x=padL+hh*hourW;
    svg+=`<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT+7*(rowH+rowGap)-rowGap}" stroke="var(--border)" stroke-width="1"/>`;
    const actualHour=(dayStartHour+hh)%24;
    const timeLabel=actualHour===0?'12am':actualHour===12?'12pm':actualHour<12?actualHour+'am':(actualHour-12)+'pm';
    svg+=`<text class="stream-axis-label" x="${x}" y="${H-4}" text-anchor="middle">${timeLabel}</text>`;
  });
  dateList.forEach((d,rowIdx)=>{
    const y=padT+rowIdx*(rowH+rowGap);
    const k=dateKey(d);
    const isFuture=d>today;
    svg+=`<text class="timeline-row-label" x="0" y="${y+rowH/2+3}">${dowLabels[rowIdx]}</text>`;
    if(isFuture){
      svg+=`<rect x="${padL}" y="${y}" width="${plotW}" height="${rowH}" rx="4" fill="var(--bg2)" opacity="0.3"/>`;
      return;
    }
    const dayData=allData[k]||{};
    svg+=`<rect x="${padL}" y="${y}" width="${plotW}" height="${rowH}" rx="4" fill="var(--bg2)"/>`;
    for(let h=0;h<24;h++){
      const v=dayData[h];if(!v)continue;
      const segX=padL+rotPos(h)*hourW;
      if(typeof v==='string'){
        const act=getActivity(v);if(!act)continue;
        svg+=`<rect class="timeline-seg" data-act="${v}" data-day="${k}" data-hour="${h}" x="${segX}" y="${y}" width="${hourW}" height="${rowH}" fill="${act.color}" fill-opacity="0.88"/>`;
      }else if(typeof v==='object'){
        if(v.a){
          const act=getActivity(v.a);
          if(act) svg+=`<rect class="timeline-seg" data-act="${v.a}" data-day="${k}" data-hour="${h}" x="${segX}" y="${y}" width="${hourW}" height="${rowH/2}" fill="${act.color}" fill-opacity="0.88"/>`;
        }
        if(v.b){
          const act=getActivity(v.b);
          if(act) svg+=`<rect class="timeline-seg" data-act="${v.b}" data-day="${k}" data-hour="${h}" x="${segX}" y="${y+rowH/2}" width="${hourW}" height="${rowH/2}" fill="${act.color}" fill-opacity="0.88"/>`;
        }
      }
    }
    if(isToday(d)){
      const now=new Date();
      const nowH=now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
      const nx=padL+rotPos(nowH)*hourW;
      svg+=`<line x1="${nx}" y1="${y-1}" x2="${nx}" y2="${y+rowH+1}" stroke="var(--blue)" stroke-width="2"/>`;
      svg+=`<circle cx="${nx}" cy="${y}" r="3" fill="var(--blue)"/>`;
    }
  });
  svg+=`</svg>`;
  wrap.innerHTML=svg+`<div class="stream-tooltip" id="timelineTooltip"></div>`;
  const tip=document.getElementById('timelineTooltip');
  wrap.querySelectorAll('.timeline-seg').forEach(seg=>{
    seg.addEventListener('mousemove',e=>{
      const rect=wrap.getBoundingClientRect();
      const id=seg.dataset.act,h=seg.dataset.hour,dayK=seg.dataset.day;
      const act=getActivity(id);
      tip.textContent=`${act.emoji} ${act.label} — ${shortDateLabel(dayK)} ${String(h).padStart(2,'0')}:00`;
      tip.style.left=Math.min(rect.width-10,e.clientX-rect.left+10)+'px';
      tip.style.top=(e.clientY-rect.top-24)+'px';
      tip.classList.add('show');
    });
    seg.addEventListener('mouseleave',()=>tip.classList.remove('show'));
  });
  renderTimelineLegend(activeIds,dateList);
}
function renderTimelineLegend(activeIds,dateList){
  const legend=document.getElementById('timelineLegend');if(!legend)return;
  const totals={};activeIds.forEach(id=>totals[id]=0);
  dateList.forEach(d=>{
    const map=activityHourMapForKey(dateKey(d));
    Object.entries(map).forEach(([id,hrs])=>{
      totals[id]=(totals[id]||0)+Object.values(hrs).reduce((s,v)=>s+v,0);
    });
  });
  legend.innerHTML='';
  activeIds.forEach(id=>{
    const act=getActivity(id);if(!act||totals[id]<=0)return;
    const item=document.createElement('div');
    item.className='stream-legend-item';
    const hours=fmtHrShort(totals[id]);
    item.title=`${act.label}: ${hours} tracked hours`;
    item.setAttribute('aria-label',`${act.label}, ${hours} tracked hours`);
    item.innerHTML=`<span class="stream-legend-dot" style="background:${act.color}"></span><span class="stream-legend-emoji">${act.emoji}</span><span class="stream-legend-label">${esc(act.label)}</span><span class="stream-legend-hours">${hours}h</span>`;
    legend.appendChild(item);
  });
}
function activityHourMapForKey(key){
  const data=allData[key]||{};
  const map={};
  for(let h=0;h<24;h++){
    const v=data[h];if(!v)continue;
    if(typeof v==='string'){
      (map[v]=map[v]||{})[h]=(map[v][h]||0)+1;
    }else if(typeof v==='object'){
      if(v.a){(map[v.a]=map[v.a]||{})[h]=(map[v.a][h]||0)+0.5;}
      if(v.b){(map[v.b]=map[v.b]||{})[h]=(map[v.b][h]||0)+0.5;}
    }
  }
  return map;
}

function fmtHrShort(h){ return (h%1===0)?String(h):h.toFixed(1); }


let _dayDataCache = {};
function dateFromAnalysisKey(key){
  if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
  const date=new Date(`${key}T12:00:00`);
  return Number.isNaN(date.getTime())||dateKey(date)!==key?null:date;
}
function analysisDateKeys(start,end){
  if(!(start instanceof Date)||!(end instanceof Date)||!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))return [];
  const first=new Date(start);first.setHours(12,0,0,0);
  const last=new Date(end);last.setHours(12,0,0,0);
  const days=Math.round((last-first)/86400000)+1;
  if(!Number.isFinite(days)||days<1||days>366)return [];
  const keys=[];
  for(let i=0;i<days;i++){
    const date=new Date(first);date.setDate(first.getDate()+i);keys.push(dateKey(date));
  }
  return keys;
}
function buildDayData(DAYS,offset=0,endDate=selectedDate){
  const end=new Date(endDate);end.setHours(12,0,0,0);end.setDate(end.getDate()-offset);
  const start=new Date(end);start.setDate(end.getDate()-DAYS+1);
  return buildDayDataForKeys(analysisDateKeys(start,end));
}
function buildDayDataForKeys(dateKeys){
  const key = dateKeys.join(',') + '|' + _dataVersion + '|' + dayStartHour;
  if(_dayDataCache[key]) return _dayDataCache[key];
  const dayData=[];
  for(const k of dateKeys){
    const d=dateFromAnalysisKey(k);const data=allData[k]||{};
    let study=0,procrast=0,wasted=0,total=0;
    Object.values(data).forEach(v=>{
      const ids=typeof v==='string'?[v]:(v?[v.a,v.b].filter(Boolean):[]);
      ids.forEach(id=>{const amt=typeof v==='string'?1:0.5;total+=amt;
        if(id==='study')study+=amt;
        else if(id==='procrastination')procrast+=amt;
        else if(id==='wasted')wasted+=amt;
      });
    });
    let firstStudy=null;
    for(let h=0;h<24;h++){const v=data[h];if(v==='study'||(v&&typeof v==='object'&&(v.a==='study'||v.b==='study'))){firstStudy=h;break;}}
    let maxStreak=0,curAct=null,curStr=0;
    for(let h=0;h<24;h++){const v=data[h];const aid=v?(typeof v==='string'?v:(v.a||null)):null;if(aid&&aid===curAct){curStr++;}else{maxStreak=Math.max(maxStreak,curStr);curAct=aid;curStr=aid?1:0;}}
    maxStreak=Math.max(maxStreak,curStr);
    let transitions=0;
    Object.values(data).forEach(v=>{if(v&&typeof v==='object'&&v.a&&v.b&&v.a!==v.b)transitions++;});
    const dRef=new Date(d);dRef.setHours(0,0,0,0);
    const capH=k===realTodayKey()?new Date().getHours():22;
    let unloggedWaking=0;
    for(let h=7;h<=Math.min(22,capH);h++){if(!data[h])unloggedWaking++;}
    dayData.push({k,d:dRef,study,procrast,wasted,total,firstStudy,maxStreak,transitions,unloggedWaking,logged:total});
  }
  _dayDataCache[key]=dayData;
  const cacheKeys=Object.keys(_dayDataCache);
  if(cacheKeys.length>24)delete _dayDataCache[cacheKeys[0]];
  return dayData;
}







function taskStatsForDay(dk){
  const stats={completed:0,open:0,carried:0,late:0};
  const day=BLOCK_NOTES[dk]||{};
  Object.values(day).forEach(raw=>{
    const items=Array.isArray(raw)?raw:[];
    items.forEach(it=>{
      if(it.done){
        stats.completed++;
        const planned=it.plannedDate||dk,completed=it.completedOn||'';
        if(completed&&completed>planned)stats.late++;
      }else if(it.movedFrom) stats.carried++;
      else stats.open++;
    });
  });
  return stats;
}
function activityHoursForDay(dk,activityId){
  return Object.values(allData[dk]||{}).reduce((hours,value)=>{
    if(typeof value==='string')return hours+(value===activityId?1:0);
    if(value&&typeof value==='object')return hours+(value.a===activityId?0.5:0)+(value.b===activityId?0.5:0);
    return hours;
  },0);
}






function computeMainNudge(){
  const dayData = buildDayData(7,0,logicalToday());
  if(!dayData.length) return 'Ready when you are. Log your first hour.';
  const today = dayData[dayData.length-1];
  let parts = [];
  if(today.unloggedWaking > 3) parts.push(`⚠️ ${today.unloggedWaking}h unlogged today`);
  if(today.study > 0) parts.push(`📈 ${today.study}h logged today`);
  return parts.length ? parts.join('  ·  ') : 'Ready when you are. Log your first hour.';
}
function renderMainNudge(){
  const el=$('mfNudge');if(!el)return;
  try{ el.innerHTML=computeMainNudge(); }catch(e){ el.textContent=''; }
}

const EMOJI_PALETTE=[
  '📚','💻','✍️','🎯','🧠','📖','📝','🔬','🧮','🎓',
  '💼','📞','📧','🗂️','📊','⏰','☕','🍽️','💧','🚿',
  '🛌','💤','🧘','🏃','🏋️','🚶','🚴','🧺','🧹','🩺',
  '💊','🦷','🧴','🎮','📱','🎵','🎨','📷','🎧','📺',
  '🚗','✈️','🛒','👥','🐕','🌱','☀️','🌙','⚡','🔥',
  '✅','⭐','🧩','🍎','🥗','🍵','🧊','💰','🙏'
];
let _emojiPickerTarget=null;
function openEmojiPicker(inputEl){
  const pop=document.getElementById('emojiPickerPopover');
  if(_emojiPickerTarget===inputEl && pop.classList.contains('open')){ closeEmojiPicker(); return; }
  _emojiPickerTarget=inputEl;
  pop.innerHTML=EMOJI_PALETTE.map(em=>`<button type="button" class="emoji-picker-opt" onclick="pickEmoji('${em}')">${em}</button>`).join('');
  const r=inputEl.getBoundingClientRect();
  pop.style.left=Math.min(r.left,window.innerWidth-250)+'px';
  pop.style.top=(r.bottom+6)+'px';
  pop.classList.add('open');
}
function pickEmoji(em){
  if(_emojiPickerTarget){
    _emojiPickerTarget.value=em;
    _emojiPickerTarget.dispatchEvent(new Event('change',{bubbles:true}));
  }
  closeEmojiPicker();
}
function closeEmojiPicker(){
  const pop=document.getElementById('emojiPickerPopover');
  pop.classList.remove('open');
  _emojiPickerTarget=null;
}
document.addEventListener('click',e=>{
  const pop=document.getElementById('emojiPickerPopover');
  if(pop&&pop.classList.contains('open')&&!pop.contains(e.target)&&e.target!==_emojiPickerTarget){
    closeEmojiPicker();
  }
});
function openCategoryEditor(){renderCategoryEditList();document.getElementById('categoryEditorModal').classList.add('open');}
function closeCategoryEditor(){
  const m=document.getElementById('categoryEditorModal');
  if(!m.classList.contains('open'))return;
  commitCategoryEdits();m.classList.remove('open');
  if(!getActivity(selectedActivity)&&ACTIVITIES.length)selectedActivity=ACTIVITIES[0].id;
  renderPills();renderGrid();
}
function renderCategoryEditList(){
  const list=document.getElementById('categoryEditList');list.innerHTML='';
  ACTIVITIES.forEach((act,idx)=>{
    const row=document.createElement('div');row.className='cat-edit-row';row.dataset.idx=idx;
    const dop=typeof act.dopamine==='number'?act.dopamine:0;
    const dopCol=dop>0?'var(--green)':dop<0?'var(--red)':'var(--t3)';
    row.innerHTML=`<div class="cat-edit-top">
      <div class="cat-edit-reorder">
        <button class="cat-edit-move" onclick="moveCategory(${idx},-1)" ${idx===0?'disabled':''} title="Move up">▲</button>
        <button class="cat-edit-move" onclick="moveCategory(${idx},1)" ${idx===ACTIVITIES.length-1?'disabled':''} title="Move down">▼</button>
      </div>
      <button class="cat-edit-swatch" style="background:${act.color}"><input type="color" value="${act.color}" data-field="color"/></button>
      <input class="cat-edit-emoji" maxlength="2" value="${act.emoji}" data-field="emoji" readonly onclick="openEmojiPicker(this)"/>
      <input class="cat-edit-label" value="${esc(act.label)}" data-field="label" placeholder="Name"/>
      <input class="cat-edit-key" maxlength="1" value="${esc(act.key||'')}" data-field="key" placeholder="#"/>
      <button class="cat-edit-delete" onclick="deleteCategory(${idx})">✕</button>
    </div>
    <div class="cat-edit-dop-row">
      <span class="cat-edit-dop-lbl" style="color:${dopCol}">${dop>0?'Good +'+dop:dop<0?'Bad '+dop:'Neutral'}</span>
      <input type="range" class="cat-edit-dop-slider" data-field="dopamine" min="-100" max="100" step="5" value="${dop}"
        title="Good/Bad Dopamine — drives every Good/Bad/Neutral breakdown in Analysis"
        oninput="this.previousElementSibling.textContent=this.value>0?'Good +'+this.value:this.value<0?'Bad '+this.value:'Neutral';
                 this.previousElementSibling.style.color=this.value>0?'var(--green)':this.value<0?'var(--red)':'var(--t3)';"/>
    </div>`;
    list.appendChild(row);
  });
}
function commitCategoryEdits(){
  document.querySelectorAll('#categoryEditList .cat-edit-row').forEach(row=>{
    const idx=parseInt(row.dataset.idx);if(!ACTIVITIES[idx])return;
    const color=row.querySelector('[data-field="color"]').value||ACTIVITIES[idx].color;
    const emoji=row.querySelector('[data-field="emoji"]').value.trim()||ACTIVITIES[idx].emoji;
    const label=row.querySelector('[data-field="label"]').value.trim()||ACTIVITIES[idx].label;
    const key=row.querySelector('[data-field="key"]').value.trim();
    const dopSlider=row.querySelector('[data-field="dopamine"]');
    const dopamine=dopSlider?parseInt(dopSlider.value)||0:(ACTIVITIES[idx].dopamine||0);
    ACTIVITIES[idx]={...ACTIVITIES[idx],color,emoji,label,key,dopamine};
  });saveAll();
}
function moveCategory(idx,dir){
  commitCategoryEdits();
  const target=idx+dir;
  if(target<0||target>=ACTIVITIES.length)return;
  [ACTIVITIES[idx],ACTIVITIES[target]]=[ACTIVITIES[target],ACTIVITIES[idx]];
  saveAll();renderCategoryEditList();
}
function addCategory(){
  commitCategoryEdits();
  const usedKeys=new Set(ACTIVITIES.map(a=>a.key));
  let nextKey='';for(let i=1;i<=9;i++){if(!usedKeys.has(String(i))){nextKey=String(i);break;}}
  const palette=['#86efac','#d8b4fe','#93c5fd','#fde047','#fca5a5','#f9a8d4','#38bdf8','#fb923c','#2dd4bf'];
  ACTIVITIES.push({id:'cat_'+Date.now(),label:'New Category',emoji:'✨',color:palette[ACTIVITIES.length%palette.length],key:nextKey,dopamine:0});
  saveAll();renderCategoryEditList();
}
function deleteCategory(idx){
  if(ACTIVITIES.length<=1){showToast('⚠ Keep at least one category','warning');return;}
  commitCategoryEdits();if(!confirm(`Delete "${ACTIVITIES[idx].label}"?`))return;
  ACTIVITIES.splice(idx,1);saveAll();renderCategoryEditList();
}
function resetCategoriesToDefault(){
  if(!confirm('Reset to default categories?'))return;
  ACTIVITIES=JSON.parse(JSON.stringify(DEFAULT_ACTIVITIES));saveAll();renderCategoryEditList();
}
document.addEventListener('input',e=>{
  if(e.target&&e.target.matches('#categoryEditList [data-field="color"]'))
    e.target.closest('.cat-edit-swatch').style.background=e.target.value;
});

const THEME_VARIANTS=['default','contrast','modern','forest','ocean','rose'];
function applyThemeVariant(){
  document.body.classList.remove('contrast','modern','forest','ocean','rose');
  if(themeVariant!=='default') document.body.classList.add(themeVariant);
  document.querySelectorAll('.theme-preview-option').forEach((option)=>{
    const selected=option.dataset.theme===themeVariant;
    option.classList.toggle('selected',selected);
    option.setAttribute('aria-pressed',String(selected));
  });
}
function setThemeVariant(variant){
  if(!THEME_VARIANTS.includes(variant))return;
  themeVariant=variant;
  applyThemeVariant();
  saveAll();
}
function getFullBackupObject(){
  return {
    data: allData, activities: ACTIVITIES,
    yadoro: {log: LOG, cfg: CFG},
    permaItems: PERMA_ITEMS,
    blockSchedule: BLOCKS, blockNotes: BLOCK_NOTES, blockSummary: BLOCK_SUMMARY, analysisGoals,
    dayStartHour, isSplitMode, uiZoom, gridFlow, gridShape, streakViewMode,
    themeVariant, isLightTheme, themeMix, themeTextFlip, themeContrastPreset,
    version: 5, exportedAt: new Date().toISOString()
  };
}
function exportData(){ return window.ChronosMobile.shareBackup(); }
function copyBackup(){
  const json=JSON.stringify(getFullBackupObject(),null,2);
  navigator.clipboard.writeText(json).then(()=>{
    showToast('📋 Full data copied to clipboard — paste anywhere to save!','success');
  }).catch(()=>{
    const ta=document.createElement('textarea');ta.value=json;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
    showToast('📋 Data copied to clipboard','success');
  });
}
const FSDB_NAME='hayal_fsdb', FSDB_STORE='handles';
function fsdbOpen(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(FSDB_NAME,1);
    req.onupgradeneeded=()=>{ req.result.createObjectStore(FSDB_STORE); };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function fsdbSet(key,val){
  const db=await fsdbOpen();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(FSDB_STORE,'readwrite');
    tx.objectStore(FSDB_STORE).put(val,key);
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error);
  });
}
async function fsdbGet(key){
  const db=await fsdbOpen();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(FSDB_STORE,'readonly');
    const req=tx.objectStore(FSDB_STORE).get(key);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
let folderHandle=null;
let folderBackupOK=false;
async function connectBackupFolder(){
  if(!('showDirectoryPicker' in window)){ showToast('Folder backup not supported in this browser','warning'); return; }
  try{
    const handle=await window.showDirectoryPicker({mode:'readwrite'});
    folderHandle=handle; folderBackupOK=true;
    await fsdbSet('backupDir',handle);
    showToast('📁 Backup folder connected: '+handle.name,'success');
    writeFolderBackup();
  }catch(e){}
}
async function tryRestoreFolderHandle(){
  if(!('showDirectoryPicker' in window))return;
  try{
    const handle=await fsdbGet('backupDir');
    if(!handle)return;
    folderHandle=handle;
    const perm=await handle.queryPermission({mode:'readwrite'});
    folderBackupOK=(perm==='granted');
    if(folderBackupOK)writeFolderBackup();
  }catch(e){}
}
let _folderWriteTimer=null;
function writeFolderBackup(){
  if(!folderHandle||!folderBackupOK)return;
  clearTimeout(_folderWriteTimer);
  _folderWriteTimer=setTimeout(async ()=>{
    try{
      const fileHandle=await folderHandle.getFileHandle('HAyAL-backup.json',{create:true});
      const writable=await fileHandle.createWritable();
      await writable.write(JSON.stringify(getFullBackupObject(),null,2));
      await writable.close();
      saveTextToStorage(AUTO_BACKUP_KEY,Date.now());
    }catch(e){ console.warn('Folder backup write failed',e); folderBackupOK=false; }
  },600);
}
function importData(e){
  const file=e.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=ev=>{
    try{
      const parsed=JSON.parse(ev.target.result);
      const p=window.ChronosBackupValidation.validateBackup(parsed);
      if(!confirm('Replace ALL data with imported file?'))return;
      allData=p.data||{};
      normalizeDuplicateSplitHours(allData);
      if(Array.isArray(p.activities)&&p.activities.length)ACTIVITIES=ensureActivityTiers(p.activities);
      if(p.yadoro){if(p.yadoro.log)LOG=p.yadoro.log;if(p.yadoro.cfg)CFG={...CFG,...p.yadoro.cfg};}
      if(Array.isArray(p.permaItems)){PERMA_ITEMS=p.permaItems;savePermaItems();}
      else if(p.permaNotes)saveTextToStorage(PERMA_NOTES_KEY,p.permaNotes);
      if(Array.isArray(p.blockSchedule)&&p.blockSchedule.length){BLOCKS=p.blockSchedule;saveBlockSchedule();}
      if(p.blockNotes){BLOCK_NOTES=p.blockNotes;saveBlockNotesStore();}
      if(p.blockSummary){BLOCK_SUMMARY=p.blockSummary;saveBlockSummaryStore();}
      if(Number.isInteger(p.dayStartHour))dayStartHour=p.dayStartHour;
      if(typeof p.isSplitMode==='boolean')isSplitMode=p.isSplitMode;
      if(typeof p.uiZoom==='number' && p.uiZoom>=0.8 && p.uiZoom<=1.6) uiZoom=p.uiZoom;
      if(p.gridFlow==='column'||p.gridFlow==='row') gridFlow=p.gridFlow;
      if(p.gridShape==='3x8'||p.gridShape==='6x4') gridShape=p.gridShape;
      if(['heatmap','timeline'].includes(p.streakViewMode)) streakViewMode=p.streakViewMode;
      if(THEME_VARIANTS.includes(p.themeVariant)) themeVariant=p.themeVariant;
      if(typeof p.isLightTheme==='boolean') isLightTheme=p.isLightTheme;
      if(typeof p.themeMix==='number') themeMix=p.themeMix;
      if(typeof p.themeTextFlip==='number') themeTextFlip=p.themeTextFlip;
      themeContrastPreset=['aa','aaa'].includes(p.themeContrastPreset)
        ? p.themeContrastPreset
        : (typeof p.themeTextFlip==='number'&&p.themeTextFlip>=87?'aaa':'aa');
      themeTextFlip=themeContrastPreset==='aaa'?100:0;
      analysisGoals=p.analysisGoals?{...p.analysisGoals}:{studyWeekly:10,sleepDaily:8};
      document.body.classList.toggle('light',isLightTheme);
      applyThemeVariant();
      updateDayStartLabel();
      applyUiZoom();applyGridFlow();applyGridShape();
      applyThemeMix(themeMix);
      initSplitBtn();
      initBlockHuesBtn();
      saveAll();renderAll();initPermaNotes();renderBlocks();
      setStreakView(streakViewMode);
      showToast('✅ Full backup imported','success');
    }catch(err){console.error(err);showToast(`❌ Invalid backup: ${err.message}`,'warning');}
  };
  reader.readAsText(file);e.target.value='';
}
function maybeRunAutoBackup(){ if(window.ChronosMobile) window.ChronosMobile.autoBackup(); }

function toggleMenu(e) { e.stopPropagation(); document.getElementById('flyoutMenu').classList.toggle('open'); }
document.addEventListener('click', (e) => {
  const menu = document.getElementById('flyoutMenu');
  if (menu && menu.classList.contains('open') && !e.target.closest('.menu-container')) menu.classList.remove('open');
});
function initSplitBtn(){
  const btn=document.getElementById('splitBtn');
  if(btn){
    btn.textContent = isSplitMode ? '✂ Split: ON' : '✂ Split: OFF';
    btn.style.color = isSplitMode ? 'var(--blue)' : 'var(--t1)';
  }
}
function toggleSplitMode(){isSplitMode=!isSplitMode;initSplitBtn();}
function initBlockHuesBtn(){
  const btn=document.getElementById('blockHuesBtn');
  if(btn){
    btn.textContent = showBlockHues ? '🎨 Block hues in grid: ON' : '🎨 Block hues in grid: OFF';
    btn.style.color = showBlockHues ? 'var(--blue)' : 'var(--t1)';
  }
}
function toggleBlockHues(){showBlockHues=!showBlockHues;initBlockHuesBtn();saveAll();renderGrid();}

function showToast(msg,type='info',duration=2500){
  const tc=document.getElementById('toastContainer');
  const t=document.createElement('div');
  t.className=`toast ${type}`;t.textContent=msg;tc.appendChild(t);
  setTimeout(()=>{t.style.opacity='0';t.style.transform='translateX(20px)';t.style.transition='0.3s';setTimeout(()=>t.remove(),300);},duration);
}
function showUndo(msg,restoreFn,duration=6000){
  const tc=document.getElementById('toastContainer');
  const t=document.createElement('div');
  t.className='toast warning';
  const span=document.createElement('span');span.textContent=msg;
  const btn=document.createElement('button');btn.className='toast-undo';btn.textContent='Undo';
  btn.onclick=()=>{ restoreFn(); t.remove(); };
  t.appendChild(span);t.appendChild(btn);tc.appendChild(t);
  setTimeout(()=>{t.style.opacity='0';t.style.transform='translateX(20px)';t.style.transition='0.3s';setTimeout(()=>t.remove(),300);},duration);
}

function loadBlockData(){
  try{ BLOCK_NOTES=JSON.parse(localStorage.getItem(BLOCK_NOTES_KEY)||'{}'); }catch(e){ BLOCK_NOTES={}; }
  try{ BLOCK_SUMMARY=JSON.parse(localStorage.getItem(BLOCK_SUMMARY_KEY)||'{}'); }catch(e){ BLOCK_SUMMARY={}; }
  try{
    const sched=JSON.parse(localStorage.getItem(BLOCK_SCHEDULE_KEY)||'null');
    if(Array.isArray(sched)&&sched.length)BLOCKS=sched;
  }catch(e){}
  const alreadyCurrent=BLOCKS.length===2&&BLOCKS[0].name==='Tasks'&&BLOCKS[0].start===null&&BLOCKS[1].name==='Sleep'&&typeof BLOCKS[1].start==='number';
  if(!alreadyCurrent){
    const merged={};
    Object.entries(BLOCK_NOTES||{}).forEach(([dk,day])=>{
      const items=Object.values(day||{}).flatMap(v=>Array.isArray(v)?v:[]);
      if(items.length)merged[dk]={0:items.map(it=>({...it,plannedDate:it.plannedDate||dk}))};
    });
    BLOCK_NOTES=merged;
    const summaries={};
    Object.entries(BLOCK_SUMMARY||{}).forEach(([dk,day])=>{
      const text=Object.values(day||{}).filter(v=>String(v||'').trim()).join('\n\n');
      if(text)summaries[dk]={1:text};
    });
    BLOCK_SUMMARY=summaries;
    BLOCKS=[{name:'Tasks',start:null,noExpand:false},{name:'Sleep',start:23,duration:8,noExpand:false}];
    saveBlockSchedule();saveBlockNotesStore();saveBlockSummaryStore();
  }else{
    BLOCKS[0].start=null;BLOCKS[0].noExpand=false;
    BLOCKS[1].start=typeof BLOCKS[1].start==='number'?BLOCKS[1].start:23;
    BLOCKS[1].duration=typeof BLOCKS[1].duration==='number'?BLOCKS[1].duration:8;
    BLOCKS[1].noExpand=false;
    let movedLegacy=false;
    Object.entries(BLOCK_NOTES||{}).forEach(([dk,day])=>{
      const sleepItems=Array.isArray(day&&day[1])?day[1]:[];
      if(!sleepItems.length)return;
      if(!day[0])day[0]=[];
      day[0].push(...sleepItems.map(it=>({...it,plannedDate:it.plannedDate||dk})));
      delete day[1];movedLegacy=true;
    });
    if(movedLegacy)saveBlockNotesStore();
  }
}
function saveBlockSchedule(){ saveJsonToStorage(BLOCK_SCHEDULE_KEY,BLOCKS); }
function saveBlockNotesStore(){ saveJsonToStorage(BLOCK_NOTES_KEY,BLOCK_NOTES); }
function saveBlockSummaryStore(){ saveJsonToStorage(BLOCK_SUMMARY_KEY,BLOCK_SUMMARY); }
function getBlockSummary(dk,idx){ return (BLOCK_SUMMARY[dk]&&BLOCK_SUMMARY[dk][idx])||''; }
function setBlockSummary(dk,idx,text){
  if(!BLOCK_SUMMARY[dk])BLOCK_SUMMARY[dk]={};
  BLOCK_SUMMARY[dk][idx]=text;
  saveBlockSummaryStore();
}
function blkPad(n){ return String(n).padStart(2,'0'); }
function blkFormatTime(h){ return blkPad(Math.floor(h))+':00'; }
function blkIsTimed(i){ return typeof BLOCKS[i].start==='number'; }
function blkGetEnd(i){
  for(let step=1;step<BLOCKS.length;step++){
    const j=(i+step)%BLOCKS.length;
    if(blkIsTimed(j)) return BLOCKS[j].start;
  }
  if(typeof BLOCKS[i].duration==='number') return (BLOCKS[i].start+BLOCKS[i].duration)%24;
  return BLOCKS[i].start;
}
function blkGetDuration(i){ if(!blkIsTimed(i))return 0; const s=BLOCKS[i].start,e=blkGetEnd(i); let d=e-s; if(d<=0)d+=24; return d; }
function blkGetWhen(i){ if(!blkIsTimed(i))return ''; return blkFormatTime(BLOCKS[i].start)+' – '+blkFormatTime(blkGetEnd(i)); }
function blkGetCurrentIndex(){
  const now=new Date(),h=now.getHours(),m=now.getMinutes(),nowDec=h+m/60;
  for(let i=0;i<BLOCKS.length;i++){
    if(!blkIsTimed(i))continue;
    const s=BLOCKS[i].start,e=blkGetEnd(i);
    if(s<e){ if(nowDec>=s&&nowDec<e)return i; }
    else{ if(nowDec>=s||nowDec<e)return i; }
  }
  const listIdx=BLOCKS.findIndex(b=>b.name!=='Sleep'&&!b.noExpand);
  return listIdx>-1?listIdx:BLOCKS.findIndex(b=>b.name==='Sleep');
}
function blkGetProgress(i){
  if(!blkIsTimed(i))return 0;
  const now=new Date(),nowDec=now.getHours()+now.getMinutes()/60;
  const s=BLOCKS[i].start,e=blkGetEnd(i),dur=blkGetDuration(i);
  let elapsed;
  if(s<e) elapsed=nowDec-s;
  else elapsed=(nowDec>=s)?(nowDec-s):((24-s)+nowDec);
  return Math.max(0,Math.min(100,(elapsed/dur)*100));
}
function blockAtHour(h){
  for(let i=0;i<BLOCKS.length;i++){
    if(!blkIsTimed(i))continue;
    const s=BLOCKS[i].start,e=blkGetEnd(i);
    if(s<e){ if(h>=s&&h<e)return i; } else { if(h>=s||h<e)return i; }
  }
  return -1;
}
const BLK_HUES=['#4f8ef7','#34d399','#fbbf24','#a78bfa','#748098','#f472b6','#2dd4bf','#f87171'];
let blkTaskActionSelected=new Set();
let blkTaskActionEditing=null;

function openBlockPasteModal(){
  openBlockTaskActions();
}
function closeBlockPasteModal(){ closeBlockTaskActions(); }
function openBlockTaskActions(){
  blkTaskActionSelected.clear();
  blkTaskActionEditing=null;
  const dateEl=document.getElementById('blkTaskActionsDate');
  const dk=dateKey(selectedDate);
  if(dateEl)dateEl.value=dk;
  document.getElementById('blkTaskMoveDate').value=dk;
  const blockEl=document.getElementById('blkPasteBlock');
  if(blockEl){
    blockEl.innerHTML=BLOCKS.map((b,i)=>`<option value="${i}">${esc(b.name)}</option>`).join('');
    blockEl.value=(blkCurrentIdx!==null&&blkCurrentIdx!==undefined&&BLOCKS[blkCurrentIdx])?blkCurrentIdx:'0';
  }
  document.getElementById('blkPasteText').value='';
  renderBlockTaskActionList();
  document.getElementById('blockTaskActionsModal').classList.add('open');
  setTimeout(()=>document.getElementById('blkPasteText')?.focus(),40);
}
function closeBlockTaskActions(){document.getElementById('blockTaskActionsModal').classList.remove('open');}
function changeBlockTaskActionDate(){
  blkTaskActionSelected.clear();
  blkTaskActionEditing=null;
  const dk=document.getElementById('blkTaskActionsDate').value;
  if(dk)document.getElementById('blkTaskMoveDate').value=dk;
  renderBlockTaskActionList();
}
async function readClipboardIntoBlockPaste(){
  try{
    const text=await window.ChronosMobile.readClipboard();
    document.getElementById('blkPasteText').value=text||'';
    if(!text)showToast('Clipboard is empty','warning');
  }catch(e){showToast('Clipboard access denied — paste into the box instead','warning');}
}
function parseBlockPaste(raw,defaultIdx){
  return parseMarkdownTaskPaste(raw,defaultIdx);
}
function addPastedTasksToDay(){
  const text=document.getElementById('blkPasteText').value;
  const dk=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate);
  if(!guardPastEditByKey(dk))return;
  const defaultIdx=Number(document.getElementById('blkPasteBlock').value||0);
  const items=parseBlockPaste(text,defaultIdx);
  if(!items.length){showToast('Nothing to add','warning');return;}
  items.forEach(it=>addChecklistItem(dk,it.idx,it.text,{checked:it.checked,detail:it.detail}));
  blkCurrentIdx=defaultIdx;blkManualPin=true;
  document.getElementById('blkPasteText').value='';
  renderBlockTaskActionList();
  if(dk===dateKey(selectedDate)){renderBlocks();renderGrid();}
  showToast(`📥 Added ${items.length} task${items.length===1?'':'s'} to ${dk}`,'success');
}
function carryBlockToNextDay(idx){
  const from=dateKey(selectedDate),target=new Date(selectedDate);
  target.setDate(target.getDate()+1);
  const to=dateKey(target),items=getBlockChecklist(from,idx);
  const moving=items.filter(it=>!it.done);
  if(!moving.length){showToast('No open tasks in this list','info');return;}
  if(!BLOCK_NOTES[to])BLOCK_NOTES[to]={};
  const targetItems=getBlockChecklist(to,idx);
  moving.forEach(it=>{ it.movedFrom=from; it.plannedDate=to; targetItems.push(it); });
  BLOCK_NOTES[from][idx]=items.filter(it=>it.done);
  saveBlockNotesStore();
  renderBlocks();renderGrid();
  showToast(`Moved ${moving.length} task${moving.length===1?'':'s'} to ${to}`,'success');
}
function blockTaskKey(idx,id){return `${idx}::${id}`;}
function renderBlockTaskActionList(){
  const dk=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate),list=[];
  BLOCKS.forEach((block,idx)=>getBlockChecklist(dk,idx).forEach(it=>list.push({b:block,idx,it})));
  const el=document.getElementById('blkTaskActionList');
  if(!list.length){el.innerHTML='<div class="blk-task-empty">No tasks for this day.</div>';}
  else{
    el.innerHTML=list.map(({b,idx,it})=>{
      const id=esc(it.id),editing=blkTaskActionEditing===blockTaskKey(idx,it.id);
      if(editing)return `<div class="blk-task-row is-editing">
        <div class="blk-task-edit-fields">
          <input id="blk-task-edit-text" class="blk-task-edit-input" value="${esc(it.text)}" aria-label="Task text" onkeydown="handleBlockTaskEditKey(event,'${idx}','${id}')">
          <textarea id="blk-task-edit-detail" class="blk-task-edit-detail" aria-label="Task details" placeholder="Optional task details">${esc(it.detail||'')}</textarea>
        </div>
        <span class="task-block">${esc(b.name)}</span>
        <button class="blk-task-edit-save" onclick="saveBlockTaskEdit('${idx}','${id}')">Save</button>
        <button class="blk-task-edit-cancel" onclick="cancelBlockTaskEdit()" title="Cancel editing" aria-label="Cancel editing">×</button>
      </div>`;
      return `<div class="blk-task-row">
        <input id="blk-task-${idx}-${id}" type="checkbox" ${blkTaskActionSelected.has(blockTaskKey(idx,it.id))?'checked':''} onchange="toggleBlockTaskAction('${idx}','${id}',this.checked)">
        <label class="task-copy${it.done?' done':''}" for="blk-task-${idx}-${id}">${it.done?'✓ ':''}${esc(it.text)}</label>
        <span class="task-block">${esc(b.name)}</span>
        <button class="blk-task-edit" onclick="editBlockTask('${idx}','${id}')" title="Edit task" aria-label="Edit task"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 11.8 2.5 14l2.2-.5L13 5.2 10.8 3zM9.8 4l2.2 2.2"/></svg></button>
      </div>`;
    }).join('');
    if(blkTaskActionEditing)setTimeout(()=>document.getElementById('blk-task-edit-text')?.focus(),0);
  }
  document.getElementById('blkTaskSelectedCount').textContent=`${blkTaskActionSelected.size} selected`;
}
function editBlockTask(idx,id){
  const dk=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate);
  if(!guardPastEditByKey(dk))return;
  const item=getBlockChecklist(dk,Number(idx)).find(task=>task.id===id);
  if(!item)return;
  blkTaskActionEditing=blockTaskKey(Number(idx),id);
  renderBlockTaskActionList();
}
function handleBlockTaskEditKey(event,idx,id){
  if(event.key==='Escape')cancelBlockTaskEdit();
  else if(event.key==='Enter'&&!event.shiftKey)saveBlockTaskEdit(idx,id);
}
function saveBlockTaskEdit(idx,id){
  const dk=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate);
  if(!guardPastEditByKey(dk))return;
  const item=getBlockChecklist(dk,Number(idx)).find(task=>task.id===id);
  const text=document.getElementById('blk-task-edit-text')?.value.trim()||'';
  if(!item)return;
  if(!text){showToast('Task text cannot be empty','warning');return;}
  item.text=text;
  item.detail=document.getElementById('blk-task-edit-detail')?.value.trim()||'';
  blkTaskActionEditing=null;
  saveBlockNotesStore();
  renderBlockTaskActionList();
  if(dk===dateKey(selectedDate)){renderBlocks();renderGrid();}
}
function cancelBlockTaskEdit(){blkTaskActionEditing=null;renderBlockTaskActionList();}
function toggleBlockTaskAction(idx,id,on){
  const k=blockTaskKey(idx,id);if(on)blkTaskActionSelected.add(k);else blkTaskActionSelected.delete(k);
  document.getElementById('blkTaskSelectedCount').textContent=`${blkTaskActionSelected.size} selected`;
}
function moveSelectedBlockTasks(){
  const to=document.getElementById('blkTaskMoveDate').value;
  if(!to||!blkTaskActionSelected.size){showToast('Select one or more tasks and a date','warning');return;}
  const from=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate);
  if(!guardPastEditByKey(from)||!guardPastEditByKey(to))return;
  const moved=[];
  blkTaskActionSelected.forEach(k=>{
    const [idx,id]=k.split('::'),items=getBlockChecklist(from,Number(idx)),pos=items.findIndex(it=>it.id===id);
    if(pos>-1&&!items[pos].done){
      const item=items.splice(pos,1)[0];
      item.movedFrom=from;item.plannedDate=to;
      moved.push({idx:Number(idx),item});
    }
  });
  moved.forEach(({idx,item})=>{if(!BLOCK_NOTES[to])BLOCK_NOTES[to]={};getBlockChecklist(to,idx).push(item);});
  saveBlockNotesStore();blkTaskActionSelected.clear();renderBlockTaskActionList();
  if(from===dateKey(selectedDate)||to===dateKey(selectedDate)){renderBlocks();renderGrid();}
  showToast(`Moved ${moved.length} task${moved.length===1?'':'s'} to ${to}`,'success');
}
function completeSelectedBlockTasks(){
  const dk=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate);
  if(!guardPastEditByKey(dk))return;
  let count=0;
  blkTaskActionSelected.forEach(k=>{
    const [idx,id]=k.split('::'),it=getBlockChecklist(dk,Number(idx)).find(x=>x.id===id);
    if(it&&!it.done){it.done=true;it.completedOn=dateKey(new Date());count++;}
  });
  saveBlockNotesStore();blkTaskActionSelected.clear();renderBlockTaskActionList();
  if(dk===dateKey(selectedDate))renderBlocks();
  showToast(`Marked ${count} task${count===1?'':'s'} done`,'success');
}
function exportCompletedBlockTasks(){
  const dk=document.getElementById('blkTaskActionsDate').value||dateKey(selectedDate),rows=[['planned_date','completed_on','block','task','done','carried_from','details']];
  BLOCKS.forEach((b,idx)=>getBlockChecklist(dk,idx).filter(it=>it.done).forEach(it=>rows.push([it.plannedDate||dk,it.completedOn||dk,b.name,it.text,'true',it.movedFrom||'',it.detail||''])));
  const csv=rows.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  a.href=url;a.download=`chronos_completed_${dk}.csv`;a.click();URL.revokeObjectURL(url);
  showToast('📤 Completed tasks exported','success');
}
function getBlockChecklist(dk,idx){
  if(!BLOCK_NOTES[dk])BLOCK_NOTES[dk]={};
  let v=BLOCK_NOTES[dk][idx];
  if(typeof v==='string'){
    v=v.trim()?[{id:'legacy_'+idx,text:v,done:false}]:[];
    BLOCK_NOTES[dk][idx]=v;
  }
  if(!Array.isArray(v))v=[];
  BLOCK_NOTES[dk][idx]=v;
  return v;
}
function addChecklistItem(dk,idx,text,opts){
  const t=(text||'').trim();if(!t)return;
  const items=getBlockChecklist(dk,idx);
  const checked=!!(opts&&opts.checked);
  items.push({
    id:'ci_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
    text:t,done:checked,detail:(opts&&opts.detail)||'',
    plannedDate:dk,completedOn:checked?dk:'',movedFrom:''
  });
  saveBlockNotesStore();
}
function markdownTokenText(tokens){
  return (tokens||[]).map(token=>{
    if(token.type==='html')return String(token.text||token.raw||'').replace(/<[^>]*>/g,'');
    if(token.type==='br')return '\n';
    if(token.tokens)return markdownTokenText(token.tokens);
    return typeof token.text==='string'?token.text:'';
  }).join('').replace(/\r/g,'');
}
function parseMarkdownTaskPaste(raw,defaultIdx){
  if(!window.marked||typeof window.marked.lexer!=='function')return [];
  const out=[],defaultBlock=Number(defaultIdx);
  let activeBlock=Number.isInteger(defaultBlock)?defaultBlock:0;
  let schedule=null,currentTask=null,inDetails=false,pendingDetail=[];
  const appendDetail=(item,text)=>{
    if(!item||!text.trim())return;
    item.detail+=(item.detail?'\n':'')+text.trim();
  };
  const flushSchedule=()=>{
    if(schedule&&!schedule.used){
      const item={idx:schedule.idx,text:schedule.text,checked:false,detail:pendingDetail.join('\n')};
      out.push(item);currentTask=item;
    }
    schedule=null;pendingDetail=[];
  };
  const setHeader=text=>{
    let value=String(text||'').trim().replace(/^v(?=\s*\d{1,2}[:.]\d{2})/i,'');
    let assignedBlock=false;
    const named=value.match(/^([^:|]{2,32})\s*[:|]\s*(.+)$/);
    if(named){
      const found=BLOCKS.findIndex(block=>String(block.name).toLowerCase()===named[1].trim().toLowerCase());
      if(found>-1){flushSchedule();activeBlock=found;value=named[2].trim();assignedBlock=true;}
    }
    const exactBlock=BLOCKS.findIndex(block=>String(block.name).toLowerCase()===value.toLowerCase());
    if(exactBlock>-1){flushSchedule();activeBlock=exactBlock;currentTask=null;return true;}
    if(parseTaskTimeRange(value)){
      flushSchedule();schedule={text:value,idx:activeBlock,used:false};currentTask=null;return true;
    }
    return assignedBlock?{task:value}:false;
  };
  const addTask=(text,checked)=>{
    const taskText=String(text||'').trim();if(!taskText)return null;
    const item={
      idx:schedule?schedule.idx:activeBlock,
      text:schedule?schedule.text:taskText,
      checked:!!checked,detail:pendingDetail.join('\n')
    };
    if(schedule)appendDetail(item,taskText);
    pendingDetail=[];out.push(item);currentTask=item;
    if(schedule)schedule.used=true;
    return item;
  };
  const listItemText=item=>markdownTokenText((item.tokens||[]).filter(token=>token.type!=='list'&&token.type!=='space')).trim()||String(item.text||'').trim();
  const nestedListText=list=>list.items.map(item=>{
    const mark=item.task?(item.checked?'[x]':'[ ]'):'-';
    const text=listItemText(item);
    const nested=(item.tokens||[]).filter(token=>token.type==='list').map(nestedListText).join('\n');
    return `${mark} ${text}${nested?'\n'+nested:''}`.trim();
  }).filter(Boolean).join('\n');
  const parseList=list=>list.items.forEach(item=>{
    const text=listItemText(item),task=addTask(text,item.task&&item.checked);
    const nested=(item.tokens||[]).filter(token=>token.type==='list');
    if(task&&nested.length)appendDetail(task,nested.map(nestedListText).join('\n'));
    else if(!task)nested.forEach(parseList);
  });
  const parseTokens=tokens=>tokens.forEach(token=>{
    if(token.type==='html'){
      const html=token.raw||token.text||'';
      if(/<details\b/i.test(html)){inDetails=true;currentTask=null;pendingDetail=[];}
      if(/<\/details\s*>/i.test(html)){inDetails=false;currentTask=null;}
      return;
    }
    if(token.type==='heading'||token.type==='paragraph'){
      const text=markdownTokenText(token.tokens||[]).trim();if(!text)return;
      const header=setHeader(text);
      if(header===true)return;
      if(token.type==='heading'&&!header)return;
      const content=header&&header.task?header.task:text;
      if(inDetails&&currentTask)appendDetail(currentTask,content);
      else if(inDetails)pendingDetail.push(content);
      else addTask(content,false);
      return;
    }
    if(token.type==='list'){parseList(token);return;}
    if(token.type==='blockquote'){parseTokens(token.tokens||[]);return;}
    if(token.type==='table'){
      (token.rows||[]).forEach(row=>addTask(row.map(cell=>markdownTokenText(cell.tokens||[])).join(' | '),false));
    }
  });
  parseTokens(window.marked.lexer(String(raw||''),{gfm:true}));
  flushSchedule();
  return out.filter(item=>item.text);
}
function toggleChecklistItem(dk,idx,itemId){
  if(!guardPastEditByKey(dk))return;
  const items=getBlockChecklist(dk,idx);
  const it=items.find(x=>x.id===itemId);
  if(it){
    it.done=!it.done;
    it.completedOn=it.done?dateKey(new Date()):'';
    if(!it.plannedDate)it.plannedDate=dk;
    saveBlockNotesStore();
  }
}
function deleteChecklistItem(dk,idx,itemId){
  if(!guardPastEditByKey(dk))return;
  const items=getBlockChecklist(dk,idx);
  const i=items.findIndex(x=>x.id===itemId);
  if(i>-1){ items.splice(i,1); saveBlockNotesStore(); }
}

function renderBlocks(){
  const panel=document.getElementById('blkPanel');if(!panel)return;
  const _scrollTop = panel.scrollTop;
  const _active = document.activeElement;
  const _activeId = (_active && panel.contains(_active) && _active.id) ? _active.id : null;
  let _selStart=null,_selEnd=null;
  try { if(_active && _active.selectionStart!=null){ _selStart=_active.selectionStart; _selEnd=_active.selectionEnd; } } catch(e){}
  const _openDetails = new Set();
  panel.querySelectorAll('.blk-cl-detail.open').forEach(det => {
    const btn = det.previousElementSibling?.querySelector('.blk-cl-detail-toggle');
    if(btn && btn.dataset.itemId) _openDetails.add(btn.dataset.itemId);
  });
  panel.innerHTML='';
  const isViewingToday=isToday(selectedDate);
  const dk=dateKey(selectedDate);
  const curIdx=blkGetCurrentIndex();
  if(!isViewingToday){ blkManualPin=true; }
  if(!blkManualPin) blkCurrentIdx=curIdx;
  const dayHourMap=activityHourMapForKey(dk);
  const studyHrsToday=dayHourMap.study?Object.values(dayHourMap.study).reduce((s,v)=>s+v,0):0;
  const goldCov=Math.min(1,studyHrsToday/8);
  const goldAlpha=Math.round((goldCov*14))/100;
  if(isViewingToday&&blkManualPin && blkCurrentIdx!==curIdx){
    const backRow=document.createElement('div');
    backRow.className='blk-back-now';
    backRow.textContent='🕐 Back to current block';
    backRow.onclick=()=>{ blkManualPin=false; blkCurrentIdx=curIdx; renderBlocks(); };
    panel.appendChild(backRow);
  }
  const displayOrder=BLOCKS.map((b,i)=>i).sort((ia,ib)=>{
    const sa=BLOCKS[ia].name==='Sleep'?1:0, sb=BLOCKS[ib].name==='Sleep'?1:0;
    if(sa!==sb) return sa-sb;
    return ia-ib;
  });
  let visibleRowIndex=0;
  displayOrder.forEach(i=>{
    const b=BLOCKS[i];
    const when=blkGetWhen(i);
    const color=BLK_HUES[i%BLK_HUES.length];
    const isCurrent=isViewingToday&&i===curIdx;
    const isExpanded=(i===blkCurrentIdx)&&!b.noExpand;
    const progress=isViewingToday?blkGetProgress(i):0;
    const fillWidth=isViewingToday?(isCurrent?progress:(i<curIdx?100:0)):0;
    const items=b.name==='Sleep'?[]:getBlockChecklist(dk,i);
    const doneCount=items.filter(x=>x.done).length;
    const countBadge=items.length?`<span class="blk-count-badge">${doneCount}/${items.length}</span>`:'';
    if(isExpanded){
      const nowDiv=document.createElement('div');
      nowDiv.className='blk-now';
      nowDiv.style.borderColor=color+'30';
      nowDiv.style.background=color+'08';
      nowDiv.style.boxShadow=goldAlpha>0?`inset 0 0 0 999px rgba(251,191,36,${goldAlpha})`:'';
      const isSleep=b.name==='Sleep';
      nowDiv.innerHTML=`
        <div class="blk-now-header-wrap">
          <div class="blk-now-header-fill" style="background:${color};width:${fillWidth}%"></div>
          <div class="blk-now-header">
            <div class="blk-now-dot" style="background:${color};box-shadow:0 0 8px ${color}80"></div>
            <div class="blk-now-title-row">
              <div class="blk-now-title"><span class="blk-title-text">${esc(b.name)}</span>${countBadge}</div>
              ${when?`<div class="blk-now-time" style="color:${color}">${when}</div>`:''}
            </div>
            ${b.name!=='Sleep'?`<button class="blk-carry-btn" onclick="event.stopPropagation();carryBlockToNextDay(${i})" title="Move open tasks to the next day">→ next</button>`:''}
          </div>
        </div>
        <div class="blk-now-sep"></div>
        <div class="blk-now-task${isSleep?'':' blk-now-task-list'}">
          ${isSleep?`<div class="blk-summary-label">Daily summary</div><textarea class="blk-summary-area" id="blk-summary-${i}" placeholder="Write a short summary of the day…">${esc(getBlockSummary(dk,i))}</textarea>`:''}
          ${!isSleep?`<div class="blk-checklist" id="blk-cl-${i}"></div><input type="text" class="blk-new-entry" id="blk-new-${i}" placeholder="+"/>`:''}
        </div>
      `;
      panel.appendChild(nowDiv);
      if(!isSleep)renderChecklistItems(dk,i);
      if(isSleep){
        const sumEl=nowDiv.querySelector('#blk-summary-'+i);
        let sumTimer=null;
        sumEl.addEventListener('input',()=>{ clearTimeout(sumTimer); sumTimer=setTimeout(()=>setBlockSummary(dk,i,sumEl.value),400); });
      }
      const newInput=nowDiv.querySelector('#blk-new-'+i);
      if(!newInput)return;
      newInput.addEventListener('paste',e=>{
        const text=(e.clipboardData||window.clipboardData).getData('text/plain');
        if(!text||!text.includes('\n')){return;}
        e.preventDefault();
        if(!guardPastEditByKey(dk))return;
        const items=parseMarkdownTaskPaste(text,i);
        items.forEach(it=>addChecklistItem(dk,it.idx,it.text,{checked:it.checked,detail:it.detail}));
        newInput.value='';
        renderChecklistItems(dk,i);
        updateBlockCountBadge(i,dk);renderGrid();
      });
      newInput.addEventListener('keydown',e=>{
        if(e.key==='Enter'){
          e.preventDefault();
          if(!guardPastEditByKey(dk))return;
          addChecklistItem(dk,i,newInput.value);
          newInput.value='';
          renderChecklistItems(dk,i);
          updateBlockCountBadge(i,dk);renderGrid();
        }
      });
    } else {
      const row=document.createElement('div');
      row.className='blk-row blk-tone-'+(visibleRowIndex++%2)+(isViewingToday&&i<curIdx?' blk-past':'')+(isCurrent?' blk-current':'');
      row.style.borderColor=color+'18';
      if(goldAlpha>0) row.style.boxShadow=`inset 0 0 0 999px rgba(251,191,36,${goldAlpha})`;
      if(!b.noExpand) row.onclick=()=>{ blkCurrentIdx=i; blkManualPin=!isViewingToday||(i!==curIdx); renderBlocks(); };
      let badge='';
      if(isCurrent&&b.noExpand) badge='<span class="blk-badge blk-now">Now</span>';
      else if(!b.noExpand) badge='<span class="blk-badge blk-arrow">›</span>';
      row.innerHTML=`
        <div class="blk-bar" style="background:${color}"></div>
        <div class="blk-header-wrap">
          <div class="blk-header-fill" style="background:${color};width:${fillWidth}%"></div>
          <div class="blk-header">
            <span class="blk-name">${esc(b.name)}${countBadge}</span>
            ${when?`<span class="blk-when" style="color:${color}">${when}</span>`:''}
            ${b.name!=='Sleep'?`<button class="blk-carry-btn" onclick="event.stopPropagation();carryBlockToNextDay(${i})" title="Move open tasks to the next day">→ next</button>`:''}
            ${badge}
          </div>
        </div>
      `;
      panel.appendChild(row);
    }
  });
  panel.scrollTop = _scrollTop;
  _openDetails.forEach(itemId => {
    const btn = panel.querySelector(`.blk-cl-detail-toggle[data-item-id="${itemId}"]`);
    if(btn && !btn.classList.contains('open')) toggleChecklistDetail(btn);
  });
  if(_activeId){
    const el = document.getElementById(_activeId);
    if(el){
      try { el.focus(); if(_selStart!=null && el.setSelectionRange) el.setSelectionRange(_selStart, _selEnd); } catch(e){}
    }
  }
  try { pushClockSettings(); } catch(_) {}
}
function renderChecklistItems(dk,idx){
  const el=document.getElementById('blk-cl-'+idx);if(!el)return;
  const items=getBlockChecklist(dk,idx);
  if(!items.length){ el.innerHTML=''; return; }
  el.innerHTML=items.map((it,itemIndex)=>`
    <div class="blk-cl-entry blk-cl-entry-${itemIndex%2}">
      <div class="blk-cl-item${it.done?' done':''}">
        <input type="checkbox" ${it.done?'checked':''} onchange="toggleChecklistItem('${dk}','${idx}','${it.id}');renderChecklistItems('${dk}','${idx}');updateBlockCountBadge(${idx},'${dk}');renderGrid()"/>
        <span class="blk-cl-text">${esc(it.text)}</span>
        ${it.detail?`<button class="blk-cl-detail-toggle" data-item-id="${esc(it.id)}" onclick="toggleChecklistDetail(this)" title="Show more">▶</button>`:''}
        <button class="blk-cl-del" onclick="deleteChecklistItem('${dk}','${idx}','${it.id}');renderChecklistItems('${dk}','${idx}');updateBlockCountBadge(${idx},'${dk}');renderGrid()">✕</button>
      </div>
      ${it.detail?`<div class="blk-cl-detail">${esc(it.detail)}</div>`:''}
    </div>`).join('');
}
function toggleChecklistDetail(btn){
  btn.classList.toggle('open');
  const detail=btn.closest('.blk-cl-item').nextElementSibling;
  if(detail) detail.classList.toggle('open');
}
function updateBlockCountBadge(idx,dk){
  const items=getBlockChecklist(dk,idx);
  const doneCount=items.filter(x=>x.done).length;
  const cl=document.getElementById('blk-cl-'+idx);
  if(!cl)return;
  const titleWrap=cl.closest('.blk-now')?.querySelector('.blk-now-title');
  if(!titleWrap)return;
  let badge=titleWrap.querySelector('.blk-count-badge');
  if(!items.length){ if(badge) badge.remove(); return; }
  if(!badge){
    badge=document.createElement('span');
    badge.className='blk-count-badge';
    titleWrap.appendChild(badge);
  }
  badge.textContent=`${doneCount}/${items.length}`;
}

function openBlockSettings(){
  const list=document.getElementById('blkPresetList');
  list.innerHTML='';
  BLOCKS.forEach((b,i)=>{
    const untimed=!blkIsTimed(i);
    const dur=untimed?0:blkGetDuration(i);
    const row=document.createElement('div');
    row.className='blk-preset-row';
    row.innerHTML=`
      <div class="cat-edit-reorder">
        <button class="cat-edit-move" onclick="moveBlkBlock(${i},-1)" ${i===0?'disabled':''} title="Move up">▲</button>
        <button class="cat-edit-move" onclick="moveBlkBlock(${i},1)" ${i===BLOCKS.length-1?'disabled':''} title="Move down">▼</button>
      </div>
      <input type="text" value="${esc(b.name)}" onchange="updateBlkName(${i},this.value)" placeholder="Block name">
      ${untimed
        ? `<span class="blk-preset-dur-label" style="flex:1">📋 no time — date list</span>`
        : `<input type="time" value="${blkPad(b.start)}:00" onchange="updateBlkStart(${i},this.value)">
           <span class="blk-preset-dur-label">for</span>
           <input type="number" value="${dur}" min="0.5" max="12" step="0.5" onchange="updateBlkDuration(${i},this.value)">
           <span class="blk-preset-dur-label">h</span>
           <button class="blk-preset-remove" style="width:auto;padding:0 6px;font-size:9px;" onclick="clearBlkStart(${i})" title="Remove time range">✕ time</button>`}
      ${b.noExpand?'<span title="Locked (does not expand)">🔒</span>':''}
      <button class="blk-preset-remove" onclick="removeBlkBlock(${i})" title="Remove" ${BLOCKS.length<=2?'disabled':''}>×</button>
    `;
    list.appendChild(row);
  });
  document.getElementById('blockSettingsModal').classList.add('open');
}
function closeBlockSettings(){
  document.getElementById('blockSettingsModal').classList.remove('open');
  renderBlocks();
}
function updateBlkName(idx,val){
  BLOCKS[idx].name=val;
  if(val!=='Sleep')BLOCKS[idx].start=null;
  saveBlockSchedule();
}
function updateBlkStart(idx,val){
  if(BLOCKS[idx].name!=='Sleep'){BLOCKS[idx].start=null;saveBlockSchedule();openBlockSettings();return;}
  const h=parseInt(val.split(':')[0],10); BLOCKS[idx].start=h; saveBlockSchedule(); openBlockSettings();
}
function clearBlkStart(idx){
  BLOCKS[idx].start=BLOCKS[idx].name==='Sleep'?23:null;
  saveBlockSchedule(); openBlockSettings();
}
function updateBlkDuration(idx,val){
  if(BLOCKS[idx].name!=='Sleep')return;
  BLOCKS[idx].duration=Math.max(1,Math.min(12,parseFloat(val)));
  saveBlockSchedule();
  openBlockSettings();
}
function removeBlkBlock(idx){
  if(BLOCKS.length<=2)return;
  BLOCKS.splice(idx,1);
  saveBlockSchedule();
  openBlockSettings();
}
function moveBlkBlock(idx,dir){
  const target=idx+dir;
  if(target<0||target>=BLOCKS.length)return;
  [BLOCKS[idx],BLOCKS[target]]=[BLOCKS[target],BLOCKS[idx]];
  Object.keys(BLOCK_NOTES).forEach(dk=>{
    const day=BLOCK_NOTES[dk];
    const tmp=day[idx]; day[idx]=day[target]; day[target]=tmp;
    if(day[idx]===undefined)delete day[idx];
    if(day[target]===undefined)delete day[target];
  });
  Object.keys(BLOCK_SUMMARY).forEach(dk=>{
    const day=BLOCK_SUMMARY[dk];
    const tmp=day[idx]; day[idx]=day[target]; day[target]=tmp;
    if(day[idx]===undefined)delete day[idx];
    if(day[target]===undefined)delete day[target];
  });
  saveBlockSchedule();saveBlockNotesStore();saveBlockSummaryStore();
  openBlockSettings();
}
function addBlkBlock(){
  BLOCKS.push({name:'New list',start:null,noExpand:false});
  saveBlockSchedule();
  openBlockSettings();
}

function inElectron(){ return !!(window.electronAPI && window.electronAPI.showOverlay); }
document.addEventListener('pointerup',()=>{if(isDragPainting)endDragPaint();});
document.addEventListener('pointercancel',()=>{if(isDragPainting)endDragPaint();});
function renderAll(){
  renderPills();
  renderGrid();
  updateDayNav();
  renderMainNudge();
  updateDayStartLabel();
  if(analysisOpen)renderAnalysisTab(activeAnalysisTab);
}
window.addEventListener('resize', () => {
  requestAnimationFrame(() => {
    const ap = document.getElementById('activityPills');
    if(ap) fitPillLabels(ap);
  });
});

let PERMA_ITEMS=[];
let pnActiveFilter='All';
let pnCollapsedCats=new Set();
function togglePermaGroup(cat){
  if(pnCollapsedCats.has(cat))pnCollapsedCats.delete(cat); else pnCollapsedCats.add(cat);
  renderPermaItems();
}
let _pnDragId=null;
let pnSelected=new Set();
function togglePermaSelect(id,checked){
  if(checked)pnSelected.add(id);else pnSelected.delete(id);
  updateSelectBar();
}
function updateSelectBar(){
  const bar=$('pnSelectBar');if(!bar)return;
  if(pnSelected.size>0){
    bar.classList.add('show');
    bar.querySelector('.pn-sel-count').textContent=pnSelected.size+' selected';
  } else {
    bar.classList.remove('show');
  }
}
function copySelectedPerma(){
  const items=PERMA_ITEMS.filter(p=>pnSelected.has(p.id));
  if(!items.length)return;
  const text=items.map(p=>p.text).join('\n');
  navigator.clipboard.writeText(text)
    .then(()=>showToast(`Copied ${items.length} note${items.length!==1?'s':''}`,'success'))
    .catch(()=>showToast('Could not copy','warning'));
}
function clearPermaSelection(){ pnSelected.clear(); renderPermaItems(); }
const PN_COLORS=['#4f8ef7','#34d399','#fbbf24','#a78bfa','#f472b6','#2dd4bf','#fb923c','#f87171'];
function pnColorFor(cat){
  let h=0;for(let i=0;i<cat.length;i++)h=(h*31+cat.charCodeAt(i))>>>0;
  return PN_COLORS[h%PN_COLORS.length];
}
function initPermaNotes(){
  try{ PERMA_ITEMS=JSON.parse(localStorage.getItem(PERMA_ITEMS_KEY)||'null'); }catch(e){ PERMA_ITEMS=null; }
  if(!PERMA_ITEMS){
    const old=(localStorage.getItem(PERMA_NOTES_KEY)||'').trim();
    PERMA_ITEMS = old ? [{id:'pn_'+Date.now(),text:old,category:'General'}] : [];
    savePermaItems();
  }
  pnCollapsedCats = new Set(PERMA_ITEMS.map(p=>p.category));
  if(inElectron()){
    const row=$('pnShortcutRow'); if(row) row.style.display='flex';
    const input=$('pnShortcutInput');
    if(input){
      const saved=localStorage.getItem(PERMA_SHORTCUT_KEY);
      if(saved) input.value=saved;
      input.addEventListener('keydown', capturePermaShortcut);
    }
  }
}
function capturePermaShortcut(e){
  e.preventDefault();
  if(['Control','Shift','Alt','Meta'].includes(e.key)) return;
  const hasSafeModifier=e.ctrlKey||e.metaKey||e.altKey;
  const parts=[];
  if(e.ctrlKey||e.metaKey) parts.push('CommandOrControl');
  if(e.shiftKey) parts.push('Shift');
  if(e.altKey) parts.push('Alt');
  let key=e.key;
  if(key===' ') key='Space';
  else if(key.length===1) key=key.toUpperCase();
  else key=key.replace(/^Arrow/,'');
  parts.push(key);
  const accel=parts.join('+');
  if(!hasSafeModifier){
    const proceed=confirm(
      'No Ctrl/Cmd/Alt in "'+accel+'".\n\n'+
      'This will stop "'+key+'" from typing normally in ANY app on your system '+'(including CHRONOS itself) as long as CHRONOS is running — that keystroke '+
      'will trigger the Perma Notes popup instead.\n\nSet it anyway?'
    );
    if(!proceed) return;
  }
  $('pnShortcutInput').value=accel;
  saveTextToStorage(PERMA_SHORTCUT_KEY,accel);
  window.electronAPI.setPermaShortcut(accel).then(res=>{
    if(res && res.ok){
      showToast(hasSafeModifier?('Shortcut set: '+accel):('Shortcut set: '+accel+' \u26a0\ufe0f that key no longer types normally anywhere'),'success');
    } else showToast('Could not register that combo — try another','warning');
  }).catch(()=>{});
}
function clearPermaShortcut(){
  $('pnShortcutInput').value='';
  removeStorageValue(PERMA_SHORTCUT_KEY);
  if(inElectron() && window.electronAPI.setPermaShortcut) window.electronAPI.setPermaShortcut(null);
}
function savePermaItems(){ saveJsonToStorage(PERMA_ITEMS_KEY,PERMA_ITEMS); }
function addPermaItem(){
  const tEl=$('pnNewText'),cEl=$('pnNewCat');
  const t=tEl.value.trim();if(!t)return;
  const c=cEl.value.trim()||'General';
  PERMA_ITEMS.push({id:'pn_'+Date.now(),text:t,category:c});
  savePermaItems();
  tEl.value='';cEl.value='';
  renderPermaItems();
  tEl.focus();
}
function movePermaItem(id,dir){
  const from=PERMA_ITEMS.findIndex(p=>p.id===id); if(from<0)return;
  const cat=PERMA_ITEMS[from].category;
  let to=from+dir;
  while(to>=0&&to<PERMA_ITEMS.length&&PERMA_ITEMS[to].category!==cat)to+=dir;
  if(to<0||to>=PERMA_ITEMS.length)return;
  [PERMA_ITEMS[from],PERMA_ITEMS[to]]=[PERMA_ITEMS[to],PERMA_ITEMS[from]];
  savePermaItems(); renderPermaItems();
}
function deletePermaItem(id){ PERMA_ITEMS=PERMA_ITEMS.filter(p=>p.id!==id); savePermaItems(); renderPermaItems(); }
function updatePermaItemText(id,text){ const it=PERMA_ITEMS.find(p=>p.id===id); if(it){ it.text=text; savePermaItems(); } }
function setPermaFilter(cat){ pnActiveFilter=cat; renderPermaItems(); }
function changePermaItemCategory(id,newCat){
  const it=PERMA_ITEMS.find(p=>p.id===id);if(!it)return;
  it.category=newCat.trim()||'General';
  savePermaItems();renderPermaItems();
}
function promptChangeCategory(id){
  const it=PERMA_ITEMS.find(p=>p.id===id);if(!it)return;
  const nc=prompt('Move this note to which category?',it.category);
  if(nc!==null)changePermaItemCategory(id,nc);
}
function renameCategory(oldCat){
  const nc=prompt(`Rename category "${oldCat}" to:`,oldCat);
  if(nc===null)return;
  const trimmed=nc.trim()||'General';
  PERMA_ITEMS.forEach(p=>{if(p.category===oldCat)p.category=trimmed;});
  if(pnActiveFilter===oldCat)pnActiveFilter=trimmed;
  savePermaItems();renderPermaItems();
}
function mergeCategoryIntoGeneral(cat){
  if(cat==='General')return;
  if(!confirm(`Move all "${cat}" notes into General? This removes the "${cat}" category.`))return;
  PERMA_ITEMS.forEach(p=>{if(p.category===cat)p.category='General';});
  if(pnActiveFilter===cat)pnActiveFilter='All';
  savePermaItems();renderPermaItems();
}
function copyPermaItem(id){
  const it=PERMA_ITEMS.find(p=>p.id===id);if(!it)return;
  navigator.clipboard.writeText(it.text).then(()=>showToast('Copied','success')).catch(()=>showToast('Could not copy','warning'));
}
function renderPermaItems(){
  const list=$('pnList'),filterRow=$('pnFilterRow'),catList=$('pnCatList');
  if(!list)return;
  const cats=['All',...new Set(PERMA_ITEMS.map(p=>p.category))];
  if(!cats.includes(pnActiveFilter))pnActiveFilter='All';
  filterRow.innerHTML=cats.map(c=>{
    const count=c==='All'?PERMA_ITEMS.length:PERMA_ITEMS.filter(p=>p.category===c).length;
    const safe=esc(c);
    const safeJs=safe.replace(/'/g,"\\'");
    const extra=c==='All'?'':`<span class="pn-chip-edit" onclick="event.stopPropagation();renameCategory('${safeJs}')" title="Rename">\u270e</span><span class="pn-chip-edit" onclick="event.stopPropagation();mergeCategoryIntoGeneral('${safeJs}')" title="Merge into General">\u2715</span>`;
    return `<span class="pn-filter-chip ${c===pnActiveFilter?'active':''}" data-cat="${safe}" onclick="setPermaFilter('${safeJs}')">${esc(c)} <span class="pn-chip-count">${count}</span>${extra}</span>`;
  }).join('');
  catList.innerHTML=[...new Set(PERMA_ITEMS.map(p=>p.category))].map(c=>`<option value="${esc(c)}">`).join('');
  filterRow.querySelectorAll('.pn-filter-chip').forEach(chip=>{
    const cat=chip.dataset.cat;
    if(cat==='All')return;
    chip.addEventListener('dragover',e=>e.preventDefault());
    chip.addEventListener('drop',e=>{
      e.preventDefault();
      if(!_pnDragId)return;
      changePermaItemCategory(_pnDragId,cat);
    });
  });
  const items=pnActiveFilter==='All'?PERMA_ITEMS:PERMA_ITEMS.filter(p=>p.category===pnActiveFilter);
  list.innerHTML='';
  if(!items.length){ list.innerHTML='<p style="color:var(--t3);font-size:12px;padding:8px 0">No notes yet — add one above. They stay forever, across all days.</p>'; updateSelectBar(); return; }
  function buildRow(it){
    const row=document.createElement('div');
    row.className='pn-item';
    row.dataset.id=it.id;
    const col=pnColorFor(it.category);
    row.innerHTML=`
      <input type="checkbox" class="pn-item-check" ${pnSelected.has(it.id)?'checked':''} onchange="togglePermaSelect('${it.id}',this.checked)"/>
      <span class="pn-move"><button onclick="movePermaItem('${it.id}',-1)" aria-label="Move up">\u25B2</button><button onclick="movePermaItem('${it.id}',1)" aria-label="Move down">\u25BC</button></span>
      <span class="pn-item-cat" style="background:${col}22;color:${col}" onclick="promptChangeCategory('${it.id}')" title="Click to change category">${esc(it.category)}</span>
      <div class="pn-item-text" contenteditable="true" spellcheck="false">${esc(it.text)}</div>
      <button class="pn-item-copy" onclick="copyPermaItem('${it.id}')" title="Copy">\ud83d\udccb</button>
      <button class="pn-item-del" onclick="deletePermaItem('${it.id}')" title="Delete">\u2715</button>
    `;
    row.querySelector('.pn-item-text').addEventListener('blur',e=>updatePermaItemText(it.id,e.target.textContent));
    row.addEventListener('dragstart',()=>{ _pnDragId=it.id; row.classList.add('dragging'); });
    row.addEventListener('dragend',()=>{ row.classList.remove('dragging'); _pnDragId=null; });
    row.addEventListener('dragover',e=>e.preventDefault());
    row.addEventListener('drop',e=>{
      e.preventDefault();
      if(!_pnDragId||_pnDragId===it.id)return;
      const fromIdx=PERMA_ITEMS.findIndex(p=>p.id===_pnDragId);
      const toIdx=PERMA_ITEMS.findIndex(p=>p.id===it.id);
      if(fromIdx<0||toIdx<0)return;
      const [moved]=PERMA_ITEMS.splice(fromIdx,1);
      PERMA_ITEMS.splice(toIdx,0,moved);
      savePermaItems();renderPermaItems();
    });
    return row;
  }
  if(pnActiveFilter==='All'){
    const groups={};
    items.forEach(it=>{(groups[it.category]=groups[it.category]||[]).push(it);});
    Object.keys(groups).forEach(cat=>{
      const collapsed=pnCollapsedCats.has(cat);
      const header=document.createElement('div');
      header.className='pn-group-header'+(collapsed?' collapsed':'');
      header.style.color=pnColorFor(cat);
      header.innerHTML=`<span class="pn-group-caret">\u203a</span>${esc(cat)} \u00b7 ${groups[cat].length}`;
      header.addEventListener('click',()=>togglePermaGroup(cat));
      list.appendChild(header);
      if(!collapsed) groups[cat].forEach(it=>list.appendChild(buildRow(it)));
    });
  } else {
    items.forEach(it=>list.appendChild(buildRow(it)));
  }
  updateSelectBar();
}
function openPermaNotes(quick){
  if(quick) document.body.classList.add('perma-quick-mode');
  document.getElementById('permaNotesModal').classList.add('open');
  pnSelected.clear();
  renderPermaItems();
}
function closePermaNotes(){
  document.getElementById('permaNotesModal').classList.remove('open');
  document.body.classList.remove('perma-quick-mode');
  if(inElectron() && window.electronAPI.notifyPermaClosed) window.electronAPI.notifyPermaClosed();
}

function resetAllData(){
  if(!confirm('Reset EVERYTHING? All logged hours, notes, and settings will be permanently deleted.'))return;
  if(!confirm('Are you absolutely sure? This cannot be undone.'))return;
  [STORAGE_KEY,SETTINGS_KEY,ACTIVITIES_KEY,AUTO_BACKUP_KEY,Y_SK,PERMA_NOTES_KEY,PERMA_ITEMS_KEY,
  BLOCK_SCHEDULE_KEY,BLOCK_NOTES_KEY,BLOCK_SUMMARY_KEY,PERMA_SHORTCUT_KEY].forEach(removeStorageValue);
  allData={};
  isLightTheme=false;themeVariant='modern';dayStartHour=0;
  themeMix=100;themeContrastPreset='aa';themeTextFlip=0;
  uiZoom=1;gridFlow='row';gridShape='3x8';streakViewMode='heatmap';
  window.resetAnalysisUiState();
  analysisGoals={studyWeekly:10,sleepDaily:8};
  ACTIVITIES=JSON.parse(JSON.stringify(DEFAULT_ACTIVITIES));
  selectedActivity='study';isSplitMode=false;selectedDate=logicalToday();
  LOG=[];
  CFG={maxF:25,sb:5,lb:15,sound:true,easeIn:true,adaptive:true,durationMode:'adaptive',habitFocus:5,habitSuccesses:0,autoNext:false,syncRealTime:true,notify:false,notifyPrompted:false,hourlyChime:true,idleNudge:true,idleNudgeMins:15,volume:1,floaterCustom:false,floaterText:'#f5f8ff',floaterBg:'#0d1117',floaterAlpha:0.85};
  BLOCKS=JSON.parse(JSON.stringify(DEFAULT_BLOCKS));BLOCK_NOTES={};BLOCK_SUMMARY={};
  PERMA_ITEMS=[];pnActiveFilter='All';
  document.body.classList.remove('light','contrast','modern');
  const sliderEl=document.getElementById('themeSlider');
  if(sliderEl) sliderEl.value=100;
  applyThemeMix(100);
  updateDayStartLabel();
  applyUiZoom();applyGridFlow();applyGridShape();applyThemeVariant();
  initSplitBtn();
  initBlockHuesBtn();
  saveAll();renderAll();initPermaNotes();renderBlocks();
  setStreakView('heatmap');
  showToast('All data reset','warning');
}

function init(){
  if (__chronosInitDone) return;
  __chronosInitDone = true;
  load();
  const timelineEl=document.getElementById('timelineSvgWrap');
  if(timelineEl){
    let wheelAccum=0;
    timelineEl.addEventListener('wheel',e=>{
      if(streakViewMode!=='timeline')return;
      e.preventDefault();
      wheelAccum+=e.deltaY;
      if(Math.abs(wheelAccum)>80){
        shiftTimelineWeek(wheelAccum>0?1:-1);
        wheelAccum=0;
      }
    },{passive:false});
  }
  selectedDate = logicalToday();
  let _lastLogicalTodayKey = dateKey(logicalToday());
  applyUiZoom();applyGridFlow();applyGridShape();
  applyThemeVariant();
  applyThemeMix(themeMix);
  initSplitBtn();
  initBlockHuesBtn();
  initPermaNotes();
  loadBlockData();
  renderBlocks();
  pushClockSettings();
  if(inElectron()){
    if(window.electronAPI.onOpenPermaNotes){
      window.electronAPI.onOpenPermaNotes((quick)=>openPermaNotes(quick));
    }
    if(window.electronAPI.setPermaShortcut){
      const savedAccel=localStorage.getItem(PERMA_SHORTCUT_KEY);
      if(savedAccel) window.electronAPI.setPermaShortcut(savedAccel);
    }
  }
  setStreakView(streakViewMode);
  renderAll();
  registerRenderTimer(()=>{
    const curKey=dateKey(logicalToday());
    if(curKey!==_lastLogicalTodayKey){
      if(dateKey(selectedDate)===_lastLogicalTodayKey) selectedDate=logicalToday();
      _lastLogicalTodayKey=curKey;
      updateDayNav();
    }
    if(isToday(selectedDate)){renderGrid();renderBlocks();}
    renderMainNudge();
    if(analysisOpen){
      const drawer=document.getElementById('analysisDrawer');
      const active=document.activeElement;
      if(!drawer || !drawer.contains(active)){
        const body=document.getElementById('analysisBody');
        const sc=body?body.scrollTop:0;
        renderAnalysisTab(activeAnalysisTab);
        if(body) body.scrollTop=sc;
      }
    }
  },60000);
  registerRenderTimer(renderBlocks,15000);
  setTimeout(maybeRunAutoBackup,1500);
}
init();
