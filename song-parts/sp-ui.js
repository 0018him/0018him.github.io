/* song-parts — 介面:成員、bar、舞台、俯視圖、圖層、段落、動畫循環 */
/* ================= tabs ================= */
document.querySelectorAll('.tab').forEach(t=> t.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('sel',x===t));
  document.querySelectorAll('.page').forEach(pg=>
    pg.classList.toggle('sel', pg.id==='page'+t.dataset.page));
});

/* ================= members ================= */
const membersEl=document.getElementById('members');
function renderMembers(){
  membersEl.style.gridTemplateColumns=`repeat(${N()},1fr)`;
  membersEl.innerHTML='';
  fixOrder(data).forEach(i=>{
    const m=data.members[i];
    const d=document.createElement('div');
    d.className='member'; d.dataset.i=i;
    d.style.setProperty('--c',m.color);
    d.innerHTML=`<div class="avatar">${m.img?`<img src="${m.img}" alt="" draggable="false">`:'♪'}</div>
      <div class="mname">${esc(m.name)}</div>`;
    d.onclick=()=>{ if(memSuppressClick){ memSuppressClick=false; return; } openMember(i); };
    membersEl.appendChild(d);
  });
  document.getElementById('memCount').textContent=N();
}
document.getElementById('memPlus').onclick=()=>{
  if(N()>=MAX_N) return;
  data.members.push({name:`成員 ${N()+1}`,img:null,color:PALETTE[N()%14]});
  fixOrder(data); persist(); renderAll();
};
document.getElementById('memMinus').onclick=()=>{
  if(N()<=MIN_N) return;
  const gone=N()-1;
  const used=data.segments.some(g=>g.m===gone)||data.formations.some(f=>f.m===gone);
  if(used && !confirm(`「${data.members[gone].name}」已有標記,一併刪除?`)) return;
  activeMarks.delete(gone);
  data.members.pop();
  data.segments=data.segments.filter(g=>g.m<N());
  data.formations=data.formations.filter(f=>f.m<N());
  fixOrder(data); persist(); renderAll();
};

/* ---- 長按頭像拖動,放到另一頭像上即交換次序 ---- */
let memSuppressClick=false, mDown=null, mDrag=null, mTimer=null;
membersEl.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('touchmove',e=>{ if(mDrag) e.preventDefault(); },{passive:false});
membersEl.addEventListener('pointerdown',e=>{
  const el=e.target.closest('.member'); if(!el) return;
  mDown={el,x:e.clientX,y:e.clientY};
  clearTimeout(mTimer);
  mTimer=setTimeout(()=>{
    if(!mDown) return;
    const r=el.getBoundingClientRect();
    const ghost=el.cloneNode(true);
    ghost.classList.add('mghost');
    ghost.style.width=r.width+'px'; ghost.style.height=r.height+'px';
    ghost.style.left=r.left+'px'; ghost.style.top=r.top+'px';
    document.body.appendChild(ghost);
    el.classList.add('dragging');
    mDrag={el,ghost,dx:mDown.x-r.left,dy:mDown.y-r.top};
    if(navigator.vibrate) navigator.vibrate(25);
  },350);
});
function memTargetAt(x,y){
  const t=document.elementFromPoint(x,y)?.closest('.member');
  return (t && membersEl.contains(t))? t : null;
}
document.addEventListener('pointermove',e=>{
  if(mDown && !mDrag && Math.hypot(e.clientX-mDown.x,e.clientY-mDown.y)>8){
    clearTimeout(mTimer); mDown=null;            /* 移動太早=捲動,取消長按 */
  }
  if(!mDrag) return;
  mDrag.ghost.style.left=(e.clientX-mDrag.dx)+'px';
  mDrag.ghost.style.top=(e.clientY-mDrag.dy)+'px';
  membersEl.querySelectorAll('.member.over').forEach(x=>x.classList.remove('over'));
  const t=memTargetAt(e.clientX,e.clientY);
  if(t && t!==mDrag.el) t.classList.add('over');
});
function endMemDrag(x,y){
  const t=(x!=null)? memTargetAt(x,y) : null;
  if(t && t!==mDrag.el){
    const a=data.order.indexOf(+mDrag.el.dataset.i), b=data.order.indexOf(+t.dataset.i);
    [data.order[a],data.order[b]]=[data.order[b],data.order[a]];
    persist();
  }
  mDrag.ghost.remove();
  memSuppressClick=true; setTimeout(()=>{ memSuppressClick=false; },400);
  mDrag=null;
  renderMembers(); renderBars(); renderMarkButtons();
}
document.addEventListener('pointerup',e=>{
  clearTimeout(mTimer);
  if(mDrag) endMemDrag(e.clientX,e.clientY);
  mDown=null;
});
document.addEventListener('pointercancel',()=>{
  clearTimeout(mTimer);
  if(mDrag) endMemDrag(null,null);
  mDown=null;
});

