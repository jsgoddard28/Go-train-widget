// Run with: node --test widget.test.cjs
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const src=fs.readFileSync('GO-Train-Widget.js','utf8').split('// Scriptable runs in an async context.')[0];
const context=vm.createContext({}); vm.runInContext(src+'\nthis.helpers={toronto,parseNext,fromSchedule,routes,triplinxURL};',context);
const {toronto,parseNext,fromSchedule,routes,triplinxURL}=context.helpers;
const local={date:'2026-12-17',minute:7*60+15};
function item(value,live=true,label='LE - Union Station GO') {
  return '<li class="list-next-departure-item"><span class="next-departure-label item-text">towards '+label+'</span><span class="next-departure-duration-container">'+(live?'<span class="cw-real-time"></span><span>real time</span>':'')+'<span class="item-text bold next-departure-duration no-margin-right">'+value+'</span></span></li>';
}
function page(rows,stamp='7:15&nbsp;am',header='Pickering GO Train LE Lakeshore East Towards LE - Union Station GO Date: Thursday, 12/17/2026') {
  return header+'<div id="next-departure-result"><p class="hour-now">Updated: <b><span>'+stamp+'</span></b></p><ul class="list-inline list-next-departure">'+rows.join('')+'</ul></div>';
}
const times=s=>Array.from(s.rows,r=>r.time);
test('Dec 17: delayed 7:11 remains visible as 7:18 after 7:11',()=>{
  const s=parseNext(page([item('3 <abbr>min</abbr>'),item('10 <abbr>min</abbr>')]),routes[0],local);
  assert.deepEqual(times(s),['07:18','07:25']);
});
test('observed 7:21 live page shows 7:25 and 7:32',()=>{
  const s=parseNext(page([item('4 <abbr>min</abbr>'),item('11 <abbr>min</abbr>'),item('7:41&nbsp;am')],'7:21 am'),routes[0],{...local,minute:441});
  assert.deepEqual(times(s),['07:25','07:32']);
});
test('reject stale timestamp, wrong service date and wrong stop',()=>{
  const rows=[item('7:18 am')];
  assert.equal(parseNext(page(rows,'7:10 am'),routes[0],local),null);
  assert.equal(parseNext(page(rows).replace('12/17/2026','12/16/2026'),routes[0],local),null);
  assert.equal(parseNext(page(rows).replace('Pickering GO','Ajax GO'),routes[0],local),null);
});
test('mixed scheduled/live and cancellation handling',()=>{
  const s=parseNext(page([item('Cancelled'),item('7:18 am'),item('7:31 am',false)]),routes[0],local);
  assert.deepEqual(times(s),['07:18','07:31']);
  assert.equal(s.rows[1].live,false);
});
test('schedule fallback selects dated upcoming times and rejects yesterday',()=>{
  const f={version:1,days:{'2026-12-17':{kind:'scheduled',westbound:['07:11','07:21','07:31']}}};
  assert.deepEqual(Array.from(fromSchedule(f,local,'westbound'),r=>r.time),['07:21','07:31']);
  assert.equal(fromSchedule(f,{...local,date:'2026-12-18'},'westbound'),null);
});
test('Toronto timezone and direction URL',()=>{
  assert.equal(toronto(new Date('2026-12-17T12:15:00Z')).minute,435);
  assert.match(triplinxURL(routes[1],local.date),/union-station-go\/86388.*Date=12%2F17%2F2026/);
});

test('all listed departures cancelled do not trigger scheduled fallback',()=>{
  const snap=parseNext(page([item('Cancelled'),item('Canceled')]),routes[0],local);
  assert.ok(snap); assert.equal(snap.rows.length,0);
});
