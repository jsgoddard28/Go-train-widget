// GO Train Widget — Scriptable small widget.
// Real-time departures from the public Triplinx stop pages, with a dated schedule fallback.
const feedURL = "https://raw.githubusercontent.com/jsgoddard28/Go-train-widget/main/schedule.json";
const textHomeURL = "shortcuts://run-shortcut?name=" + encodeURIComponent("GO Train Home");
const routes = [
  {key:"westbound", label:"Pickering → Union", origin:"Pickering GO", dest:/LE\s*-\s*Union Station GO/i,
   path:"pickering-go/17657/lakeshore-east/47/le-union-station-go/2", physical:"100140"},
  {key:"eastbound", label:"Union → Pickering", origin:"Union Station GO", dest:/LE\s*-\s*(?:Durham College Oshawa GO|Whitby GO)/i,
   path:"union-station-go/86388/lakeshore-east/47/le-durham-college-oshawa-go-le-whitby-go/1", physical:"100130"}
];
function toronto(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone:"America/Toronto", year:"numeric", month:"2-digit", day:"2-digit",
    weekday:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  }).formatToParts(now).map(x=>[x.type,x.value]));
  return {date:p.year+"-"+p.month+"-"+p.day, day:p.weekday, minute:Number(p.hour)*60+Number(p.minute)};
}
function minutes(t) { return Number(t.slice(0,2))*60+Number(t.slice(3)); }
function hhmm(m) { return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"); }
function validTime(t) { return typeof t==="string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t); }
function displayTime(t) {
  const h=Number(t.slice(0,2)); return (h%12||12)+t.slice(2)+(h<12?" am":" pm");
}
function plain(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]*>/g," ")
    .replace(/&nbsp;|&#160;|&#xA0;/gi," ").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim();
}
function clock(text) {
  const m=text.match(/\b(1[0-2]|[1-9]):([0-5]\d)\s*([ap])\.?m\.?\b/i);
  return m ? (Number(m[1])%12+(m[3].toLowerCase()==="p"?12:0))*60+Number(m[2]) : null;
}
function pageDate(date) { const [y,m,d]=date.split("-"); return m+"/"+d+"/"+y; }
function triplinxURL(route,date) {
  return "https://whitelabel.triplinx.ca/en/stop-schedules/28/StopSchedules/"+route.path+
    "?Date="+encodeURIComponent(pageDate(date))+"&PhysicalId="+route.physical;
}
// Parse only the current "Next Departures" list, not the full scheduled table.
// Countdown times are based on the provider's update timestamp, never retrieval time.
function parseNext(html, route, local) {
  const all=plain(html), date=pageDate(local.date);
  if (!all.includes(route.origin) || !/Train\s+LE\s+Lakeshore East/i.test(all) ||
      !route.dest.test(all) || !new RegExp("Date:\\s*[^\\d]{0,25}"+date.split("/").map((v,i)=>i<2?"0?"+Number(v):v).join("\\/")+"\\b").test(all)) return null;
  const block=html.match(/<div\b[^>]*\bid=["']next-departure-result["'][^>]*>([\s\S]*?)<\/ul>/i);
  if (!block) return null;
  const stamp=block[1].match(/<p\b[^>]*class=["'][^"']*\bhour-now\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const checked=stamp?clock(plain(stamp[1])):null;
  if (checked===null || local.minute-checked<0 || local.minute-checked>3) return null;
  const list=block[1].match(/<ul\b[^>]*class=["'][^"']*\blist-next-departure\b[^"']*["'][^>]*>([\s\S]*)/i);
  if (!list) return null;
  const result=[];
  const items=[...list[1].matchAll(/<li\b[^>]*class=["'][^"']*\blist-next-departure-item\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)];
  if (!items.length) return null;
  for (const item of items) {
    const fragment=item[1], label=fragment.match(/<span\b[^>]*class=["'][^"']*\bnext-departure-label\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    if (!label || !route.dest.test(plain(label[1]))) return null;
    if (/\bcancell?ed\b/i.test(plain(fragment))) continue;
    const duration=fragment.match(/<span\b[^>]*class=["'][^"']*\bnext-departure-duration(?![\w-])[^"']*["'][^>]*>([\s\S]*)/i);
    if (!duration) return null;
    const value=plain(duration[1]), countdown=value.match(/^(\d{1,3})\s*min(?:utes)?\b/i);
    const live=/\bcw-real-time\b/i.test(fragment)||/\breal time\b/i.test(plain(fragment));
    const m=countdown ? (live ? checked+Number(countdown[1]) : null) : clock(value);
    if (m===null || m>=1440) return null;
    if (m>=local.minute) result.push({time:hhmm(m),live});
  }
  if (!result.length && !items.every(item=>/\bcancell?ed\b/i.test(plain(item[1])))) return null;
  result.sort((a,b)=>minutes(a.time)-minutes(b.time));
  return {rows:result.slice(0,2), checked};
}
function fromSchedule(feed,local,key) {
  const day=feed&&feed.version===1&&feed.days&&feed.days[local.date];
  const times=day&&day.kind==="scheduled"&&day[key];
  if (!Array.isArray(times)||!times.length||!times.every(validTime)) return null;
  return [...new Set(times)].sort().filter(t=>minutes(t)>local.minute).slice(0,2).map(time=>({time,live:false}));
}
async function request(url,asJSON) {
  const req=new Request(url); req.timeoutInterval=7;
  req.headers={"Cache-Control":"no-cache", "Accept-Language":"en-CA,en;q=0.9"};
  const value=asJSON?await req.loadJSON():await req.loadString();
  if (req.response && req.response.statusCode!==200) throw Error("HTTP "+req.response.statusCode);
  return value;
}
function text(parent,value,size,weight,color) {
  const t=parent.addText(value);
  t.font=weight==="bold"?Font.boldSystemFont(size):Font.systemFont(size);
  t.textColor=color; t.lineLimit=1; t.minimumScaleFactor=0.65;
  return t;
}
async function makeWidget() {
  const now=new Date(), local=toronto(now), w=new ListWidget();
  w.setPadding(10,10,10,10); w.backgroundColor=new Color("#122235"); w.url=textHomeURL;
  const main=new Color("#FFFFFF"), secondary=new Color("#CBD5E1"), amber=new Color("#FCD34D"), green=new Color("#67E8A5");
  if (!["Mon","Tue","Wed","Thu"].includes(local.day)) {
    w.addSpacer(); text(w,"not necessary",15,"bold",main).centerAlignText(); w.addSpacer();
    w.refreshAfterDate=new Date(now.getTime()+30*60000); return w;
  }
  const fm=FileManager.local(), cache=fm.joinPath(fm.cacheDirectory(),"go-dual-schedule-v1.json");
  const nonce="?v="+Math.floor(now.getTime()/60000);
  const scheduledPromise=(async()=>{
    try {
      const feed=await request(feedURL+nonce,true);
      if (feed && feed.version===1 && feed.days && feed.days[local.date]) {
        fm.writeString(cache,JSON.stringify(feed)); return {feed,cached:false};
      }
    } catch (_) {}
    try { if (fm.fileExists(cache)) return {feed:JSON.parse(fm.readString(cache)),cached:true}; } catch (_) {}
    return {feed:null,cached:false};
  })();
  const livePromise=Promise.all(routes.map(async route=>{
    try {
      const html=await request(triplinxURL(route,local.date),false);
      return parseNext(html,route,toronto(new Date()));
    } catch (_) { return null; }
  }));
  const [fallback,snapshots]=await Promise.all([scheduledPromise,livePromise]);
  const evaluated=toronto(new Date());
  text(w,"NEXT GO TRAINS",10,"bold",secondary); w.addSpacer(6);
  let refresh=3;
  for (let i=0;i<routes.length;i++) {
    const route=routes[i], snap=snapshots[i];
    const fresh=snap && evaluated.date===local.date && evaluated.minute-snap.checked<=3 &&
      evaluated.minute>=snap.checked && snap.rows.every(r=>minutes(r.time)>=evaluated.minute);
    const rows=fresh?snap.rows:fromSchedule(fallback.feed,evaluated,route.key);
    const liveCount=fresh?rows.filter(r=>r.live).length:0;
    const suffix=liveCount>0 && liveCount===rows.length?(" · "+displayTime(hhmm(snap.checked)).replace(/ [ap]m$/,"")+" live"):
      liveCount>0?" · *sched":fresh?" · sched":fallback.cached?" · cached sched":" · sched only";
    text(w,route.label+suffix,11,"bold",liveCount?secondary:amber);
    const values=rows&&rows.map(r=>displayTime(r.time)+(liveCount>0&&!r.live?"*":""));
    text(w,values&&values.length?values.join("  ·  "):rows?(fresh?"No departures listed":"No more today"):"No verified times",13,"bold",main);
    if (rows&&rows.length) refresh=Math.min(refresh,Math.max(1,minutes(rows[0].time)-evaluated.minute));
    w.addSpacer(6);
  }
  text(w,"Tap widget to text home",10,"bold",green);
  w.refreshAfterDate=new Date(Date.now()+refresh*60000); return w;
}
// Scriptable runs in an async context.
const widget=await makeWidget();
if (config.runsInWidget) Script.setWidget(widget); else await widget.presentSmall();
Script.complete();