let photoTarget=null;
const photoInput=makeInput('image/*', f=>{
  openCrop(f, 3/4, 320, dataUrl=>{
    if(photoTarget==null) return;
    data.members[photoTarget].img=dataUrl;
    persist(); renderAll();
    openMember(photoTarget);
  }, .8);
});

const memOverlay=document.getElementById('memOverlay');
const memSheet=document.getElementById('memSheet');
function openMember(i){
  const m=data.members[i];
  memSheet.innerHTML=`
    <h3>成員設定</h3>
    <div><label>從角色卡選擇</label><select id="mCard"><option value="">選擇已有角色</option></select></div>
    <div><label>名稱</label><input type="text" id="mName" value="${esc(m.name)}" maxlength="20"></div>
    <div><label>顏色(16色,同時用於俯視圖色條)</label>
      <div class="swatches">${PALETTE.map(c=>
        `<button class="swatch ${c===m.color?'sel':''}" style="background:${c}" data-c="${c}"></button>`).join('')}</div></div>
    <div><label>照片(3:4 直向)</label>
      <div class="row">
        <button class="btn" id="mPhoto">上載照片</button>
        ${m.img?'<button class="btn" id="mPhotoRm">移除照片</button>':''}
      </div></div>
    <div class="row"><button class="btn" id="mSaveCard">儲存為角色卡</button><button class="btn" id="mClose">完成</button></div>`;
  memOverlay.classList.add('open');
  const cards=availableCharacters();
  const cardSelect=memSheet.querySelector('#mCard');
  cards.forEach((c,j)=>cardSelect.add(new Option(c.name, String(j))));
  cardSelect.onchange=()=>{
    if(cardSelect.value==='') return;
    const c=cards[+cardSelect.value];
    data.members[i]={name:c.name,color:c.color,img:c.img||null};
    persist(); renderAll(); openMember(i);
  };
  memSheet.querySelector('#mSaveCard').onclick=()=>{
    const name=memSheet.querySelector('#mName').value.trim();
    if(name) m.name=name;
    lib.characters=lib.characters||[];
    const idx=lib.characters.findIndex(c=>c.name===m.name);
    const card={name:m.name,color:m.color,img:m.img||null};
    if(idx>=0) lib.characters[idx]=card; else lib.characters.push(card);
    persist(); persistLib(); renderAll(); openMember(i);
    alert(`已儲存「${card.name}」角色卡。`);
  };
  memSheet.querySelector('#mName').onchange=e=>{
    m.name=e.target.value.trim()||m.name; persist(); renderAll();
  };
  memSheet.querySelectorAll('.swatch').forEach(s=> s.onclick=()=>{
    m.color=s.dataset.c; persist(); renderAll(); openMember(i);
  });
  memSheet.querySelector('#mPhoto').onclick=()=>{
    photoTarget=i; photoInput.value=''; photoInput.click();
  };
  const rm=memSheet.querySelector('#mPhotoRm');
  if(rm) rm.onclick=()=>{ m.img=null; persist(); renderAll(); openMember(i); };
  memSheet.querySelector('#mClose').onclick=()=>memOverlay.classList.remove('open');
}
memOverlay.addEventListener('click',e=>{ if(e.target===memOverlay) memOverlay.classList.remove('open'); });

