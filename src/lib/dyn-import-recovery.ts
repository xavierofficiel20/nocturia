export const DYN_IMPORT_RECOVERY_KEY = "nocturia:dyn_import_reload";
export const DYN_IMPORT_MAX_RETRIES = 2;
export const DYN_IMPORT_WINDOW_MS = 30_000;

export interface DynImportRecoveryState {
  ts: number;
  count: number;
}

export function isDynamicImportErrorMessage(message: string): boolean {
  return (
    message.includes("Failed to fetch dynamically imported module") ||
    message.includes("Importing a module script failed") ||
    message.includes("error loading dynamically imported module") ||
    message.includes("Unable to preload CSS")
  );
}

export function nextDynImportRecoveryPlan(
  prev: DynImportRecoveryState | null,
  now: number,
): { shouldRetry: boolean; delayMs: number; nextState: DynImportRecoveryState } {
  const withinWindow = prev !== null && now - prev.ts < DYN_IMPORT_WINDOW_MS;
  const currentCount = withinWindow ? prev.count : 0;

  if (currentCount >= DYN_IMPORT_MAX_RETRIES) {
    return {
      shouldRetry: false,
      delayMs: 0,
      nextState: { ts: prev?.ts ?? now, count: currentCount },
    };
  }

  const nextCount = currentCount + 1;
  return {
    shouldRetry: true,
    delayMs: nextCount === 1 ? 900 : 2200,
    nextState: { ts: withinWindow && prev ? prev.ts : now, count: nextCount },
  };
}

export function buildRootBootScript(): string {
  return `(function(){
  var f=document.getElementById("nx-gfonts-sheet");
  if(f){
    var enable=function(){f.media="all";};
    if(f.sheet){enable();}else{f.addEventListener("load",enable,{once:true});setTimeout(enable,1500);}
  }
  var K="${DYN_IMPORT_RECOVERY_KEY}";
  var scheduled=false;
  function readState(){
    try{
      var raw=sessionStorage.getItem(K);
      if(!raw)return null;
      var parsed=JSON.parse(raw);
      if(parsed&&typeof parsed.ts==="number"&&typeof parsed.count==="number")return parsed;
    }catch(e){}
    return null;
  }
  function recover(){
    if(scheduled)return true;
    var now=Date.now();
    var prev=readState();
    var within=prev&&now-prev.ts<${DYN_IMPORT_WINDOW_MS};
    var count=within?prev.count:0;
    if(count>=${DYN_IMPORT_MAX_RETRIES})return false;
    var nextCount=count+1;
    var nextTs=within&&prev?prev.ts:now;
    try{sessionStorage.setItem(K,JSON.stringify({ts:nextTs,count:nextCount}));}catch(e){}
    scheduled=true;
    setTimeout(function(){location.reload();},nextCount===1?900:2200);
    return true;
  }
  function isDynErr(m){
    return m.indexOf("Failed to fetch dynamically imported module")!==-1||m.indexOf("Importing a module script failed")!==-1||m.indexOf("error loading dynamically imported module")!==-1||m.indexOf("Unable to preload CSS")!==-1;
  }
  window.addEventListener("vite:preloadError",function(e){if(recover())e.preventDefault();});
  window.addEventListener("error",function(e){var m=String((e&&e.message)||(e&&e.error&&e.error.message)||"");if(isDynErr(m)&&recover()){e.preventDefault();}});
  window.addEventListener("unhandledrejection",function(e){var m=String((e&&e.reason&&e.reason.message)||e.reason||"");if(isDynErr(m)&&recover()){e.preventDefault();}});
})();`.replace(/\n\s*/g, "");
}
