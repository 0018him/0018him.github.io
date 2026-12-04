/* song-parts — 功能:儲存庫、播放清單、匯出匯入、表演模式、結算、複製、初始化 */
/* ================= song library ================= */
const songList=document.getElementById('songList');
let currentSongId=null;
function snapshot(){
  return JSON.parse(JSON.stringify({
    members:data.members, segments:data.segments, formations:data.formations,
    order:data.order, theme:{bg:data.theme.bg}
  }));
}
async function saveThemeImg(id){
  if(lib.globalTheme) return; // Keep each song's original background for restoring later.
  try{
    if(data.theme.img) await idb.put('bg-'+id, data.theme.img);
    else await idb.del('bg-'+id);
  }catch(e){}
}
document.getElementById('saveNewBtn').onclick=async ()=>{
  const id=Date.now();
  lib.songs.push({ id, name:`歌曲 ${lib.songs.length+1}`, snap:snapshot() });
  currentSongId=id;
  persistLib(); renderSongs(); renderPlaylist();
  await saveThemeImg(id);
  if(curBlob){ try{ await saveAudio(id, curBlob, curName); }catch(e){ alert(audioSaveErrorMsg(e)); } }
};
async function loadSong(id, autoplay){
  const s=lib.songs.find(x=>x.id===id); if(!s) return false;
  stopAllMarks(nowT());
  const loadId=clearMediaSource(); curBlob=null;
  const sn=normalizeData(JSON.parse(JSON.stringify(s.snap)));
  data.members=sn.members; data.segments=sn.segments; data.formations=sn.formations; data.order=sn.order;
  if(sn.theme && sn.theme.bg) data.theme.bg=sn.theme.bg;
  try{
    const bg=await idb.get('bg-'+id);
    data.theme.img=(typeof bg==='string')?bg:null;
  }catch(e){ data.theme.img=null; }
  if(lib.globalTheme){
    data.theme.bg=lib.globalTheme.bg;
    try{ data.theme.img=await idb.get('global-bg')||null; }
    catch(e){ data.theme.img=null; }
  }
  if(loadId!==mediaLoadId) return false;
  currentSongId=id;
  persist(); applyTheme(); renderAll();
  try{
    const blob=await loadAudio(id);
    if(loadId!==mediaLoadId) return false;
    if(blob){ setMediaBlob(blob, s.name+'(儲存庫音檔)', autoplay); return true; }
  }catch(e){}
  if(loadId!==mediaLoadId) return false;
  document.getElementById('fileHint').textContent=
    `已載入「${s.name}」的標註,但此歌曲沒有儲存音檔,請手動選擇音樂檔。`;
  return false;
}
function renderSongs(){
  songList.innerHTML = lib.songs.length? '' :
    '<div class="hint" style="margin:0">尚未有已儲存的歌曲。</div>';
  lib.songs.forEach((s,si)=>{
    const d=document.createElement('div');
    d.className='songrow';
    d.innerHTML=`
      <span class="songname">${esc(s.name)}</span>
      <button class="tbtn" data-f="load">載入</button>
      <button class="tbtn" data-f="save">覆蓋儲存</button>
      <button class="tbtn" data-f="ren">改名</button>
      <button class="tbtn" data-f="del">刪除</button>`;
    d.querySelector('[data-f=load]').onclick=()=>{
      if(!confirm(`載入「${s.name}」?目前未儲存的內容會被取代。`)) return;
      plPos=null; loadSong(s.id, false); renderPlaylist();
    };
    d.querySelector('[data-f=save]').onclick=async ()=>{
      if(!confirm(`用目前內容覆蓋「${s.name}」?`)) return;
      const oldBg=s.snap.theme?.bg;
      s.snap=snapshot();
      if(lib.globalTheme && oldBg) s.snap.theme.bg=oldBg;
      currentSongId=s.id; persistLib();
      await saveThemeImg(s.id);
      if(curBlob){ try{ await saveAudio(s.id, curBlob, curName); }catch(e){ alert(audioSaveErrorMsg(e)); } }
    };
    d.querySelector('[data-f=ren]').onclick=()=>{
      const nn=prompt('歌曲名稱:',s.name);
      if(nn&&nn.trim()){ s.name=nn.trim(); persistLib(); renderSongs(); renderPlaylist(); }
    };
    d.querySelector('[data-f=del]').onclick=()=>{
      if(!confirm(`刪除「${s.name}」?此操作無法還原。`)) return;
      lib.songs.splice(si,1);
      lib.playlist.ids=lib.playlist.ids.filter(x=>x!==s.id);
      if(currentSongId===s.id) currentSongId=null;
      persistLib(); renderSongs(); renderPlaylist();
      idb.del(s.id).catch(()=>{});
      idb.del('bg-'+s.id).catch(()=>{});
    };
    songList.appendChild(d);
  });
}