function availableCharacters(){
  const byName=new Map();
  for(const song of lib.songs||[]) for(const member of song.snap?.members||[])
    if(member.name && !byName.has(member.name)) byName.set(member.name,member);
  for(const roster of lib.rosters||[]) for(const member of roster.members||[])
    if(member.name) byName.set(member.name,member);
  for(const member of lib.characters||[])
    if(member.name) byName.set(member.name,member);
  return [...byName.values()].map(c=>({name:c.name,color:c.color||PALETTE[0],img:c.img||null}));
}

/* ================= bars ================= */
const barsEl=document.getElementById('bars');
function renderBars(){
  barsEl.innerHTML='';
  barsEl.style.height=(N()*31-9)+'px';
  data.members.forEach((m,i)=>{
    const r=document.createElement('div');
    const pos=fixOrder(data).indexOf(i);
    r.className='barrow'; r.dataset.i=i; r.dataset.rank=pos;
    r.style.setProperty('--c',m.color);
    r.style.top=(pos*31)+'px';
    r.innerHTML=`<div class="bname">${esc(m.name)}</div>
      <div class="track"><div class="fill"></div></div>
      <div class="bval mono">0.0s</div>`;
    barsEl.appendChild(r);
  });
  document.getElementById('rankBtn').textContent='排名模式:'+(data.rankMode?'開':'關');
}
document.getElementById('rankBtn').onclick=()=>{
  data.rankMode=!data.rankMode; persist(); renderBars();
};

/* ================= photo stage(偽3D 顯示器) ================= */
const stageCells=document.getElementById('stageCells');
const stagePeople=document.getElementById('stagePeople');
function renderStage(){
  stageCells.innerHTML='';
  for(let s=0;s<COLS;s++){
    const c=document.createElement('div');
    c.className='scell';
    stageCells.appendChild(c);
  }
  stagePeople.innerHTML='';
  data.members.forEach((m,i)=>{
    const el=document.createElement('div');
    el.className='sm'; el.dataset.i=i; el.dataset.key='';
    el.style.setProperty('--c',m.color);
    el.innerHTML=`<div class="ph">${m.img?`<img src="${m.img}" alt="">`:'♪'}</div>`;
    stagePeople.appendChild(el);
  });
}
const colLeft = col => `calc(${col} * ((100% - 36px) / 7 + 6px))`;

/* ================= top view(控制器) ================= */
const tvCells=document.getElementById('tvCells');
const tvPeople=document.getElementById('tvPeople');
function renderTopview(){
  tvCells.innerHTML='';
  for(let r=0;r<ROWS;r++){
    const line=document.createElement('div');
    line.className='tv-rowline';
    for(let c=0;c<COLS;c++){
      const cell=document.createElement('div');
      cell.className='tv-cell'; cell.dataset.col=c; cell.dataset.row=r;
      cell.innerHTML='<div class="guide"></div>';
      line.appendChild(cell);
    }
    tvCells.appendChild(line);
  }
  tvPeople.innerHTML='';
  data.members.forEach((m,i)=>{
    const el=document.createElement('div');
    el.className='tvm'; el.dataset.i=i; el.dataset.pos='';
    el.style.setProperty('--c',m.color);
    el.innerHTML='<div class="tbar"></div>';
    tvPeople.appendChild(el);
  });
  updateMultiVisual();
}
function forceRefreshPositions(){
  stagePeople.querySelectorAll('.sm').forEach(el=>el.dataset.key='');
  tvPeople.querySelectorAll('.tvm').forEach(el=>el.dataset.pos='');
}

