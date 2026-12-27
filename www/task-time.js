(function(root){
  const MONTHS='jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
  const WEEKDAYS='mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?';
  const DATE_PREFIX=new RegExp(
    `^\\s*(?:(?:${WEEKDAYS})\\.?\\s*,?\\s*)?(?:\\d{4}[./-]\\d{1,2}[./-]\\d{1,2}|\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*(?:-|–|—|to)\\s*\\d{1,2}(?:st|nd|rd|th)?)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\.?\\s+\\d{4})(?:\\b|$)`,
    'i'
  );
  const isRecordLikeTime=token=>/[.:]/.test(token)||token.length>=3;

  function parseTaskTimeToken(token){
    let hour,minute=0;
    if(/[.:]/.test(token)){
      const parts=token.split(/[.:]/);
      hour=Number(parts[0]);minute=Number(parts[1]);
    }else if(token.length>=3){
      hour=Number(token.slice(0,-2));minute=Number(token.slice(-2));
    }else hour=Number(token);
    if(hour>23||minute>59)return null;
    return hour*60+minute;
  }
  function parseTaskTimeRange(text){
    const source=String(text||'').trim();
    if(!source||DATE_PREFIX.test(source))return null;
    const match=source.match(/^(?:from\s+)?(\d{1,2}(?::|\.)\d{2}|\d{3,4}|\d{1,2})\s*(-|–|—|to|until|→|\/)\s*(\d{1,2}(?::|\.)\d{2}|\d{3,4}|\d{1,2})(?=$|[\s,;.)\]])/i);
    if(!match)return null;
    if(match[2]==='/'&&(!isRecordLikeTime(match[1])||!isRecordLikeTime(match[3])))return null;
    const start=parseTaskTimeToken(match[1]),finish=parseTaskTimeToken(match[3]);
    if(start===null||finish===null||start===finish)return null;
    const label=source.slice(match[0].length).replace(/^[\s,;:()[\]-]+/,'').trim()||source;
    return {start,finish,label};
  }

  const api={parseTaskTimeToken,parseTaskTimeRange};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ChronosTaskTime=api;
})(typeof globalThis!=='undefined'?globalThis:this);