/* ================= playlist ================= */
const PL_MODES=[
  ['single-loop','單曲循環'],
  ['list-loop','列表循環'],
  ['single-stop','單曲播完停'],
  ['list-stop','列表播完停']
];
function playFromPlaylist(idx){
  plPos=idx;
  renderPlaylist();
  loadSong(lib.playlist.ids[idx], true);
}
function renderPlaylist(){
  const modesEl=document.getElementById('plModes');
  modesEl.innerHTML=PL_MODES.map(([v,label])=>
    `<button class="chip ${lib.playlist.mode===v?'sel':''}" data-v="${v}">${label}</button>`).join('');
  modesEl.querySelectorAll('.chip').forEach(c=> c.onclick=()=>{
    lib.playlist.mode=c.dataset.v; persistLib(); renderPlaylist();
  });

  const listEl=document.getElementById('plList');
  listEl.innerHTML='';
  if(!lib.songs.length){
    listEl.innerHTML='<div class="hint" style="margin:0">先在下方儲存庫保存歌曲,再在此加入清單。</div>';
    return;
  }
  /* 已加入的(按清單順序) */
  lib.playlist.ids.forEach((id,idx)=>{
    const s=lib.songs.find(x=>x.id===id); if(!s) return;
    const d=document.createElement('div');
    d.className='plrow';
    d.innerHTML=`
      <span class="plnum mono">${idx+1}.</span>
      <span class="plname">${esc(s.name)}${plPos===idx?' ▶':''}</span>
      <button class="tbtn" data-f="up">▲</button>
      <button class="tbtn" data-f="down">▼</button>
      <button class="tbtn" data-f="play">▶ 播放</button>
      <button class="tbtn" data-f="rm">移出</button>`;
    d.querySelector('[data-f=up]').onclick=()=>{
      if(idx===0) return;
      [lib.playlist.ids[idx-1],lib.playlist.ids[idx]]=[lib.playlist.ids[idx],lib.playlist.ids[idx-1]];
      persistLib(); renderPlaylist();
    };
    d.querySelector('[data-f=down]').onclick=()=>{
      if(idx===lib.playlist.ids.length-1) return;
      [lib.playlist.ids[idx+1],lib.playlist.ids[idx]]=[lib.playlist.ids[idx],lib.playlist.ids[idx+1]];
      persistLib(); renderPlaylist();
    };
    d.querySelector('[data-f=play]').onclick=()=>{
      if(!confirm(`播放「${s.name}」?目前未儲存的內容會被取代。`)) return;
      playFromPlaylist(idx);
    };
    d.querySelector('[data-f=rm]').onclick=()=>{
      lib.playlist.ids.splice(idx,1);
      if(plPos===idx) plPos=null;
      persistLib(); renderPlaylist();
    };
    listEl.appendChild(d);
  });
  /* 未加入的 */
  lib.songs.filter(s=>!lib.playlist.ids.includes(s.id)).forEach(s=>{
    const d=document.createElement('div');
    d.className='plrow';
    d.innerHTML=`
      <span class="plnum"></span>
      <span class="plname off">${esc(s.name)}</span>
      <button class="tbtn" data-f="add">＋ 加入清單</button>`;
    d.querySelector('[data-f=add]').onclick=()=>{
      lib.playlist.ids.push(s.id); persistLib(); renderPlaylist();
    };
    listEl.appendChild(d);
  });
}