/* ================= live position update ================= */
function updateStageAndTopview(t, singing){
  const groups={};
  const poses=data.members.map((_,i)=>{
    const pos=posOf(i,t);
    const k=pos.col+'-'+pos.row;
    (groups[k]=groups[k]||[]).push(i);
    return pos;
  });
  stagePeople.querySelectorAll('.sm').forEach(el=>{
    const i=+el.dataset.i, {col,row}=poses[i];
    const d=ROWS-1-row;                         /* 深度級數:0=最前 */
    const key=col+'-'+row;
    if(el.dataset.key!==key){
      el.style.left=colLeft(col);
      el.style.transform=`translateY(${-13*d}px) scale(${(1-0.04*d).toFixed(3)})`;
      el.style.filter=`brightness(${(1-0.05*d).toFixed(2)})`;
      el.dataset.key=key;
    }
    el.style.zIndex=10+row;
    el.classList.toggle('active', singing[i]);
  });
  tvPeople.querySelectorAll('.tvm').forEach(el=>{
    const i=+el.dataset.i, {col,row}=poses[i];
    const grp=groups[col+'-'+row], gi=grp.indexOf(i);
    const off=(gi-(grp.length-1)/2)*9;
    const key=col+'-'+row+'-'+gi;
    if(el.dataset.pos!==key){
      el.style.left=`calc(${col} * ((100% - 36px) / 7 + 6px) + ${off}px)`;
      el.style.top=(row*(TV_ROW_H+TV_GAP))+'px';
      el.dataset.pos=key;
    }
    el.style.zIndex=10+row;
    el.classList.toggle('active', singing[i]);
  });
}

/* ================= 放置(拖曳與點選共用;含交換) ================= */
function writeKf(mi,col,row,t){
  data.formations=data.formations.filter(f=>!(f.m===mi && Math.abs(f.t-t)<0.05));
  data.formations.push({t, m:mi, col, row});
}
function placeMember(m,col,row){
  const t=nowT();
  const prev=posOf(m,t);
  if(prev.col===col && prev.row===row) return;
  const occ=data.members.map((_,i)=>i)
    .filter(i=>i!==m)
    .filter(i=>{ const q=posOf(i,t); return q.col===col && q.row===row; });
  writeKf(m,col,row,t);
  if(occ.length) writeKf(occ[0],prev.col,prev.row,t);   /* 交換位置 */
  data.formations.sort((a,b)=>a.t-b.t);
  persist(); renderForm(); renderTicks(); forceRefreshPositions();
}

