const hour = 3600000;
const minute = 60000;
const offset = 3 * hour;
let clockSample = null;
const clockRefreshMs = 5 * minute;
const clockExpiryMs = 15 * minute;
function hasOnlineClock() {
 return clockSample !== null && performance.now() - clockSample.receivedAt < clockExpiryMs;
}
function currentTime() {
 if (!hasOnlineClock()) return Date.now();
 return clockSample.utcAtReceipt + performance.now() - clockSample.receivedAt;
}
async function syncClock() {
 const endpoint = new URL(window.location.href);
 endpoint.hash = '';
 endpoint.searchParams.set('_clock', Math.random().toString(36).slice(2));
 const controller = new AbortController();
 const timeout = setTimeout(() => controller.abort(), 4500);
 const sentAt = performance.now();
 try {
  const response = await fetch(endpoint, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
  const receivedAt = performance.now();
  const serverDate = Date.parse(response.headers.get('Date') ?? '');
  const cached = Number(response.headers.get('Age') ?? '0') > 0;
  if (response.ok && Number.isFinite(serverDate) && !cached) {
   clockSample = { receivedAt, utcAtReceipt: serverDate + (receivedAt - sentAt) / 2 };
  }
 } catch {
  // Keep the last valid sample until it expires.
 } finally {
  clearTimeout(timeout);
  tick();
 }
}
const weekdays = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const dateFormat = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'long',day:'numeric',month:'long'});
const allDays=[0,1,2,3,4,5,6];
const events=[
 [ [0],'00:00','Team PK','pvp' ],[[0],'01:20','Weekly PK','pvp'],[[0],'01:30','Extreme PK','pvp'],[[0],'02:00','Capture the Flag','pvp'],
 [[1,3],'00:00','Guild Defense','pvp'],[[1,3],'00:30','Guild Auction','guild'],[[1,3],'00:55','World Auction','guild'],
 [[1,3,5],'05:01','Dis City','guild'],[[1],'19:00','Class PK','pvp'],
 [[2,4],'00:00','Guild Onslaught','pvp'],[[2],'01:30','Treasure Scramble · etapa 1','guild'],[[3],'01:30','Treasure Scramble · etapa 2','guild'],
 [[4],'01:30','Skill Team PK','pvp'],[[6],'01:00','Elite PK','pvp'],[[6],'11:00','Guild War','pvp','Término a confirmar'],
 [[1,2,3,4,5],'20:00','Horse Racing','guild'],[allDays,'23:30','Crowdfunded Banquet','guild'],[allDays,'23:50','Guild Trivia','guild'],
 ...['00:00','12:00','18:00'].map(time=>[allDays,time,'Hunting · Team','hunt','15 min por rodada']),
 ...['03:00','15:00','21:00'].map(time=>[allDays,time,'Hunting · PK','hunt','15 min por rodada']),
 ...['00:00','17:00','21:00'].map(time=>[allDays,time,'Eidolons','hunt'])
];
const bosses=[[5,'Drag','Abyss Vault (Chasm)'],[15,'Boss SavageBone','Boss Market'],[30,'Spook','Abyss Vault (Chasm)'],[45,'Nemesis','Abyss Vault (Chasm)'],[45,'Boss SavageBone','Boss Market'],[57,'Banshe','Abyss Vault (Chasm)']];
const pad=n=>String(n).padStart(2,'0');
function dayStart(now,delta=0){
 const b=new Date(now-offset);
 return Date.UTC(b.getUTCFullYear(),b.getUTCMonth(),b.getUTCDate()+delta)+offset;
}
function entries(start){
 const day=new Date(start-offset).getUTCDay();
 return events.filter(([days])=>days.includes(day)).map(([,time,name,type,note])=>{
  const [h,m]=time.split(':').map(Number);
  return {time,name,type,note,at:start+h*hour+m*minute};
 }).sort((a,b)=>a.at-b.at);
}
function bossEntries(start,n){
 const rows=[];
 for(let h=0;h<n;h++) for(const [m,name,note] of bosses){
  const at=start+h*hour+m*minute;
  const b=new Date(at-offset);
  rows.push({at,time:pad(b.getUTCHours())+':'+pad(m),name,note,type:'boss'});
 }
 return rows;
}
const dom=id=>document.getElementById(id);
let filter='all',period='today',lastView='';
function rowMarkup(e,now){
 const action=e.type==='boss'?'':'<button class="calendar-button" data-calendar="'+encodeURIComponent(e.name)+'" data-at="'+e.at+'" aria-label="Adicionar '+e.name+' ao calendário"><span aria-hidden="true">↗</span> Calendário</button>';
 return '<div class="row'+(e.at+minute<=now?' past':'')+'"><time>'+e.time+'</time><div><strong>'+e.name+'</strong>'+(e.note?'<small>'+e.note+'</small>':'')+'</div>'+action+'</div>';
}
const week = 7 * 24 * hour;
const icalStamp=at=>new Date(at).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
function calendarFile(event,now){
 const start=event.at + Math.max(0,Math.ceil((now-event.at)/week))*week;
 const key=event.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
 const slot=((event.at%week)+week)%week;
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DesertShade//Agenda//PT-BR',
  'CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+key+'-'+slot+'@agenda-desertshade',
  'DTSTAMP:'+icalStamp(now),'DTSTART:'+icalStamp(start),
  'SUMMARY:'+event.name,'RRULE:FREQ=WEEKLY',
  'BEGIN:VALARM','TRIGGER:-PT10M','ACTION:DISPLAY','DESCRIPTION:Lembrete DesertShade',
  'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
document.getElementById('schedule').addEventListener('click',click=>{
 const button=click.target.closest('[data-calendar]');
 if(!button)return;
 const at=Number(button.dataset.at);
 const name=decodeURIComponent(button.dataset.calendar);
 const event=entries(dayStart(at)).find(e=>e.at===at&&e.name===name);
 if(!event)return;
 const file=new Blob([calendarFile(event,currentTime())],{type:'text/calendar;charset=utf-8'});
 const url=URL.createObjectURL(file);
 const link=document.createElement('a');
 link.href=url;
 link.download='DesertShade-'+event.name.replace(/[^a-zA-Z0-9]+/g,'-')+'.ics';
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
});
function timer(id, rows,now){
 const first=rows.find(e=>e.at+minute>now);
 const simultaneous=rows.filter(e=>e.at===first.at);
 dom(id+'-name').textContent=simultaneous.map(e=>e.name).join(' + ');
 dom(id+'-detail').textContent=first.time+' · '+dateFormat.format(first.at)+(id==='boss'?' · '+simultaneous.map(e=>e.note).join(' / '):'');
 const seconds=Math.max(0,Math.ceil((first.at-now)/1000));
 dom(id+'-timer').textContent=seconds===0?'Agora':pad(Math.floor(seconds/3600))+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
}
function tick(){
 const now=currentTime(),start=dayStart(now);
 const b=new Date(now-offset);
 dom('clock').textContent=dateFormat.format(now)+' · '+pad(b.getUTCHours())+':'+pad(b.getUTCMinutes())+' em Brasília · '+(hasOnlineClock()?'hora online':'hora do aparelho');
 const upcoming=[...entries(start),...entries(start+24*hour)];
 timer('event',upcoming,now);
 const currentHour=now-now%hour;
 const upcomingBosses=bossEntries(currentHour,4);
 timer('boss',upcomingBosses,now);
 const view=[start,Math.floor(now/minute),filter,period].join('/');
 if(view===lastView)return;
 lastView=view;
 dom('context').textContent=filter==='boss'?'Próximos 12 spawns, com horários dos dois mapas.':
 filter==='hunt'?'Até duas rodadas de Hunting por dia do servidor.':
 period==='today'?'Eventos de hoje em Brasília. Os horários já passados aparecem em tom mais suave.':'Próximos sete dias, começando por hoje.';
 const days=Array.from({length:period==='week'&&filter!=='boss'?7:1},(_,i)=>start+i*24*hour);
 dom('schedule').innerHTML=days.map(day=>{
  const rows=filter==='boss'?upcomingBosses.filter(e=>e.at+minute>now).slice(0,12):
   entries(day).filter(e=>filter==='all'||e.type===filter);
  return '<article class="day"><h3>'+(filter==='boss'?'Próximos spawns':dateFormat.format(day))+'</h3>'+
   (rows.length?rows.map(e=>rowMarkup(e,now)).join(''):'<p class="context">Nenhum evento nesta categoria.</p>')+'</article>';
 }).join('');
}
for(const attribute of ['filter','period']) document.querySelectorAll('[data-'+attribute+']').forEach(button=>{
 button.addEventListener('click',()=>{
  if(attribute==='filter'){
   filter=button.dataset.filter;
   if(filter==='boss'){
    period='today';
    document.querySelectorAll('[data-period]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.period===period)));
   }
  } else {
   period=button.dataset.period;
   if(filter==='boss'&&period==='week'){
    filter='all';
    document.querySelectorAll('[data-filter]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.filter===filter)));
   }
  }
  document.querySelectorAll('[data-'+attribute+']').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  tick();
 });
});
tick();
setInterval(tick,1000);
syncClock();
setInterval(syncClock,clockRefreshMs);
