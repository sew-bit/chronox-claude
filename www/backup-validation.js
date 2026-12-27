(function(root){
  const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const fail=message=>{throw new Error(message);};
  const optionalRecord=(parent,key,label)=>{
    if(parent[key]!==undefined&&!isRecord(parent[key]))fail(`${label} must be an object.`);
  };
  const optionalArray=(parent,key,label)=>{
    if(parent[key]!==undefined&&!Array.isArray(parent[key]))fail(`${label} must be an array.`);
  };
  const validateDatedMap=(map,label,validateDay)=>{
    if(!isRecord(map))fail(`${label} must be an object.`);
    Object.entries(map).forEach(([date,value])=>{
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date))fail(`${label} contains an invalid date.`);
      validateDay(value,`${label} for ${date}`);
    });
  };
  function validateBackup(backup){
    if(!isRecord(backup))fail('Backup must contain a JSON object.');
    if(!isRecord(backup.data))fail('Backup is missing its activity data object.');
    validateDatedMap(backup.data,'Activity data',(day,label)=>{
      if(!isRecord(day))fail(`${label} must be an object.`);
      Object.entries(day).forEach(([hour,value])=>{
        if(!/^(?:[0-9]|1[0-9]|2[0-3])$/.test(hour))fail(`${label} has an invalid hour.`);
        if(typeof value==='string'&&value)return;
        if(!isRecord(value))fail(`${label} has an invalid activity.`);
        for(const half of ['a','b']){
          if(value[half]!==undefined&&value[half]!==null&&typeof value[half]!=='string')fail(`${label} has an invalid split activity.`);
        }
        if(!value.a&&!value.b)fail(`${label} has an empty split activity.`);
      });
    });

    optionalArray(backup,'activities','Activities');
    (backup.activities||[]).forEach((activity,index)=>{
      if(!isRecord(activity)||['id','label','emoji','color'].some(key=>typeof activity[key]!=='string'))fail(`Activity ${index+1} is invalid.`);
      if(activity.key!==undefined&&typeof activity.key!=='string')fail(`Activity ${index+1} has an invalid shortcut.`);
      if(activity.dopamine!==undefined&&!Number.isFinite(activity.dopamine))fail(`Activity ${index+1} has an invalid score.`);
    });

    if(backup.yadoro!==undefined){
      if(!isRecord(backup.yadoro))fail('Yadoro data must be an object.');
      optionalArray(backup.yadoro,'log','Yadoro log');
      (backup.yadoro.log||[]).forEach((entry,index)=>{
        if(!isRecord(entry)||!Number.isFinite(entry.ts))fail(`Yadoro log entry ${index+1} is invalid.`);
      });
      optionalRecord(backup.yadoro,'cfg','Yadoro settings');
      const cfg=backup.yadoro.cfg||{};
      const cfgNumbers={maxF:[5,90],sb:[1,15],lb:[5,30],idleNudgeMins:[3,120],volume:[0,1],floaterAlpha:[0,1]};
      for(const [key,[min,max]] of Object.entries(cfgNumbers)){
        if(cfg[key]!==undefined&&(!Number.isFinite(cfg[key])||cfg[key]<min||cfg[key]>max))fail(`Yadoro setting ${key} is invalid.`);
      }
      for(const key of ['sound','easeIn','adaptive','autoNext','syncRealTime','notify','notifyPrompted','hourlyChime','idleNudge','floaterCustom']){
        if(cfg[key]!==undefined&&typeof cfg[key]!=='boolean')fail(`Yadoro setting ${key} is invalid.`);
      }
      for(const key of ['floaterText','floaterBg']){
        if(cfg[key]!==undefined&&(typeof cfg[key]!=='string'||!/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(cfg[key])))fail(`Yadoro setting ${key} is invalid.`);
      }
    }

    optionalArray(backup,'permaItems','Permanent notes');
    (backup.permaItems||[]).forEach((item,index)=>{
      if(!isRecord(item)||typeof item.id!=='string'||typeof item.text!=='string'||typeof item.category!=='string')fail(`Permanent note ${index+1} is invalid.`);
    });
    if(backup.permaNotes!==undefined&&typeof backup.permaNotes!=='string')fail('Legacy permanent notes must be text.');

    if(backup.blockSchedule!==undefined){
      if(!Array.isArray(backup.blockSchedule)||!backup.blockSchedule.length)fail('Block schedule must be a non-empty array.');
      backup.blockSchedule.forEach((block,index)=>{
        if(!isRecord(block)||typeof block.name!=='string'||!block.name.trim())fail(`Block ${index+1} is invalid.`);
        if(block.start!==undefined&&block.start!==null&&(!Number.isInteger(block.start)||block.start<0||block.start>23))fail(`Block ${index+1} has an invalid start hour.`);
        if(block.duration!==undefined&&(!Number.isFinite(block.duration)||block.duration<=0||block.duration>24))fail(`Block ${index+1} has an invalid duration.`);
      });
    }
    if(backup.blockNotes!==undefined){
      validateDatedMap(backup.blockNotes,'Block notes',(day,label)=>{
        if(!isRecord(day))fail(`${label} must be an object.`);
        Object.values(day).forEach(list=>{
          if(typeof list==='string')return;
          if(!Array.isArray(list))fail(`${label} contains an invalid task list.`);
          list.forEach((item,index)=>{
            if(!isRecord(item)||typeof item.text!=='string')fail(`${label} task ${index+1} is invalid.`);
            if(item.detail!==undefined&&typeof item.detail!=='string')fail(`${label} task ${index+1} has invalid details.`);
            if(item.done!==undefined&&typeof item.done!=='boolean')fail(`${label} task ${index+1} has invalid completion state.`);
          });
        });
      });
    }
    if(backup.blockSummary!==undefined){
      validateDatedMap(backup.blockSummary,'Block summaries',(day,label)=>{
        if(!isRecord(day)||Object.values(day).some(value=>typeof value!=='string'))fail(`${label} must contain text summaries.`);
      });
    }
    if(backup.analysisGoals!==undefined){
      if(!isRecord(backup.analysisGoals)||!Number.isFinite(backup.analysisGoals.studyWeekly)||backup.analysisGoals.studyWeekly<1||backup.analysisGoals.studyWeekly>168||!Number.isFinite(backup.analysisGoals.sleepDaily)||backup.analysisGoals.sleepDaily<1||backup.analysisGoals.sleepDaily>24)fail('Analysis goals are invalid.');
    }

    const boundedNumbers={dayStartHour:[0,23],uiZoom:[0.8,1.6],themeMix:[0,100],themeTextFlip:[0,100]};
    for(const [key,[min,max]] of Object.entries(boundedNumbers)){
      if(backup[key]!==undefined&&(!Number.isFinite(backup[key])||backup[key]<min||backup[key]>max))fail(`Backup setting ${key} is invalid.`);
    }
    for(const key of ['isSplitMode','isLightTheme']){
      if(backup[key]!==undefined&&typeof backup[key]!=='boolean')fail(`Backup setting ${key} is invalid.`);
    }
    if(backup.gridFlow!==undefined&&!['row','column'].includes(backup.gridFlow))fail('Backup grid flow is invalid.');
    if(backup.gridShape!==undefined&&!['3x8','6x4'].includes(backup.gridShape))fail('Backup grid shape is invalid.');
    if(backup.streakViewMode!==undefined&&!['heatmap','timeline'].includes(backup.streakViewMode))fail('Backup streak view is invalid.');
    if(backup.themeVariant!==undefined&&!['contrast','modern','default','forest','ocean','rose'].includes(backup.themeVariant))fail('Backup theme is invalid.');
    if(backup.themeContrastPreset!==undefined&&!['aa','aaa'].includes(backup.themeContrastPreset))fail('Backup contrast preset is invalid.');
    return backup;
  }
  const api={validateBackup};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ChronosBackupValidation=api;
})(typeof globalThis!=='undefined'?globalThis:this);