/* 拖曳(移動超過 6px 先當拖;輕點=選中) + 點選保底 */
let tvDown=null, tvDrag=null, selM=null;
let multiMode=false; const multiSel=new Set();
function updateMultiVisual(){
  tvPeople.querySelectorAll('.tvm').forEach(el=>
    el.classList.toggle('msel', multiSel.has(+el.dataset.i)));
}
document.getElementById('multiBtn').onclick=()=>{
  multiMode=!multiMode;
  const b=document.getElementById('multiBtn');
  b.classList.toggle('on', multiMode);
  b.textContent=multiMode?'完成':'選擇';
  if(!multiMode){ multiSel.clear(); updateMultiVisual(); }
};
function updateSelVisual(){
  tvPeople.querySelectorAll('.tvm').forEach(el=>
    el.classList.toggle('sel', +el.dataset.i===selM));
}
document.addEventListener('touchmove',e=>{ if(tvDrag) e.preventDefault(); },{passive:false});
tvPeople.addEventListener('pointerdown',e=>{
  const el=e.target.closest('.tvm'); if(!el) return;
  e.preventDefault();
  tvDown={el,x:e.clientX,y:e.clientY};
});
document.addEventListener('pointermove',e=>{
  if(tvDown && !tvDrag && Math.hypot(e.clientX-tvDown.x,e.clientY-tvDown.y)>6){
    /* 進入拖曳 */
    const el=tvDown.el, r=el.getBoundingClientRect();
    const m=data.members[+el.dataset.i];
    const ghost=document.createElement('div');
    ghost.className='tvghost';
    const gh=24, gw=Math.round(gh*4/3);
    ghost.style.width=gw+'px'; ghost.style.height=gh+'px';
    ghost.style.background=m.color;
    document.body.appendChild(ghost);
    el.classList.add('dragging');
    tvDrag={el,ghost};
    if(navigator.vibrate) navigator.vibrate(15);
  }
  if(tvDrag){
    tvDrag.ghost.style.left=(e.clientX-parseFloat(tvDrag.ghost.style.width)/2)+'px';
    tvDrag.ghost.style.top=(e.clientY-12)+'px';
    tvCells.querySelectorAll('.tv-cell.over').forEach(c=>c.classList.remove('over'));
    const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tv-cell');
    if(cell) cell.classList.add('over');
  }
});
document.addEventListener('pointerup',e=>{
  if(tvDrag){
    const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tv-cell');
    if(cell){
      const mi=+tvDrag.el.dataset.i;
      if(multiMode && multiSel.size>1 && multiSel.has(mi)){
        /* 集體移動:保持相對位置,整組平移 */
        const t=nowT();
        const base=posOf(mi,t);
        const dc=+cell.dataset.col-base.col, dr=+cell.dataset.row-base.row;
        multiSel.forEach(m2=>{
          const q=posOf(m2,t);
          writeKf(m2,
            Math.min(COLS-1,Math.max(0,q.col+dc)),
            Math.min(ROWS-1,Math.max(0,q.row+dr)), t);
        });
        data.formations.sort((a,b)=>a.t-b.t);
        persist(); renderForm(); renderTicks(); forceRefreshPositions();
      } else {
        placeMember(mi, +cell.dataset.col, +cell.dataset.row);
      }
    }
    tvDrag.ghost.remove();
    tvDrag.el.classList.remove('dragging');
    tvCells.querySelectorAll('.tv-cell.over').forEach(c=>c.classList.remove('over'));
    tvDrag=null; tvDown=null;
    return;
  }
  if(tvDown){   /* 冇拖過=輕點 */
    const i=+tvDown.el.dataset.i;
    if(multiMode){
      multiSel.has(i)?multiSel.delete(i):multiSel.add(i);
      updateMultiVisual();
    } else {
      selM = (selM===i)? null : i;
      updateSelVisual();
    }
    tvDown=null;
  }
});
document.addEventListener('pointercancel',()=>{
  if(tvDrag){
    tvDrag.ghost.remove(); tvDrag.el.classList.remove('dragging');
    tvCells.querySelectorAll('.tv-cell.over').forEach(c=>c.classList.remove('over'));
    tvDrag=null;
  }
  tvDown=null;
});
/* 點選保底:選中狀態下點目標格 */
tvCells.addEventListener('click',e=>{
  if(multiMode) return;
  if(selM==null) return;
  const cell=e.target.closest('.tv-cell'); if(!cell) return;
  placeMember(selM, +cell.dataset.col, +cell.dataset.row);
  selM=null; updateSelVisual();
});

