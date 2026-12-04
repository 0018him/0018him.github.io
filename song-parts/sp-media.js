/* song-parts — 媒體:播放器、進度刻度、播完行為 */
/* ================= media ================= */
const videoMedia=document.getElementById('media');
const audioMedia=document.getElementById('audioMedia');
let media=audioMedia;
const mediaPlayers=[audioMedia,videoMedia];
function onMedia(event,handler){
  mediaPlayers.forEach(player=>player.addEventListener(event,e=>{
    if(player===media) handler(e);
  }));
}
const playBtn=document.getElementById('playBtn');
const seek=document.getElementById('seek');
let mediaReady=false, mediaUrl=null, curBlob=null, curName='', pendingAutoplay=false;
let mediaLoadId=0;

function clearMediaSource(){
  const id=++mediaLoadId;
  mediaReady=false; pendingAutoplay=false;
  media.pause(); media.removeAttribute('src'); media.load();
  videoMedia.classList.remove('show');
  if(mediaUrl){ URL.revokeObjectURL(mediaUrl); mediaUrl=null; }
  playBtn.disabled=true; seek.disabled=true;
  playBtn.textContent='播放'; seek.value=0;
  renderMarkButtons();
  return id;
}

// Decode MP3 once into PCM. WAV timestamps follow the actual sample count,
// avoiding compressed-stream timestamp/seek inconsistencies during playback.
function pcmWave(buffer){
  const channels=buffer.numberOfChannels, frames=buffer.length;
  const bytes=frames*channels*2;
  if(bytes>160*1024*1024) throw new Error('Audio too large for PCM playback');
  const wav=new ArrayBuffer(44+bytes), view=new DataView(wav);
  const tag=(at,value)=>{ for(let i=0;i<value.length;i++) view.setUint8(at+i,value.charCodeAt(i)); };
  tag(0,'RIFF'); view.setUint32(4,36+bytes,true); tag(8,'WAVE');
  tag(12,'fmt '); view.setUint32(16,16,true); view.setUint16(20,1,true);
  view.setUint16(22,channels,true); view.setUint32(24,buffer.sampleRate,true);
  view.setUint32(28,buffer.sampleRate*channels*2,true); view.setUint16(32,channels*2,true);
  view.setUint16(34,16,true); tag(36,'data'); view.setUint32(40,bytes,true);
  const samples=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  let pos=44;
  for(let f=0;f<frames;f++) for(let c=0;c<channels;c++){
    const s=Math.max(-1,Math.min(1,samples[c][f]));
    view.setInt16(pos,s<0?s*32768:s*32767,true); pos+=2;
  }
  return new Blob([wav],{type:'audio/wav'});
}
async function decodeMp3(blob){
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline) throw new Error('Offline audio decoding unavailable');
  const context=new Offline(1,1,44100);
  const input=await blob.arrayBuffer();
  const buffer=await new Promise((resolve,reject)=>context.decodeAudioData(input,resolve,reject));
  return pcmWave(buffer);
}

async function setMediaBlob(blob, name, autoplay){
  stopAllMarks(nowT());
  const loadId=clearMediaSource();
  const type=guessType(blob,name);
  media=type.startsWith('video/') || (!type.startsWith('audio/') && /\.(mp4|mov|webm)$/i.test(name||''))?videoMedia:audioMedia;
  curBlob=blob; curName=name||'';
  let playbackBlob=blob, syncLabel='';
  if(media===audioMedia && (!type||type==='application/octet-stream'||/^audio\/(mpeg|mp3|x-mp3|mpg)/i.test(type)||/\.mp3$/i.test(name||''))){
    document.getElementById('fileHint').textContent='正在解碼 MP3，以精準時間模式播放…';
    try{ playbackBlob=await decodeMp3(blob); syncLabel='（PCM 精準時間）'; }
    catch(e){ syncLabel='（PCM 解碼失敗，使用原始音檔）'; }
  }
  if(loadId!==mediaLoadId) return;
  mediaUrl=URL.createObjectURL(playbackBlob);
  mediaReady=false; pendingAutoplay=!!autoplay;
  playBtn.disabled=true; seek.disabled=true;
  playBtn.textContent='播放'; seek.value=0;
  renderMarkButtons();
  media.src=mediaUrl;
  videoMedia.classList.toggle('show', media===videoMedia);
  document.getElementById('fileHint').textContent=`已載入:${name}${syncLabel}`;
}
const mediaInput=makeInput('audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.mp4,.mov,.webm',
  f=> setMediaBlob(f, f.name, false));
document.getElementById('loadBtn').onclick=()=>{ mediaInput.value=''; mediaInput.click(); };

onMedia('loadedmetadata',()=>{
  if(!mediaUrl || media.src!==mediaUrl) return;
  mediaReady=true;
  playBtn.disabled=false; seek.disabled=false;
  media.playbackRate=+document.getElementById('rateSel').value;
  renderMarkButtons();
  seek.max=media.duration;
  document.getElementById('dur').textContent='/ '+fmtD(media.duration);
  renderTicks();
  if(pendingAutoplay){
    pendingAutoplay=false;
    media.play().then(()=>{ playBtn.textContent='暫停'; })
      .catch(()=>{ /* iOS 或會攔截自動播放,按一下播放即可 */ });
  }
});
onMedia('error',()=>{
  if(!mediaUrl || media.src!==mediaUrl) return;
  const codes={1:'載入被中斷',2:'網絡錯誤',3:'檔案已損壞或編碼異常,無法解碼',4:'瀏覽器不支援此檔案格式'};
  document.getElementById('fileHint').textContent=
    '載入失敗:'+(codes[media.error?.code]||'未知錯誤')+'。可嘗試重新轉檔為標準 mp3/m4a。';
});
const rateSel=document.getElementById('rateSel');
rateSel.onchange=()=>{ media.playbackRate=+rateSel.value; };
playBtn.onclick=()=>{
  if(media.paused){ media.play(); playBtn.textContent='暫停'; }
  else { media.pause(); playBtn.textContent='播放'; }
};
seek.addEventListener('input',()=>{ media.currentTime=+seek.value; });
document.querySelectorAll('[data-skip]').forEach(b=> b.onclick=()=>{
  if(!mediaReady) return;
  media.currentTime=Math.min(media.duration,
    Math.max(0, media.currentTime + (+b.dataset.skip)));
});

/* 播完的行為:由播放清單模式決定 */
let plPos=null;   // 目前在清單中的位置(null=不在清單播放)
onMedia('ended', ()=>{
  stopAllMarks(media.duration);
  const mode=lib.playlist.mode;
  if(mode==='single-loop'){ media.currentTime=0; media.play(); return; }
  if(mode==='single-stop' || plPos==null || !lib.playlist.ids.length){
    playBtn.textContent='播放'; showStats(); return;
  }
  let next=plPos+1;
  if(next>=lib.playlist.ids.length){
    if(mode==='list-loop') next=0;
    else { playBtn.textContent='播放'; plPos=null; renderPlaylist(); showStats(); return; }
  }
  playFromPlaylist(next);
});

function renderTicks(){
  const box=document.getElementById('ticks');
  box.innerHTML='';
  if(!mediaReady || !media.duration) return;
  data.formations.forEach(f=>{
    const t=document.createElement('div');
    t.className='tick';
    t.style.left=`calc(${(f.t/media.duration*100).toFixed(2)}% - 1px)`;
    t.style.background=data.members[f.m]?.color||'#888';
    t.title=fmtT(f.t);
    t.onclick=()=>{ media.currentTime=f.t; };
    box.appendChild(t);
  });
}
