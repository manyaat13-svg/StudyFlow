(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const toDateKey = (d) => {
    const x = new Date(d);
    x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
    return x.toISOString().slice(0, 10);
  };

  let today = new Date(), todayKey = toDateKey(today);
  const palette = { lavender:'#dcd3ff', pink:'#ffd9e8', yellow:'#fff0b8', mint:'#cff2df', blue:'#cfe7ff', peach:'#ffdcc8' };
  const starterSubjects = [{id:'math',name:'Mathematics',color:'lavender'},{id:'science',name:'Biology',color:'mint'},{id:'writing',name:'Creative writing',color:'pink'}];
  const readStoredData = (name, fallback) => {
    try {
      return JSON.parse(localStorage.getItem('studyflow-'+name)) ?? fallback;
    }
    catch {
      return fallback;
    }
  };

  const write = (name, value) => {
    try {
      localStorage.setItem('studyflow-'+name, JSON.stringify(value));
      return true;
    }
    catch {
      return false;
    }
  };

  let subjects = readStoredData('subjects', starterSubjects), tasks = readStoredData('tasks', [
    {id:'task-a',title:'Review notes from yesterday',subject:'math',priority:'normal',due:todayKey,done:false},
    {id:'task-b',title:'Read the next biology chapter',subject:'science',priority:'important',due:todayKey,done:false},
    {id:'task-c',title:'Write a few lines in my journal',subject:'writing',priority:'gentle',due:todayKey,done:true,completedAt:todayKey}
  ]), sessions = readStoredData('sessions', []);
  let profile = readStoredData('profile', null), chosenAvatar = profile?.avatar || '✿';
  if(!profile||typeof profile.name!=='string'||!profile.name.trim())profile=null;
  if(profile&&!profile.id) {
    profile.id=globalThis.crypto?.randomUUID?.()||`profile-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    write('profile',profile)
  }
  if(profile&&!readStoredData(`spotify-playlist-${profile.id}`,null)) {
    const legacyPlaylist=readStoredData('spotify-link','');
    if(legacyPlaylist)write(`spotify-playlist-${profile.id}`,legacyPlaylist)
  }
  let taskFilter = 'all', selectedDate = todayKey, calendarDate = new Date(today.getFullYear(), today.getMonth(), 1), period = 'week';
  let timerMode = 'focus', secondsLeft = 25 * 60, timerHandle = null, editingId = null, subjectColor = 'lavender', toastHandle;
  let focusSeconds = 0, activeFocusSeconds = 0, audioContext = null, musicNodes = [], musicTimers = [];
  const saveAppData = () => {
    write('tasks',tasks);
    write('subjects',subjects);
    write('sessions',sessions);
  };

  const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const findSubject = (id) => subjects.find(s => s.id === id);
  function toast(message) {
    const el=$('#toast');
    if(!el)return;
    el.textContent=message;
    el.classList.add('show');
    clearTimeout(toastHandle);
    toastHandle=setTimeout(()=>el.classList.remove('show'),2300);
  }

  function renderEmptyState(title, message) {
    return `<div class="empty-state"><span>✧</span><strong>${title}</strong><p>${message}</p></div>`;
  }

  function renderTaskHtml(t) {
    const s=findSubject(t.subject), date=t.due===todayKey?'Today':t.due?new Date(t.due+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):'No date';
    const priorityLabels={gentle:'Gentle',normal:'Just right',important:'Important'}, priority=priorityLabels[t.priority]?t.priority:'normal';
    return `<div class="task-row ${t.done?'done':''}" data-task-row="${escapeHtml(t.id)}"><input class="task-check" type="checkbox" data-toggle-task="${escapeHtml(t.id)}" ${t.done?'checked':''} aria-label="Mark ${escapeHtml(t.title)} complete"><span class="task-title">${escapeHtml(t.title)}</span><span class="priority-badge priority-${priority}" aria-label="Priority: ${priorityLabels[priority]}">${priorityLabels[priority]}</span><span class="task-meta">${date}${s?`<span class="subject-chip chip-${escapeHtml(s.color)}">${escapeHtml(s.name)}</span>`:''}</span><span class="task-actions"><button type="button" data-edit-task="${escapeHtml(t.id)}" aria-label="Edit task">✎</button><button type="button" data-delete-task="${escapeHtml(t.id)}" aria-label="Delete task">×</button></span></div>`;
  }

  function renderApp() {
    saveAppData();
    const done=tasks.filter(t=>t.done).length, pending=tasks.length-done, pct=tasks.length?Math.round(done/tasks.length*100):0;
    $('#total-stat').textContent=tasks.length;
    $('#done-stat').textContent=done;
    $('#pending-stat').textContent=pending;
    $('#nav-pending').textContent=pending;
    $('#progress-fraction').innerHTML=`${done} <small>/ ${tasks.length}</small>`;
    $('#completion-percent').textContent=pct+'%';
    $('#dashboard-ring').style.background=`conic-gradient(#9c86cf ${pct}%,#eeeaf4 ${pct}%)`;
    $('#dashboard-ring').setAttribute('aria-label',`${pct}% of tasks completed`);
    const todayTasks=tasks.filter(t=>t.due===todayKey||!t.due).slice(0,5);
    $('#today-task-list').innerHTML=todayTasks.length?todayTasks.map(renderTaskHtml).join(''):renderEmptyState('A clear little space','Add a task to get started.');
    const visible=tasks.filter(t=>taskFilter==='all'||(taskFilter==='today'&&t.due===todayKey)||(taskFilter==='upcoming'&&!t.done&&t.due>todayKey)||(taskFilter==='completed'&&t.done));
    $('#all-task-list').innerHTML=visible.length?visible.map(renderTaskHtml).join(''):renderEmptyState('Nothing on this page','Enjoy the breathing room, or add a task.');
    $('#task-count-label').textContent=`${visible.length} task${visible.length===1?'':'s'}`;
    renderSubjects();
    renderCalendar();
    renderCharts();
    renderSessionHistory();
    fillSubjectOptions();
  }

  function renderProfile() {
    if(!profile)return;
    $('#profile-name').textContent=profile.name;
    $('#profile-avatar').textContent=profile.avatar;
    $('#profile-open').setAttribute('aria-label',`Open ${profile.name}'s profile settings`);
    $('#greeting-name').textContent=profile.name;
    $('#space-owner').textContent=`${profile.name}'s space`;
    $$('[data-personal-heading]').forEach(el=> {
      el.textContent=`${profile.name}'s ${el.dataset.personalHeading}`
    });
    const titles={subjects:'subjects',calendar:'study calendar',focus:'focus room',progress:'progress'};
    Object.entries(titles).forEach(([view,title])=> {
      const h=$(`#view-${view} h1`);
      if(h) {
        const first=h.firstChild;
        if(first?.nodeType===Node.TEXT_NODE)first.textContent=`${profile.name}'s ${title} `;
        else if(first?.nodeType===Node.ELEMENT_NODE)first.textContent=`${profile.name}'s ${title}`
      }
    });
  }

  function openProfile() {
    chosenAvatar=profile?.avatar||'✿';
    $('#profile-name-input').value=profile?.name||'';
    $$('.avatar-choice').forEach(b=> {
      const selected=b.textContent===chosenAvatar;
      b.classList.toggle('selected',selected);
      b.setAttribute('aria-pressed',String(selected))
    });
    $('#profile-modal').hidden=false;
    setTimeout(()=>$('#profile-name-input').focus(),40)
  }

  function renderSubjects() {
    $('#subject-summary-count').textContent=`${subjects.length} subject${subjects.length===1?'':'s'}`;
    $('#subject-grid').innerHTML=subjects.map(subject=> {
      const subjectTasks=tasks.filter(task=>task.subject===subject.id);
      const completedTasks=subjectTasks.filter(task=>task.done).length;
      const completionPercent=subjectTasks.length?Math.round(completedTasks/subjectTasks.length*100):0;
      return `<article class="card subject-card"><div class="subject-top"><span class="subject-color-icon" style="background:${palette[subject.color]||palette.lavender}">✿</span><button class="subject-delete" type="button" data-delete-subject="${escapeHtml(subject.id)}" aria-label="Delete ${escapeHtml(subject.name)}">×</button></div><h3>${escapeHtml(subject.name)}</h3><p>${subjectTasks.length} task${subjectTasks.length===1?'':'s'} · ${completedTasks} complete</p><div class="subject-progress"><span style="width:${completionPercent}%;background:${palette[subject.color]||palette.lavender}"></span></div><div class="subject-card-footer"><span>Progress</span><b>${completionPercent}%</b></div></article>`
    }).join('')||renderEmptyState('Your next chapter starts here','Add a subject to organize your learning.');
  }

  function renderCalendar() {
    const year=calendarDate.getFullYear(),month=calendarDate.getMonth(),first=new Date(year,month,1),start=new Date(year,month,1-first.getDay());
    $('#calendar-month-label').textContent=calendarDate.toLocaleDateString(undefined,{month:'long',year:'numeric'});
    let html=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<div class="calendar-weekday">${x}</div>`).join('');
    for(let dayIndex=0;dayIndex<42;dayIndex++) {
      const date=new Date(start);
      date.setDate(start.getDate()+dayIndex);
      const dateKey=toDateKey(date),taskCount=tasks.filter(task=>task.due===dateKey).length;
      html+=`<button type="button" class="calendar-cell ${date.getMonth()!==month?'other-month':''} ${dateKey===todayKey?'today':''} ${dateKey===selectedDate?'selected':''}" data-calendar-date="${dateKey}" aria-label="${date.toLocaleDateString()}${taskCount?`, ${taskCount} tasks`:''}">${date.getDate()}${taskCount?`<span class="calendar-markers">${'<i></i>'.repeat(Math.min(taskCount,3))}</span>`:''}</button>`;
    }
    $('#calendar-grid').innerHTML=html;
    $('#agenda-title').textContent=new Date(selectedDate+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
    const selectedDayTasks=tasks.filter(task=>task.due===selectedDate);
    $('#agenda-list').innerHTML=selectedDayTasks.length?selectedDayTasks.map(task=>`<div class="agenda-item">${task.done?'✓':'○'} ${escapeHtml(task.title)}</div>`).join(''):renderEmptyState('A little open space','Nothing planned for this day yet.');
  }

  function renderBars(container, days, large=false) {
    container.innerHTML=days.map(dateKey=> {
      const studyHours=sessions.filter(session=>session.date===dateKey).reduce((total,session)=>total+(session.seconds||1500),0)/3600;
      const completedTasks=tasks.filter(task=>task.done&&(task.completedAt||task.due)===dateKey).length;
      return `<div class="chart-day"><div class="chart-bars"><i class="chart-bar" style="height:${Math.max(studyHours*(large?60:38),3)}px"></i><i class="chart-bar tasks-bar" style="height:${Math.max(completedTasks*(large?24:16),3)}px"></i></div><small>${new Date(dateKey+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})}</small></div>`
    }).join('');
  }

  function renderCharts() {
    const week=Array.from({length:7},(_,i)=> {
      const d=new Date(today);
      d.setDate(d.getDate()-6+i);
      return toDateKey(d)
    }),
    weekSessions=sessions.filter(s=>week.includes(s.date)).reduce((sum,s)=>sum+(s.seconds||1500),0)/3600;
    $('#week-hours').textContent=weekSessions.toFixed(1)+'h';
    $('#week-done').textContent=tasks.filter(t=>t.done&&week.includes(t.completedAt||t.due)).length;
    renderBars($('#week-chart'),week);
    const n=period==='week'?7:30,days=Array.from({length:n},(_,i)=> {
      const d=new Date(today);
      d.setDate(d.getDate()-n+1+i);
      return toDateKey(d)
    }),
    hours=sessions.filter(s=>days.includes(s.date)).reduce((sum,s)=>sum+(s.seconds||1500),0)/3600;
    $('#progress-hours').textContent=hours.toFixed(1)+'h';
    $('#progress-tasks').textContent=tasks.filter(t=>t.done&&days.includes(t.completedAt||t.due)).length;
    $('#progress-average').textContent=(hours/n).toFixed(1)+'h';
    $('#progress-chart-title').textContent=period==='week'?'A week of showing up':'A month of showing up';
    $('#progress-chart-range').textContent=period==='week'?'LAST 7 DAYS':'LAST 30 DAYS';
    const chartDays=period==='week'?days:days.filter((_,i)=>i%3===0||i===days.length-1);
    renderBars($('#progress-chart'),chartDays,true);
  }

  function renderSessionHistory() {
    $('#session-count').textContent=sessions.length;
    $('#session-dots').querySelectorAll('span').forEach((dot,index)=>dot.classList.toggle('filled',index<sessions.length%5));
    $('#session-history').innerHTML=sessions.slice().reverse().slice(0,7).map(session=>`<div class="session-history-row"><span>✦ Focus session · ${new Date(session.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span><span>${Math.round((session.seconds||1500)/60)} min</span></div>`).join('')||renderEmptyState('Your first session is waiting','A focused little moment goes a long way.');
  }

  function fillSubjectOptions(selected='') {
    $('#task-subject').innerHTML='<option value="">No subject</option>'+subjects.map(s=>`<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    $('#task-subject').value=selected;
  }

  function openTask(id=null,date=null) {
    editingId=id;
    const t=tasks.find(x=>x.id===id);
    $('#task-modal-title').innerHTML=`${t?'Edit your task':'Add a task'} <span>✦</span>`;
    $('#task-title').value=t?.title||'';
    fillSubjectOptions(t?.subject||'');
    $('#task-priority').value=t?.priority||'normal';
    $('#task-due').value=t?.due||date||'';
    $('#task-modal').hidden=false;
    setTimeout(()=>$('#task-title').focus(),40);
  }

  function closeModals() {
    $$('.modal-backdrop').forEach(m=>m.hidden=true);
  }

  function navigate(view) {
    const target=$(`#view-${view}`);
    if(!target)return;
    $$('.view').forEach(v=>v.classList.toggle('active',v===target));
    $$('.nav-link').forEach(a=>a.classList.toggle('active',a.dataset.view===view));
    $('#page-crumb').textContent=target.dataset.title;
    $('#page-crumb').setAttribute('aria-current','page');
    location.hash=view;
    $('#sidebar').classList.remove('open');
    $('#menu-toggle').setAttribute('aria-expanded','false');
    $('#menu-toggle').setAttribute('aria-label','Open navigation');
    window.scrollTo({top:0,behavior:'smooth'});
  }

  function selectedDuration() {
    return Math.max(1,(Number($('#timer-hours').value)||0)*3600+(Number($('#timer-minutes').value)||0)*60+(Number($('#timer-seconds').value)||0))
  }

  function updateTimerUI() {
    const hours=String(Math.floor(secondsLeft/3600)).padStart(2,'0'),mins=String(Math.floor(secondsLeft%3600/60)).padStart(2,'0'),secs=String(secondsLeft%60).padStart(2,'0');
    $('#timer-display').textContent=`${hours}:${mins}:${secs}`;
    const total=timerMode==='focus'?selectedDuration():600;
    $('#timer-progress').style.strokeDashoffset=String(647*(1-secondsLeft/total));
    $('#timer-status').textContent=timerHandle?'you’re doing beautifully':timerMode==='break'?'rest and reset':'ready when you are';
    $('#timer-start').innerHTML=timerHandle?'Pause for a moment <span>Ⅱ</span>':'Begin focus <span>→</span>';
    document.title=`${hours}:${mins}:${secs} · StudyFlow`;
  }

  function setTimerMode(next) {
    timerMode=next;
    clearInterval(timerHandle);
    timerHandle=null;
    secondsLeft=next==='focus'?selectedDuration():600;
    $$('.focus-mode').forEach(b=>b.classList.toggle('selected',b.dataset.mode===next));
    updateTimerUI();
  }

  function stopMusic() {
    musicTimers.forEach(clearTimeout);
    musicTimers=[];
    musicNodes.forEach(n=> {
      try {
        n.stop()
      }
      catch {
      }
    });
    musicNodes=[]
  }

  function startMusic() {
    stopMusic();
    if(!$('#music-enabled').checked)return;
    if($('#music-track').value==='spotify')return;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    audioContext ||= new Audio();
    audioContext.resume();
    const track=$('#music-track').value;
    const ctx=audioContext;
    const playTone=(freq,duration=.35,volume=.025,type='sine',endFreq=freq)=> {
      const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
      osc.type=type;
      osc.frequency.setValueAtTime(freq,now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(35,endFreq),now+duration);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(volume,now+.025);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now); osc.stop(now+duration+.03);
    };
    const playNoise=(duration,volume,lowpass,highpass=0)=> {
      const size=Math.ceil(ctx.sampleRate*duration),buffer=ctx.createBuffer(1,size,ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<size;i++)data[i]=Math.random()*2-1;
      const source=ctx.createBufferSource(),low=ctx.createBiquadFilter(),gain=ctx.createGain();
      source.buffer=buffer; low.type='lowpass'; low.frequency.value=lowpass;
      let output=low;
      if(highpass){const high=ctx.createBiquadFilter();high.type='highpass';high.frequency.value=highpass;low.connect(high);output=high}
      const now=ctx.currentTime;gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(volume,now+duration*.35);gain.gain.linearRampToValueAtTime(.0001,now+duration);
      source.connect(low);output.connect(gain).connect(ctx.destination);source.start();source.stop(now+duration+.02);
    };
    const chirp=()=> {
      const base=950+Math.random()*1250, count=2+Math.floor(Math.random()*3);
      for(let i=0;i<count;i++)musicTimers.push(setTimeout(()=>playTone(base+Math.random()*350,.09+Math.random()*.09,.012,'sine',base*.72),i*(110+Math.random()*70)));
    };
    const piano=()=> {
      const notes=[261.63,293.66,329.63,392,440,523.25,587.33],root=notes[Math.floor(Math.random()*notes.length)];
      playTone(root,1.5+Math.random()*1.3,.018);
      if(Math.random()>.35)musicTimers.push(setTimeout(()=>playTone(root*1.25,1.1,.009),180+Math.random()*500));
    };
    const schedule=()=> {
      if(!timerHandle||!$('#music-enabled').checked)return;
      if(track==='rain')playNoise(2+Math.random()*3,.055,500+Math.random()*900,120);
      if(track==='piano')piano();
      if(track==='forest'||track==='meadow'){
        if(Math.random()<(track==='forest'?.62:.82))chirp();
        if(Math.random()<(track==='meadow'?.48:.28))playNoise(2+Math.random()*3,.012,650,180);
      }
      if(track==='beach'){
        playNoise(4+Math.random()*4,.055,850,90);
        if(Math.random()>.5)musicTimers.push(setTimeout(()=>playNoise(2,.018,1600,450),900+Math.random()*1100));
      }
      musicTimers.push(setTimeout(schedule,track==='piano'?1100+Math.random()*1800:track==='beach'?3300+Math.random()*2600:800+Math.random()*1800));
    };
    // Start after the timer click handler has marked the session active.
    musicTimers.push(setTimeout(schedule,0));
  }

  function logFocusSession(seconds) {
    sessions.push({date:todayKey,seconds});
    saveAppData();
    renderSessionHistory();
    renderCharts()
  }

  function showStudyCelebration() {
    const name=profile?.name?.trim();
    $('#study-celebration-title').textContent=name?`Congratulations, ${name}!`:'Congratulations!';
    $('#study-celebration-message').textContent='You completed the study session. Every focused minute counts—well done!';
    $('#spaghetti-rain').innerHTML=Array.from({length:36},(_,i)=>`<i style="--x:${(i*37+11)%100}%;--delay:${-(i%9)*.45}s;--duration:${5+i%5}s;--angle:${i*29%360}deg;--length:${28+i%7*6}px"></i>`).join('');
    $('#study-celebration').hidden=false;
    $('#study-celebration-close').focus()
  }

  function dismissStudyCelebration() {
    if($('#study-celebration').hidden)return;
    $('#study-celebration').hidden=true;
    $('#timer-start').focus()
  }

  function finishTimer() {
    clearInterval(timerHandle);
    timerHandle=null;
    stopMusic();
    if(timerMode==='focus') {
      logFocusSession(activeFocusSeconds);
      activeFocusSeconds=0;
      if(focusSeconds>=3600) {
        focusSeconds-=3600;
        timerMode='break';
        secondsLeft=600
      } else
       {
        timerMode='focus';
        secondsLeft=selectedDuration()
      }
      showStudyCelebration()
    } else {
      timerMode='focus';
      secondsLeft=selectedDuration();
      toast('Break complete — ready when you are ✨')
    }
    $$('.focus-mode').forEach(b=>b.classList.toggle('selected',b.dataset.mode===timerMode));
    updateTimerUI()
  }

  function refreshLocalDate() {
    const now=new Date(),nextKey=toDateKey(now);
    $('#top-date').textContent=`${now.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})} · ${now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}`;
    if(nextKey!==todayKey) {
      today=now;
      todayKey=nextKey;
      selectedDate=nextKey;
      calendarDate=new Date(now.getFullYear(),now.getMonth(),1);
      renderApp()
    }
    $('#welcome-date').textContent=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
    $('#greeting-time').textContent=now.getHours()<12?'morning':now.getHours()<17?'afternoon':'evening'
  }

  refreshLocalDate();
  setInterval(refreshLocalDate,30000);
  const thoughts=['A little progress each day adds up to lovely things.','You are allowed to learn at your own pace.','Small steps still move you forward.','Make today a little kinder to your future self.'];
  $('#motivation').textContent=thoughts[today.getDate()%thoughts.length];
  $('#quote-text').textContent=['You don’t have to see the whole staircase, just take the first step.','You are doing better than you think.','Little by little, a little becomes a lot.'][today.getDate()%3];
  $$('.nav-link').forEach(a=>a.addEventListener('click',e=> {
    e.preventDefault();
    navigate(a.dataset.view)
  }));

  $$('[data-go]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.go)));
  const initial=location.hash.slice(1);
  if($(`#view-${initial}`))navigate(initial);
  window.addEventListener('hashchange',()=> {
    const view=location.hash.slice(1);
    if($(`#view-${view}`))navigate(view)
  });

  $('#menu-toggle').addEventListener('click',()=> {
    const open=$('#sidebar').classList.toggle('open');
    $('#menu-toggle').setAttribute('aria-expanded',String(open));
    $('#menu-toggle').setAttribute('aria-label',open?'Close navigation':'Open navigation')
  });

  document.addEventListener('click',e=> {
    if(!$('#sidebar').classList.contains('open')||e.target.closest('#sidebar')||e.target.closest('#menu-toggle'))return;
    $('#sidebar').classList.remove('open');
    $('#menu-toggle').setAttribute('aria-expanded','false');
    $('#menu-toggle').setAttribute('aria-label','Open navigation')
  });

  ['#quick-add','#add-task-inline','[data-add-task]','#agenda-add'].forEach(sel=>$(sel)?.addEventListener('click',()=>openTask(null,sel==='#agenda-add'?selectedDate:null)));
  $('#profile-open').addEventListener('click',openProfile);
  $('#profile-close').addEventListener('click',()=> {
    if(profile)$('#profile-modal').hidden=true
  });

  $('#avatar-picker').addEventListener('click',e=> {
    const b=e.target.closest('.avatar-choice');
    if(!b)return;
    chosenAvatar=b.textContent;
    $$('.avatar-choice').forEach(x=> {
      const selected=x===b;
      x.classList.toggle('selected',selected);
      x.setAttribute('aria-pressed',String(selected))
    })
  });

  $('#profile-form').addEventListener('submit',e=> {
    e.preventDefault();
    const name=$('#profile-name-input').value.trim();
    if(!name)return;
    profile={...(profile||{}),id:profile?.id||(globalThis.crypto?.randomUUID?.()||`profile-${Date.now()}-${Math.random().toString(36).slice(2)}`),name,avatar:chosenAvatar};
    write('profile',profile);
    renderProfile();
    renderMusicPlaylist();
    $('#profile-modal').hidden=true;
    toast('Your profile is ready ✨')
  });

  renderProfile();
  if(!profile) {
    $('#profile-modal-title').innerHTML='Create your profile <span>✿</span>';
    $('#profile-close').hidden=true;
    openProfile()
  }

  $$('[data-close-modal]').forEach(b=>b.addEventListener('click',closeModals));
  $$('.modal-backdrop').forEach(m=>m.addEventListener('click',e=> {
    if(e.target===m)closeModals()
  }));

  document.addEventListener('keydown',e=> {
    if(e.key==='Escape') {
      dismissStudyCelebration();
      closeModals();
      $('#sidebar').classList.remove('open');
      $('#menu-toggle').setAttribute('aria-expanded','false');
      $('#menu-toggle').setAttribute('aria-label','Open navigation')
    }
  });

  $('#task-form').addEventListener('submit',e=> {
    e.preventDefault();
    const data=new FormData(e.currentTarget),title=String(data.get('title')).trim();
    if(!title)return;
    const item={id:editingId||`t-${Date.now()}`,title,subject:String(data.get('subject')),priority:String(data.get('priority')),due:String(data.get('due')),done:editingId?!!tasks.find(t=>t.id===editingId)?.done:false};
    if(editingId)tasks=tasks.map(t=>t.id===editingId?{...t,...item}:t);
    else tasks.unshift(item);
    closeModals();
    e.currentTarget.reset();
    editingId=null;
    renderApp();
    toast('Your task is tucked into the plan ✦')
  });

  $('#add-subject').addEventListener('click',()=> {
    $('#subject-modal').hidden=false;
    $('#subject-name').value='';
    setTimeout(()=>$('#subject-name').focus(),40)
  });

  $('#color-picker').addEventListener('click',e=> {
    const b=e.target.closest('[data-color]');
    if(!b)return;
    subjectColor=b.dataset.color;
    $$('.color-choice').forEach(x=>x.classList.toggle('selected',x===b))
  });

  $('#subject-form').addEventListener('submit',e=> {
    e.preventDefault();
    const name=$('#subject-name').value.trim();
    if(!name)return;
    if(subjects.some(s=>s.name.toLowerCase()===name.toLowerCase())) {
      toast('That subject is already here');
      return
    }
    subjects.push({id:`s-${Date.now()}`,name,color:subjectColor});
    closeModals();
    renderApp();
    toast('A new subject is ready to grow ✿')
  });

  $('#task-filters').addEventListener('click',e=> {
    const b=e.target.closest('[data-filter]');
    if(!b)return;
    taskFilter=b.dataset.filter;
    $$('.filter-tab').forEach(x=> {
      const selected=x===b;
      x.classList.toggle('selected',selected);
      x.setAttribute('aria-pressed',String(selected))
    });
    renderApp()
  });

  document.addEventListener('click',e=> {
    const edit=e.target.closest('[data-edit-task]'),del=e.target.closest('[data-delete-task]'),removeSubject=e.target.closest('[data-delete-subject]'),date=e.target.closest('[data-calendar-date]');
    if(edit)openTask(edit.dataset.editTask);
    if(del) {
      tasks=tasks.filter(t=>t.id!==del.dataset.deleteTask);
      renderApp();
      toast('Task removed from your list')
    }
    if(removeSubject) {
      const id=removeSubject.dataset.deleteSubject;
      subjects=subjects.filter(s=>s.id!==id);
      tasks=tasks.map(t=>t.subject===id?{...t,subject:''}:t);
      renderApp();
      toast('Subject removed')
    }
    if(date) {
      selectedDate=date.dataset.calendarDate;
      renderCalendar()
    }
  });

  document.addEventListener('change',e=> {
    const cb=e.target.closest('[data-toggle-task]');
    if(!cb)return;
    const t=tasks.find(x=>x.id===cb.dataset.toggleTask);
    if(!t)return;
    t.done=cb.checked;
    if(t.done)t.completedAt=todayKey;
    else delete t.completedAt;
    renderApp();
    if(t.done)toast('Lovely work — one little win ✨')
  });

  $('#cal-prev').addEventListener('click',()=> {
    calendarDate.setMonth(calendarDate.getMonth()-1);
    renderCalendar()
  });

  $('#cal-next').addEventListener('click',()=> {
    calendarDate.setMonth(calendarDate.getMonth()+1);
    renderCalendar()
  });

  $('#cal-today').addEventListener('click',()=> {
    calendarDate=new Date(today.getFullYear(),today.getMonth(),1);
    selectedDate=todayKey;
    renderCalendar()
  });

  $('#period-switch').addEventListener('click',e=> {
    const b=e.target.closest('[data-period]');
    if(!b)return;
    period=b.dataset.period;
    $$('[data-period]').forEach(x=>x.classList.toggle('selected',x===b));
    renderCharts()
  });

  $$('.focus-mode').forEach(b=>b.addEventListener('click',()=> {
    if(timerHandle)return;
    setTimerMode(b.dataset.mode)
  }));

  ['#timer-hours','#timer-minutes','#timer-seconds'].forEach(sel=>$(sel).addEventListener('change',e=> {
    const max=sel==='#timer-hours'?23:59;
    e.target.value=Math.min(max,Math.max(0,Number(e.target.value)||0));
    if(timerMode==='focus'&&!timerHandle) {
      secondsLeft=selectedDuration();
      updateTimerUI()
    }
  }));

  $('#music-enabled').addEventListener('change',()=> {
    $('#music-track').disabled=!$('#music-enabled').checked;
    if(timerHandle)startMusic();
    else if(!$('#music-enabled').checked)stopMusic();
    else toast('Music will start with your focus timer ♫')
  });

  $('#music-track').addEventListener('change',()=> {
    stopMusic();
    if(timerHandle)startMusic()
  });

  function spotifyPlaylistDetails(value) {
    let url;
    try { url=new URL(value) } catch { return null }
    if(!['open.spotify.com','www.open.spotify.com'].includes(url.hostname.toLowerCase()))return null;
    const match=url.pathname.match(/^\/playlist\/([A-Za-z0-9]+)\/?$/);
    return match?{id:match[1],url:`https://open.spotify.com/playlist/${match[1]}`}:null
  }
  const playlistStorageKey=()=>profile?`spotify-playlist-${profile.id}`:null;
  function renderMusicPlaylist() {
    const key=playlistStorageKey();
    const saved=key?readStoredData(key,''):'';
    const details=spotifyPlaylistDetails(saved);
    $('#music-playlist-preview').hidden=!details;
    if(details) {
      $('#music-playlist-embed').src=`https://open.spotify.com/embed/playlist/${details.id}?utm_source=generator`;
      $('#music-preview-link').href=details.url;
      $('#music-preview-title').textContent='Your Spotify playlist';
      $('#music-playlist-url').value=details.url
    } else {
      $('#music-playlist-embed').removeAttribute('src');
      $('#music-playlist-url').value=''
    }
  }
  $('#music-playlist-form').addEventListener('submit',e=> {
    e.preventDefault();
    const details=spotifyPlaylistDetails($('#music-playlist-url').value.trim());
    if(!details) {
      $('#music-playlist-hint').textContent='Paste a valid Spotify playlist link to save it.';
      return
    }
    if(!profile) {
      $('#music-playlist-hint').textContent='Create your StudyFlow profile first to save a personal playlist.';
      openProfile();
      return
    }
    if(!write(playlistStorageKey(),details.url)) {
      $('#music-playlist-hint').textContent='This playlist could not be saved in this browser.';
      return
    }
    renderMusicPlaylist();
    $('#music-playlist-hint').textContent='Playlist saved to this StudyFlow profile. Press play in Spotify when you’re ready.';
    toast('Your playlist is saved ♫')
  });
  $('#music-remove').addEventListener('click',()=> {
    const key=playlistStorageKey();
    if(key)localStorage.removeItem(`studyflow-${key}`);
    renderMusicPlaylist();
    $('#music-playlist-hint').textContent='Playlist removed from this profile.'
  });
  renderMusicPlaylist();

  $('#timer-start').addEventListener('click',()=> {
    if(timerHandle) {
      clearInterval(timerHandle);
      timerHandle=null;
      stopMusic();
      updateTimerUI();
      return
    }
    if(timerMode==='focus'&&secondsLeft===selectedDuration())activeFocusSeconds=0;
    startMusic();
    timerHandle=setInterval(()=> {
      secondsLeft--;
      if(timerMode==='focus') {
        focusSeconds++;
        activeFocusSeconds++;
        if(focusSeconds>=3600) {
          logFocusSession(activeFocusSeconds);
          activeFocusSeconds=0;
          focusSeconds=0;
          timerMode='break';
          secondsLeft=600;
          clearInterval(timerHandle);
          timerHandle=null;
          stopMusic();
          $$('.focus-mode').forEach(b=>b.classList.toggle('selected',b.dataset.mode==='break'));
          showStudyCelebration()
        }
      }
      if(secondsLeft<=0)finishTimer();
      else updateTimerUI()
    },
    1000);
    updateTimerUI()
  });

  $('#timer-reset').addEventListener('click',()=> {
    clearInterval(timerHandle);
    timerHandle=null;
    stopMusic();
    if(timerMode==='focus')activeFocusSeconds=0;
    setTimerMode(timerMode)
  });

  $('#timer-skip').addEventListener('click',()=> {
    clearInterval(timerHandle);
    timerHandle=null;
    stopMusic();
    setTimerMode(timerMode==='focus'?'break':'focus')
  });

  $('#study-celebration-close').addEventListener('click',dismissStudyCelebration);
  document.addEventListener('visibilitychange',()=> {
    if(!document.hidden) {
      refreshLocalDate();
      if(timerHandle)updateTimerUI()
    }
  });

  window.addEventListener('focus',refreshLocalDate);
  renderApp();
  updateTimerUI();
})();