/* ================= formation layers editor ================= */
let formFilter=-1;
const layerChips=document.getElementById('layerChips');
const formBody=document.getElementById('formBody');
function renderForm(){
  layerChips.innerHTML=`<button class="chip ${formFilter===-1?'sel':''}" data-i="-1">全部</button>`+
    data.members.map((m,i)=>
      `<button class="chip ${formFilter===i?'sel':''}" data-i="${i}">
        <span class="dot" style="background:${m.color}"></span>${esc(m.name)}</button>`).join('');
  layerChips.querySelectorAll('.chip').forEach(c=> c.onclick=()=>{
    formFilter=+c.dataset.i; renderForm();
  });

  formBody.innerHTML='';
  data.formations.forEach((f,fi)=>{
    if(formFilter!==-1 && f.m!==formFilter) return;
    const tr=document.createElement('tr');
    tr.innerHTML=`
      <td><span class="dot" style="background:${data.members[f.m].color}"></span>
        <select data-f="m">${data.members.map((m,i)=>
          `<option value="${i}" ${i===f.m?'selected':''}>${esc(m.name)}</option>`).join('')}</select></td>
      <td><input type="text" class="mono" value="${fmtT(f.t)}" data-f="t">
          <button class="tbtn" data-f="now">取now</button>
          <button class="tbtn" data-f="tm">−.1</button>
          <button class="tbtn" data-f="tp">＋.1</button></td>
      <td><select data-f="col">${Array.from({length:COLS},(_,s)=>
          `<option value="${s}" ${s===f.col?'selected':''}>第 ${s+1} 格</option>`).join('')}</select></td>
      <td><select data-f="row">${Array.from({length:ROWS},(_,r)=>
          `<option value="${r}" ${r===f.row?'selected':''}>第 ${r+1} 排${r===ROWS-1?'(最前)':r===0?'(最後)':''}</option>`).join('')}</select></td>
      <td><button class="tbtn" data-f="del">刪除</button></td>`;
    tr.querySelector('[data-f=m]').onchange=e=>{ f.m=+e.target.value; persist(); renderForm(); renderTicks(); forceRefreshPositions(); };
    tr.querySelector('[data-f=t]').onchange=e=>{
      const v=parseT(e.target.value); if(v!=null){ f.t=+v.toFixed(1);
        data.formations.sort((a,b)=>a.t-b.t); persist(); renderTicks(); forceRefreshPositions(); } renderForm(); };
    tr.querySelector('[data-f=now]').onclick=()=>{
      f.t=nowT();
      data.formations.sort((a,b)=>a.t-b.t); persist(); renderForm(); renderTicks(); forceRefreshPositions(); };
    tr.querySelector('[data-f=tm]').onclick=()=>{
      f.t=Math.max(0,+(f.t-0.1).toFixed(1));
      data.formations.sort((a,b)=>a.t-b.t); persist(); renderForm(); renderTicks(); forceRefreshPositions(); };
    tr.querySelector('[data-f=tp]').onclick=()=>{
      f.t=+(f.t+0.1).toFixed(1);
      data.formations.sort((a,b)=>a.t-b.t); persist(); renderForm(); renderTicks(); forceRefreshPositions(); };
    tr.querySelector('[data-f=col]').onchange=e=>{ f.col=+e.target.value; persist(); forceRefreshPositions(); };
    tr.querySelector('[data-f=row]').onchange=e=>{ f.row=+e.target.value; persist(); forceRefreshPositions(); };
    tr.querySelector('[data-f=del]').onclick=()=>{
      data.formations.splice(fi,1); persist(); renderForm(); renderTicks(); forceRefreshPositions(); };
    formBody.appendChild(tr);
  });
  const tr=document.createElement('tr');
  tr.innerHTML=`<td colspan="5"><button class="tbtn" id="addForm">＋ 手動新增走位</button></td>`;
  tr.querySelector('#addForm').onclick=()=>{
    const m=formFilter===-1?0:formFilter;
    const cur=posOf(m,nowT());
    data.formations.push({t:nowT(), m, col:cur.col, row:cur.row});
    data.formations.sort((a,b)=>a.t-b.t);
    persist(); renderForm(); renderTicks();
  };
  formBody.appendChild(tr);
}