/* ================= export / import ================= */
document.getElementById('exportBtn').onclick=async ()=>{
  stopAllMarks(nowT());
  let globalThemeImg=null;
  if(lib.globalTheme){
    try{ globalThemeImg=await idb.get('global-bg')||null; }
    catch(e){ alert('共用背景讀取失敗，請稍後再匯出。'); return; }
  }
  const payload={ app:'song-parts', ver:5, exportedAt:new Date().toISOString(),
    data:{members:data.members,segments:data.segments,formations:data.formations,order:data.order,theme:data.theme},
    lib, globalThemeImg };
  const blob=new Blob([JSON.stringify(payload)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=`song-parts-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
const importInput=makeInput('.json,application/json', f=>{
  f.text().then(async txt=>{
    try{
      const o=JSON.parse(txt);
      if(o.app!=='song-parts' || !o.data) throw new Error('bad');
      if(!confirm('匯入將取代目前所有標註、成員與歌曲庫(音檔不受影響),繼續?')) return;
      discardAllMarks();
       data=normalizeData(o.data);
      lib=o.lib||{songs:[]};
      lib.playlist=lib.playlist||{ids:[],mode:'single-stop'};
      lib.playlist.ids=lib.playlist.ids.filter(id=>lib.songs.some(s=>s.id===id));
      if(lib.globalTheme){
        if(typeof o.globalThemeImg==='string') await idb.put('global-bg',o.globalThemeImg);
        else if(typeof data.theme.img==='string') await idb.put('global-bg',data.theme.img);
        else await idb.del('global-bg');
        data.theme.bg=lib.globalTheme.bg;
        data.theme.img=await idb.get('global-bg')||null;
      }else await idb.del('global-bg');
      plPos=null;
      persist(); persistLib();
      applyTheme(); renderAll(); renderSongs(); renderPlaylist();
      alert('匯入完成。');
    }catch(e){ alert('檔案格式不正確,無法匯入。'); }
  });
});
document.getElementById('importBtn').onclick=()=>{ importInput.value=''; importInput.click(); };

/* ================= performance mode ================= */
const perfScreen=document.getElementById('perfScreen');
const perfInner=document.getElementById('perfInner');
let perfHome=null;
document.getElementById('perfBtn').onclick=()=>{
  const blocks=[document.getElementById('playerPanel'),
                document.getElementById('stageBlock'),
                document.getElementById('lyricBlock'),
                document.getElementById('barsBlock')];
  perfHome=blocks.map(b=>({b, parent:b.parentNode, next:b.nextSibling}));
  blocks.forEach(b=>perfInner.appendChild(b));
  document.querySelector('.wrap').style.display='none';
  perfScreen.classList.add('open');
};
document.getElementById('perfExit').onclick=()=>{
  perfScreen.classList.remove('open');
  document.querySelector('.wrap').style.display='';
  if(perfHome) perfHome.forEach(({b,parent,next})=>parent.insertBefore(b,next));
  perfHome=null;
};

/* ================= stats summary ================= */
function showStats(){
  const t=nowT();
  const totals=data.members.map((m,i)=>({m,v:totalOf(i)+
    (activeMarks.has(i)?Math.max(0,t-activeMarks.get(i)):0)}));
  const sum=totals.reduce((a,b)=>a+b.v,0)||1;
  const max=Math.max(1,...totals.map(x=>x.v));
  totals.sort((a,b)=>b.v-a.v);
  document.getElementById('statsBody').innerHTML=totals.map((x,r)=>`
    <div class="strow" style="--c:${x.m.color}">
      <span class="strank mono">${r+1}</span>
      ${x.m.img?`<img src="${x.m.img}" alt="">`:'<span></span>'}
      <div>
        <div class="stname">${esc(x.m.name)}</div>
        <div class="stbar" style="width:${(x.v/max*100).toFixed(1)}%"></div>
      </div>
      <span class="mono" style="font-size:.8rem">${x.v.toFixed(1)}s</span>
      <span class="mono" style="font-size:.8rem;color:var(--muted)">${(x.v/sum*100).toFixed(1)}%</span>
    </div>`).join('');
  document.getElementById('statsOverlay').classList.add('open');
}
document.getElementById('statsBtn').onclick=showStats;
document.getElementById('statsClose').onclick=()=>
  document.getElementById('statsOverlay').classList.remove('open');
document.getElementById('statsOverlay').addEventListener('click',e=>{
  if(e.target.id==='statsOverlay') e.target.classList.remove('open');
});

/* ================= copy tools ================= */
document.getElementById('fcApply').onclick=()=>{
  const a=parseT(document.getElementById('fcFrom').value);
  const b=parseT(document.getElementById('fcTo').value);
  const d=parseT(document.getElementById('fcDest').value);
  if(a==null||b==null||d==null||b<a){ alert('請輸入正確時間(如 1:23.5),「至」不可早於「由」。'); return; }
  const off=d-a;
  const src=data.formations.filter(f=>
    f.t>=a-1e-6 && f.t<=b+1e-6 && (formFilter===-1||f.m===formFilter));
  if(!src.length){ alert('該時間範圍內沒有走位指令。'); return; }
  src.forEach(f=>{
    const nt=+(f.t+off).toFixed(1);
    data.formations=data.formations.filter(g=>!(g.m===f.m && Math.abs(g.t-nt)<0.05));
    data.formations.push({t:nt, m:f.m, col:f.col, row:f.row});
  });
  data.formations.sort((x,y)=>x.t-y.t);
  persist(); renderForm(); renderTicks(); forceRefreshPositions();
};
document.getElementById('scApply').onclick=()=>{
  const a=parseT(document.getElementById('scFrom').value);
  const b=parseT(document.getElementById('scTo').value);
  const d=parseT(document.getElementById('scDest').value);
  if(a==null||b==null||d==null||b<a){ alert('請輸入正確時間(如 1:23.5),「至」不可早於「由」。'); return; }
  const off=d-a;
  const src=data.segments.filter(g=> g.s>=a-1e-6 && g.s<=b+1e-6);
  if(!src.length){ alert('該時間範圍內沒有段落。'); return; }
  src.forEach(g=> data.segments.push({m:g.m, s:+(g.s+off).toFixed(1), e:+(g.e+off).toFixed(1), lyric:g.lyric||''}));
  data.segments.sort((x,y)=>x.s-y.s);
  persist(); renderSegs();
};

/* ================= 新建方案 ================= */
const newOverlay=document.getElementById('newOverlay');
document.getElementById('saveRosterBtn').onclick=()=>{
  const name=prompt('成員模板名稱:',`模板 ${(lib.rosters||[]).length+1}`);
  if(!name||!name.trim()) return;
  lib.rosters=lib.rosters||[];
  lib.rosters.push({name:name.trim(),members:data.members.map(m=>({...m})),order:data.order.slice()});
  persistLib();
  alert(`已儲存成員模板「${name.trim()}」。`);
};
function refreshRosterChoices(){
  const select=document.getElementById('npRoster');
  select.innerHTML='<option value="current">沿用目前成員</option><option value="blank">預設空白成員</option>';
  (lib.rosters||[]).forEach((r,i)=>select.add(new Option(r.name,`roster-${i}`)));
}
document.getElementById('newPlanBtn').onclick=()=>{
  refreshRosterChoices(); newOverlay.classList.add('open');
};
document.getElementById('npBack').onclick=()=> newOverlay.classList.remove('open');
newOverlay.addEventListener('click',e=>{ if(e.target===newOverlay) newOverlay.classList.remove('open'); });

async function saveCurrentPlan(){
  stopAllMarks(nowT());
  if(currentSongId && lib.songs.some(s=>s.id===currentSongId)){
    const s=lib.songs.find(x=>x.id===currentSongId);
    const oldBg=s.snap.theme?.bg;
    s.snap=snapshot();
    if(lib.globalTheme && oldBg) s.snap.theme.bg=oldBg;
    persistLib();
    await saveThemeImg(s.id);
    if(curBlob){ try{ await saveAudio(s.id,curBlob,curName); }catch(e){ alert(audioSaveErrorMsg(e)); } }
  } else {
    const id=Date.now();
    lib.songs.push({id, name:`歌曲 ${lib.songs.length+1}`, snap:snapshot()});
    persistLib(); await saveThemeImg(id);
    if(curBlob){ try{ await saveAudio(id,curBlob,curName); }catch(e){ alert(audioSaveErrorMsg(e)); } }
  }
  renderSongs(); renderPlaylist();
}
async function resetPlan(){
  discardAllMarks();
  clearMediaSource();
  const choice=document.getElementById('npRoster').value;
  const roster=choice.startsWith('roster-')?(lib.rosters||[])[+choice.slice(7)]:null;
  const members=roster?.members||(choice==='current'?data.members:null);
  data.members=members?members.map(m=>({...m})):
    Array.from({length:7},(_,i)=>({name:`成員 ${i+1}`,img:null,color:PALETTE[i%14]}));
  data.segments=[]; data.formations=[];
  data.order=roster?roster.order.slice():(choice==='current'?data.order.slice():[]); fixOrder(data);
  data.theme={bg:'#1b1d22',img:null};
  if(lib.globalTheme){
    data.theme.bg=lib.globalTheme.bg;
    try{ data.theme.img=await idb.get('global-bg')||null; }catch(e){}
  }
  currentSongId=null; plPos=null; curBlob=null;
  mediaReady=false; playBtn.disabled=true; seek.disabled=true; seek.value=0;
  renderMarkButtons();
  playBtn.textContent='播放';
  document.getElementById('dur').textContent='/ 00:00';
  document.getElementById('fileHint').textContent='新方案已建立,請選擇音樂/影片檔。';
  media.classList.remove('show');
  persist(); applyTheme(); renderAll(); renderTicks(); renderPlaylist();
}
document.getElementById('npYes').onclick=async ()=>{
  newOverlay.classList.remove('open');
  await saveCurrentPlan(); await resetPlan();
};
document.getElementById('npNo').onclick=async ()=>{
  newOverlay.classList.remove('open'); await resetPlan();
};

document.getElementById('clearSegBtn').onclick=()=>{
  if(!data.segments.length && !activeMarks.size) return;
  if(!confirm('清空這個方案的所有演唱計時和歌詞段落？可按「復原」還原。')) return;
  discardAllMarks(); data.segments=[];
  persist(); renderSegs(); renderTicks();
};

/* ================= 摺疊面板 ================= */
const collapseState=safeGet('spCollapse')||{};
document.querySelectorAll('.collapsible').forEach(p=>{
  const key=p.dataset.ckey;
  if(collapseState[key]!==undefined) p.classList.toggle('closed', collapseState[key]);
  const btn=p.querySelector('.ctoggle');
  const sync=()=> btn.textContent=p.classList.contains('closed')?'展開':'收起';
  sync();
  btn.onclick=()=>{
    p.classList.toggle('closed');
    collapseState[key]=p.classList.contains('closed');
    safeSet('spCollapse',collapseState);
    sync();
  };
});
document.getElementById('undoBtn').onclick=undo;
document.getElementById('redoBtn').onclick=redo;

/* ================= theme UI ================= */
const themeOverlay=document.getElementById('themeOverlay');
document.getElementById('themeBtn').onclick=()=>{
  const box=document.getElementById('themeSwatches');
  box.innerHTML=PALETTE.map(c=>
    `<button class="swatch ${(!data.theme.img&&c===data.theme.bg)?'sel':''}" style="background:${c}" data-c="${c}"></button>`).join('');
  box.querySelectorAll('.swatch').forEach(s=> s.onclick=()=>{
    data.theme.bg=s.dataset.c; data.theme.img=null;
    persist(); applyTheme();
    box.querySelectorAll('.swatch').forEach(x=>x.classList.toggle('sel',x===s));
  });
  themeOverlay.classList.add('open');
};
const bgInput=makeInput('image/*', f=>{
  const r=window.innerWidth/window.innerHeight;
  openCrop(f, r, 1600, dataUrl=>{
    data.theme.img=dataUrl; persist(); applyTheme();
  }, .72);
});
document.getElementById('bgImgBtn').onclick=()=>{ bgInput.value=''; bgInput.click(); };
document.getElementById('bgImgRm').onclick=()=>{ data.theme.img=null; persist(); applyTheme(); };
document.getElementById('themeAllBtn').onclick=async ()=>{
  if(!confirm('將目前背景套用到所有已儲存歌曲及新方案？原有各歌曲背景可於「復原個別背景」找回。')) return;
  try{
    if(data.theme.img) await idb.put('global-bg',data.theme.img);
    else await idb.del('global-bg');
    lib.globalTheme={bg:data.theme.bg};
    persistLib(); persist();
    alert('已套用共用背景。');
  }catch(e){ alert('共用背景儲存失敗，請檢查裝置儲存空間。'); }
};
document.getElementById('themeAllRm').onclick=async ()=>{
  if(!lib.globalTheme) return;
  if(!confirm('取消共用背景？已儲存歌曲會恢復各自原本的背景。')) return;
  delete lib.globalTheme; persistLib();
  try{ await idb.del('global-bg'); }catch(e){}
  if(currentSongId){
    const song=lib.songs.find(s=>s.id===currentSongId);
    if(song){
      data.theme.bg=song.snap.theme?.bg||'#1b1d22';
      try{ data.theme.img=await idb.get('bg-'+currentSongId)||null; }catch(e){ data.theme.img=null; }
      persist(); applyTheme();
    }
  }else{
    data.theme={bg:'#1b1d22',img:null};
    persist(); applyTheme();
  }
};
document.getElementById('themeClose').onclick=()=>themeOverlay.classList.remove('open');
themeOverlay.addEventListener('click',e=>{ if(e.target===themeOverlay) themeOverlay.classList.remove('open'); });

/* ================= init ================= */
function renderAll(){
  renderMembers(); renderBars(); renderMarkButtons(); renderSegs();
  renderStage(); renderTopview(); renderForm(); renderTicks();
  updateSelVisual();
}
applyTheme(); renderAll(); renderSongs(); renderPlaylist();
recordHistory();
