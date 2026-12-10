(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const KEY = 'psycheai-demo-v1';
  const moods = {
    low: {label:'A little low', icon:'☹', score:1, color:'#d4a899'},
    uneasy: {label:'Uneasy', icon:'◡', score:2, color:'#d8bb88'},
    okay: {label:'In between', icon:'◠', score:3, color:'#aab994'},
    good: {label:'Doing alright', icon:'☺', score:4, color:'#83a989'},
    bright: {label:'A little brighter', icon:'✷', score:5, color:'#699b77'}
  };
  const initial = {moods:[], messages:[], memory:false};
  let data = load();
  let selectedMood = null;
  let toastTimer;

  function load(){
    try { return {...initial, ...JSON.parse(localStorage.getItem(KEY) || '{}')}; }
    catch { return {...initial}; }
  }
  function save(){ localStorage.setItem(KEY, JSON.stringify(data)); refresh(); }
  function esc(s=''){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function localDate(date){ return new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(new Date(date)); }
  function refresh(){
    $('#memory-status').textContent = data.memory ? 'on' : 'off';
    $('#memory-toggle').checked = !!data.memory;
    $('#saved-count').textContent = `${data.moods.length} check-in${data.moods.length===1?'':'s'} saved on this device.`;
    renderHomeChart(); renderHistory('#mood-history',4); renderHistory('#insight-history',30); renderInsights();
  }
  function notice(message){const t=$('#toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600);}
  function setView(name){
    $$('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));
    $$('.nav-item[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
    window.scrollTo({top:0,behavior:'smooth'});
    if(name==='chat') setTimeout(()=>$('#chat-input').focus({preventScroll:true}),120);
  }
  document.addEventListener('click', e=>{
    const b=e.target.closest('[data-view]'); if(b){e.preventDefault();setView(b.dataset.view);}
  });
  function initDate(){
    const now=new Date(); $('#today-label').textContent=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'}).format(now);
    $('#date-card').textContent=new Intl.DateTimeFormat(undefined,{month:'long',day:'numeric',year:'numeric'}).format(now);
    const hour=now.getHours();$('#greeting').textContent=hour<12?'Good morning.':hour<17?'Good to see you.':'Good evening.';
  }
  function renderHistory(selector,limit){
    const el=$(selector); if(!el)return;
    const list=[...data.moods].reverse().slice(0,limit);
    if(!list.length){el.innerHTML='<div class="empty-state"><strong>Your space starts here.</strong>Your saved check-ins will appear here when you’re ready.</div>';return;}
    el.innerHTML=`<div class="history-list">${list.map(m=>`<div class="history-item"><span class="history-mood-icon">${moods[m.mood]?.icon||'◠'}</span><div><strong>${moods[m.mood]?.label||'Check-in'}</strong><small>${localDate(m.date)} · ${new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date(m.date))}</small></div>${m.note?`<span class="history-note" title="${esc(m.note)}">${esc(m.note)}</span>`:''}</div>`).join('')}</div>`;
  }
  function chartSvg(entries,large=false){
    const width=large?640:520,height=large?170:86,pad={l:18,r:18,t:16,b:24};
    const values=entries.slice(-7); const innerW=width-pad.l-pad.r, innerH=height-pad.t-pad.b;
    const days=['1','2','3','4','5','6','7'];
    let grid=''; for(let i=0;i<3;i++){const y=pad.t+i*innerH/2;grid+=`<line x1="${pad.l}" y1="${y}" x2="${width-pad.r}" y2="${y}" stroke="#edf0e9" stroke-width="1"/>`;}
    if(!values.length) return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="No mood check-ins yet">${grid}<text x="${width/2}" y="${height/2+4}" text-anchor="middle" fill="#a2aaa1" font-size="${large?11:9}" font-family="DM Sans">Your check-ins will appear here</text></svg>`;
    const pts=values.map((m,i)=>({x:pad.l+(values.length===1?innerW/2:i*innerW/(values.length-1)),y:pad.t+(5-(moods[m.mood]?.score||3))*innerH/4,record:m}));
    const line=pts.map(p=>`${p.x},${p.y}`).join(' '); const area=`${pts[0].x},${pad.t+innerH} ${line} ${pts[pts.length-1].x},${pad.t+innerH}`;
    const marks=pts.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="${large?4:3.5}" fill="#fffefa" stroke="#82a488" stroke-width="2"><title>${esc(moods[p.record.mood]?.label||'Mood')} · ${localDate(p.record.date)}</title></circle>`).join('');
    const labels=pts.map((p,i)=>`<text x="${p.x}" y="${height-4}" text-anchor="middle" fill="#a3aaa2" font-size="${large?9:8}" font-family="DM Sans">${esc(localDate(p.record.date))}</text>`).join('');
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Mood trend from ${values.length} saved check-ins" preserveAspectRatio="none">${grid}<polygon points="${area}" fill="#e9f0e7" opacity=".75"/><polyline points="${line}" fill="none" stroke="#82a488" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${marks}${labels}</svg>`;
  }
  function renderHomeChart(){const el=$('#home-chart');if(el)el.innerHTML=chartSvg(data.moods,false);}
  function renderInsights(){
    const chart=$('#insight-chart');if(chart)chart.innerHTML=chartSvg(data.moods,true);
    const box=$('#insight-summary');if(!box)return;
    const last=data.moods.at(-1);const avg=data.moods.length?(data.moods.reduce((a,m)=>a+(moods[m.mood]?.score||3),0)/data.moods.length).toFixed(1):'—';
    const avgLabel=avg==='—'?'No data':avg<2?'Lower lately':avg<3?'A mixed stretch':avg<4?'Finding some steadiness':'A brighter stretch';
    box.innerHTML=`<div class="stat-card"><span>CHECK-INS SAVED</span><strong>${data.moods.length}</strong><small>Only the moments you choose to save</small></div><div class="stat-card"><span>LAST CHECK-IN</span><strong>${last?esc(moods[last.mood]?.label||'Saved'):'—'}</strong><small>${last?localDate(last.date):'When you’re ready'}</small></div><div class="stat-card"><span>YOUR RECENT RHYTHM</span><strong>${avg}</strong><small>${avgLabel} · not a clinical measure</small></div>`;
  }

  $$('.mood-choice').forEach(b=>b.addEventListener('click',()=>{
    const id=b.dataset.mood;data.moods.push({mood:id,date:new Date().toISOString(),note:''});save();notice('Check-in saved on this device.');b.classList.add('selected');setTimeout(()=>b.classList.remove('selected'),700);
  }));
  $$('.mood-option').forEach(b=>b.addEventListener('click',()=>{
    selectedMood=b.dataset.mood;$$('.mood-option').forEach(x=>x.classList.toggle('selected',x===b));$('#save-mood').disabled=false;
  }));
  $('#save-mood').addEventListener('click',()=>{
    if(!selectedMood)return;data.moods.push({mood:selectedMood,date:new Date().toISOString(),note:$('#mood-note').value.trim()});save();selectedMood=null;$('#mood-note').value='';$$('.mood-option').forEach(x=>x.classList.remove('selected'));$('#save-mood').disabled=true;notice('Check-in saved on this device.');
  });
  $('#memory-toggle').addEventListener('change',e=>{data.memory=e.target.checked;save();notice(data.memory?'Personal memory turned on.':'Personal memory turned off.');});
  $('#delete-data').addEventListener('click',()=>{
    if(!confirm('Delete all PsycheAI check-ins and conversation history stored in this browser? This cannot be undone.'))return;
    data={...initial};localStorage.removeItem(KEY);refresh();$('#messages').innerHTML='';notice('Your local demo data was deleted.');
  });

  const welcome={role:'assistant',text:'Hi. I’m glad you made a little space for yourself. What feels most present for you right now?',time:new Date().toISOString()};
  function renderMessages(){
    const el=$('#messages');if(!el)return;const msgs=data.messages.length?data.messages:[welcome];
    el.innerHTML=msgs.map(m=>`<div class="message-row ${m.role==='user'?'user':''}">${m.role==='assistant'?'<span class="bubble-avatar">p</span>':''}<div><div class="bubble">${esc(m.text).replace(/\n/g,'<br>')}</div><div class="bubble-time">${new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date(m.time))}</div></div></div>`).join('');el.scrollTop=el.scrollHeight;
  }
  function crisisSignal(text){
    const s=text.toLowerCase();
    const patterns=[/\b(kill myself|end my life|take my own life|suicid\w*|self[- ]?harm|hurt myself|cut myself|overdose|want to die|don't want to live|dont want to live|no reason to live|ending it all)\b/,/\b(i am|i'm|im|i feel|i want to|going to)\b.{0,35}\b(hurt myself|kill myself|end it|die|overdose)\b/];
    return patterns.some(p=>p.test(s));
  }
  function responseFor(text){
    const s=text.toLowerCase();let body='Thank you for sharing that with me. It can take a lot to put a feeling into words. Would it help to gently name what feels hardest about this moment?';let technique='Notice · Name · Need';
    if(/anx|worr|panic|overwhelm|stress|tense|nervous/.test(s)){body='That sounds like a lot to carry at once. If it feels okay, pause and notice one thing you can see, one thing you can feel beneath your hands, and one sound around you. You don’t have to make the feeling disappear.';technique='Grounding · Mindfulness';}
    else if(/sad|lonely|low|tired|empty|down|hopeless/.test(s)){body='I’m sorry this feels heavy. You don’t need to solve it all at once. Is there one small thing that might make the next few minutes a little gentler—water, a bit of fresh air, or reaching out to someone you trust?';technique='Small steps · Behavioral activation';}
    else if(/angry|frustrat|conflict|argument|upset/.test(s)){body='It makes sense that this could stir up a lot. If you can, give yourself a little space before deciding what to do. What do you most need right now: to feel heard, to set a boundary, or simply to let the feeling settle?';technique='Pause · Distress tolerance';}
    else if(/should|failure|can't|cannot|always|never|stupid|worthless/.test(s)){body='That sounds like a painful thought to sit with. A thought can feel very convincing and still be only one part of the picture. What might you say to someone you care about if they were having this thought?';technique='Gentle reframe · CBT';}
    if(data.memory&&data.moods.length){const last=data.moods.at(-1);body+=` You’ve also been checking in with yourself (${moods[last.mood]?.label.toLowerCase()||'recently'}); we can take this at your pace.`;}
    body+=`\n\nA gentle idea: ${technique}. This is a general reflection tool, not clinical advice.`;
    return body;
  }
  function addMessage(role,text){data.messages.push({role,text,time:new Date().toISOString()});save();renderMessages();}
  const crisisModal=$('#modal-backdrop');
  function openCrisis(){crisisModal.hidden=false;$('#modal-close').focus();}
  function closeCrisis(){crisisModal.hidden=true;$('#chat-input').focus();}
  $('#modal-close').addEventListener('click',closeCrisis);crisisModal.addEventListener('click',e=>{if(e.target===crisisModal)closeCrisis();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!crisisModal.hidden)closeCrisis();});
  $('#trusted-person').addEventListener('click',()=>{closeCrisis();$('#chat-input').value='';notice('If you can, contact someone you trust directly. No message was sent.');});
  function sendText(value){
    const text=value.trim();if(!text)return;$('#chat-input').value='';
    if(crisisSignal(text)){addMessage('user',text);openCrisis();return;}
    addMessage('user',text);const submit=$('.send-button');submit.disabled=true;submit.textContent='…';
    setTimeout(()=>{addMessage('assistant',responseFor(text));submit.disabled=false;submit.textContent='↑';},650);
  }
  $('#chat-form').addEventListener('submit',e=>{e.preventDefault();sendText($('#chat-input').value);});
  $('#chat-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#chat-form').requestSubmit();}});
  $$('.suggestion-chip').forEach(b=>b.addEventListener('click',()=>sendText(b.textContent)));
  $('#new-chat').addEventListener('click',()=>{data.messages=[];save();renderMessages();notice('A fresh conversation is ready.');});
  let breathingTimer;
  $('#breathing-button').addEventListener('click',()=>{
    const v=$('#breath-visual'),label=$('#breath-label'),button=$('#breathing-button');
    if(v.classList.contains('running')){v.classList.remove('running');clearTimeout(breathingTimer);label.textContent='ready when you are';button.innerHTML='Begin a minute <span>→</span>';return;}
    v.classList.add('running');label.textContent='breathe at your own pace';button.textContent='Finish when ready';breathingTimer=setTimeout(()=>{v.classList.remove('running');label.textContent='well done for pausing';button.innerHTML='Begin a minute <span>→</span>';},60000);
  });
  initDate();refresh();renderMessages();
})();