/* ================= live loop ================= */
let lastLyricHTML=null, lastRenderedMediaTime=0;
function setTextIfChanged(el,value){ if(el.textContent!==value) el.textContent=value; }
function frame(){
  // Always use the actual media clock, not accumulated animation frame time.
  requestAnimationFrame(frame);
  const t=media.currentTime||0;
  if(!media.seeking) lastRenderedMediaTime=t;
  setTextIfChanged(document.getElementById('cur'),fmtT(t));
  if(mediaReady && !seek.matches(':active') && +seek.value!==Math.round(t*10)/10) seek.value=t;
  const vals=data.members.map((_,i)=>activeMarks.has(i)?Math.max(0,t-activeMarks.get(i)):0);
  const singing=data.members.map((_,i)=>activeMarks.has(i));
  const nowLy=[];
  let nextSeg=null;
  for(const g of data.segments){
    if(!data.members[g.m]) continue;
    vals[g.m]+=Math.max(0,Math.min(g.e,t)-g.s);
    if(t>=g.s && t<g.e){ singing[g.m]=true; if(g.lyric) nowLy.push(g); }
    if(g.s>t && g.lyric && (!nextSeg || g.s<nextSeg.s)) nextSeg=g;
  }
  const maxTotal=Math.max(1,...vals);
  const order=data.order.slice();
  if(data.rankMode){
    const pos=i=>data.order.indexOf(i);
    order.sort((a,b)=> vals[b]-vals[a] || pos(a)-pos(b));
  }
  document.querySelectorAll('.barrow').forEach(r=>{
    const i=+r.dataset.i, v=vals[i];
    const fill=r.querySelector('.fill'), width=Number((v/maxTotal*100).toFixed(3))+'%';
    if(fill.style.width!==width) fill.style.width=width;
    setTextIfChanged(r.querySelector('.bval'),v.toFixed(1)+'s');
    r.classList.toggle('active',singing[i]);
    const rank=order.indexOf(i);
    if(+r.dataset.rank!==rank){ r.style.top=(rank*31)+'px'; r.dataset.rank=rank; }
  });
  /* 歌詞:現在唱的(成員色)+ 下一句(半透明) */
  let ly=nowLy.map(g=>
    `<div class="lyric-now" style="color:${data.members[g.m].color}">${esc(g.lyric)}</div>`).join('');
  if(nextSeg) ly+=`<div class="lyric-next" style="color:${data.members[nextSeg.m].color}">${esc(nextSeg.lyric)}</div>`;
  if(ly!==lastLyricHTML){ document.getElementById('lyricBox').innerHTML=ly; lastLyricHTML=ly; }
  document.querySelectorAll('.member').forEach(d=>
    d.classList.toggle('active',singing[+d.dataset.i]));
  updateStageAndTopview(t,singing);
}
requestAnimationFrame(frame);

/* ================= segments (page1) ================= */
const segBody=document.getElementById('segBody');
const markButtonsEl=document.getElementById('markButtons');
const markState=document.getElementById('markState');
const activeMarks=new Map(); // member index -> start time (song position)

function renderMarkButtons(){
  markButtonsEl.style.gridTemplateColumns=`repeat(${N()},minmax(0,1fr))`;
  markButtonsEl.innerHTML=fixOrder(data).map(i=>{
    const m=data.members[i], recording=activeMarks.has(i);
    const action=recording?'暫停標記':'開始標記';
    return `<button type="button" class="mark-member ${recording?'is-recording':''}"
      style="--c:${m.color}" data-i="${i}" aria-pressed="${recording}"
      aria-label="${esc(m.name)}：${action}" title="${esc(m.name)}：${action}"
      ${mediaReady?'':'disabled'}>
      <span class="mark-icon" aria-hidden="true">${recording?'■':'▶'}</span>
      <span class="mark-name">${esc(m.name)}</span>
    </button>`;
  }).join('');
  markState.textContent=activeMarks.size?`${activeMarks.size} 位記錄中`:'';
}
function finishMark(i,t){
  const s=activeMarks.get(i);
  if(s===undefined) return false;
  activeMarks.delete(i);
  const e=Math.floor(Math.max(0,t)*10)/10;
  if(e<=s || !data.members[i]) return false;
  data.segments.push({m:i,s,e});
  return true;
}
function saveFinishedMarks(changed){
  if(!changed) return;
  data.segments.sort((a,b)=>a.s-b.s);
  persist();
  renderSegs();
}
function stopAllMarks(t=nowT()){
  let changed=false;
  for(const i of [...activeMarks.keys()]) changed=finishMark(i,t)||changed;
  renderMarkButtons();
  saveFinishedMarks(changed);
}
function discardAllMarks(){
  activeMarks.clear();
  renderMarkButtons();
}
markButtonsEl.addEventListener('click',e=>{
  const btn=e.target.closest('.mark-member');
  if(!btn || btn.disabled || !mediaReady) return;
  const i=+btn.dataset.i, t=nowT();
  if(activeMarks.has(i)){
    const changed=finishMark(i,t);
    renderMarkButtons();
    saveFinishedMarks(changed);
  } else {
    activeMarks.set(i,t);
    renderMarkButtons();
  }
});
// Seeking while recording should not include the skipped portion of the song.
onMedia('seeking',()=>{
  if(activeMarks.size) stopAllMarks(lastRenderedMediaTime);
});
function renderSegs(){
  segBody.innerHTML='';
  data.segments.forEach((g,gi)=>{
    const tr=document.createElement('tr');
    tr.innerHTML=`
      <td><span class="dot" style="background:${data.members[g.m].color}"></span>
        <select data-f="m">${data.members.map((m,i)=>
          `<option value="${i}" ${i===g.m?'selected':''}>${esc(m.name)}</option>`).join('')}</select></td>
      <td><input type="text" class="mono" value="${fmtT(g.s)}" data-f="s">
          <button class="tbtn" data-f="nows">取now</button></td>
      <td><input type="text" class="mono" value="${fmtT(g.e)}" data-f="e">
          <button class="tbtn" data-f="nowe">取now</button></td>
      <td><input type="text" value="${esc(g.lyric||'')}" data-f="ly" placeholder="歌詞" style="width:130px"></td>
      <td class="mono" style="color:var(--muted)">${(g.e-g.s).toFixed(1)}s</td>
      <td><button class="tbtn" data-f="del">刪除</button></td>`;
    tr.querySelector('[data-f=m]').onchange=e=>{ g.m=+e.target.value; persist(); renderSegs(); };
    tr.querySelector('[data-f=ly]').onchange=e=>{ g.lyric=e.target.value; persist(); };
    tr.querySelector('[data-f=s]').onchange=e=>{
      const v=parseT(e.target.value); if(v!=null&&v<g.e){ g.s=v; persist(); } renderSegs(); };
    tr.querySelector('[data-f=e]').onchange=e=>{
      const v=parseT(e.target.value); if(v!=null&&v>g.s){ g.e=v; persist(); } renderSegs(); };
    tr.querySelector('[data-f=nows]').onclick=()=>{
      const t=+media.currentTime.toFixed(1); if(t<g.e){ g.s=t; persist(); renderSegs(); } };
    tr.querySelector('[data-f=nowe]').onclick=()=>{
      const t=+media.currentTime.toFixed(1); if(t>g.s){ g.e=t; persist(); renderSegs(); } };
    tr.querySelector('[data-f=del]').onclick=()=>{
      data.segments.splice(gi,1); persist(); renderSegs(); };
    segBody.appendChild(tr);
  });
  const tr=document.createElement('tr');
  tr.innerHTML=`<td colspan="6"><button class="tbtn" id="addSeg">＋ 手動新增段落</button></td>`;
  tr.querySelector('#addSeg').onclick=()=>{
    const t=+(media.currentTime||0).toFixed(1);
    data.segments.push({m:fixOrder(data)[0],s:t,e:t+5});
    persist(); renderSegs();
  };
  segBody.appendChild(tr);
}
