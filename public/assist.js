// ApplySaathi assistant (demo stand-in for the browser extension).
// Fills the form LIVE, field by field, from the saved profile. It never logs in, never solves captcha, never presses Submit.
function AS(){
const W={en:{h:'ApplySaathi',fill:'▶ Fill the form live',chk:'Please confirm',miss:'Missing — type it',save:'Save',doing:'Filling',stop:'Stop',files:'Attaching photo & signature',fin:'✅ All filled. Check the review page, press "AI check", then submit yourself.',nof:'Attach your photo and signature, then press Next.',stp:'Stopped. You are in control.'},
hi:{h:'ApplySaathi',fill:'▶ फॉर्म लाइव भरें',chk:'कृपया पुष्टि करें',miss:'जानकारी नहीं है — लिखें',save:'सेव',doing:'भर रहा हूँ',stop:'रोकें',files:'फोटो और हस्ताक्षर लगा रहा हूँ',fin:'✅ सब भर गया। समीक्षा पेज देखें, "AI check" दबाएँ, फिर खुद Submit करें।',nof:'फोटो और हस्ताक्षर लगाएँ, फिर Next दबाएँ।',stp:'रुक गया। कंट्रोल आपके पास है।'},
bn:{h:'ApplySaathi',fill:'▶ ফর্ম লাইভ পূরণ করুন',chk:'অনুগ্রহ করে নিশ্চিত করুন',miss:'তথ্য নেই — লিখুন',save:'সেভ',doing:'পূরণ করছি',stop:'থামান',files:'ছবি ও স্বাক্ষর যোগ করছি',fin:'✅ সব পূরণ হয়েছে। পর্যালোচনা পাতা দেখুন, "AI check" চাপুন, তারপর নিজে Submit করুন।',nof:'ছবি ও স্বাক্ষর যোগ করুন, তারপর Next চাপুন।',stp:'থেমেছি। নিয়ন্ত্রণ আপনার হাতে।'}}[localStorage.as_lang||'en'];
const X={en:{cont:'▶ Continue',again:'↻ Fill again',rv:'Go to Review page',need:'Some fields are empty. Fill them, then press Continue.'},hi:{cont:'▶ आगे भरें',again:'↻ दोबारा भरें',rv:'Review पेज पर जाएँ',need:'कुछ जगह खाली हैं। भरें, फिर "आगे भरें" दबाएँ।'},bn:{cont:'▶ চালিয়ে যান',again:'↻ আবার পূরণ করুন',rv:'Review পাতায় যান',need:'কিছু ঘর খালি। পূরণ করে "চালিয়ে যান" চাপুন।'}}[localStorage.as_lang||'en'];
document.head.insertAdjacentHTML('beforeend','<style>.f.live input,.f.live select{border:3px solid #1b5fd1!important;background:#eef4ff!important;box-shadow:0 0 0 4px #1b5fd133}</style>');
const P=document.getElementById('as'),sleep=ms=>new Promise(r=>setTimeout(r,ms));P.hidden=false;let mn=innerWidth<=900,stop=false;
P.innerHTML=`<b>🤝 ${W.h}</b><button id=am style="float:right;background:#7a8795">—</button><div id=ab><button id=af>${W.fill}</button><div id=ao></div><div id=lv hidden><div style="height:8px;background:#dde;border-radius:9px;margin:8px 0"><i id=pb style="display:block;height:100%;width:0;background:#0e8f6b;border-radius:9px;transition:width .3s"></i></div><div id=st></div><button id=sp style="background:#c93c3c">${W.stop}</button></div><div id=nav hidden><button id=ct>${X.cont}</button><button id=gr style="background:#1b5fd1">${X.rv}</button><button id=ag style="background:#7a8795">${X.again}</button></div></div>`;
const lay=()=>{document.getElementById('ab').hidden=mn;document.getElementById('am').textContent=mn?'+':'—';P.style.width=mn?'auto':(innerWidth>900?'330px':'calc(100% - 24px)');document.body.style.paddingRight=(!mn&&innerWidth>900)?'356px':'0'};
document.getElementById('am').onclick=()=>{mn=!mn;lay()};addEventListener('resize',lay);lay();
document.getElementById('sp').onclick=()=>{stop=true};
const lb=f=>f[1+idx];
async function typeIn(el,v){el.focus();if(el.tagName=='SELECT'||el.type=='date'){await sleep(350);el.value=v;el.dispatchEvent(new Event('change'));return}
 el.value='';for(const ch of String(v)){el.value+=ch;await sleep(String(v).length>16?10:26)}el.dispatchEvent(new Event('change'))}
const $id=i=>document.getElementById(i);let keep=false,running=false;
// Resume position stays in this portal tab. After a full page reload the form may reset,
// so the assistant safely starts from the beginning and refills from the saved profile.
let resumeStep=0,resumeField=0;
const saveResume=()=>{};
const done=msg=>{running=false;$id('st').textContent=msg;$id('sp').hidden=true;$id('nav').hidden=false};
async function live(p){if(running)return;running=true;fromReview=false;$id('nav').hidden=true;$id('sp').hidden=false;const lv=$id('lv'),st=$id('st'),pb=$id('pb');lv.hidden=false;$id('af').hidden=true;stop=false;
 const firstStep=keep?Math.min(resumeStep,3):0;let n=ALL.filter(f=>p[f[0]]).length||1;
 for(let i=firstStep;i<3;i++){show(i);await sleep(350);const fields=FS[i][3],firstField=(i===firstStep&&keep)?Math.min(resumeField,fields.length):0;
  for(let j=firstField;j<fields.length;j++){if(stop){resumeStep=i;resumeField=j;saveResume();return done(W.stp)}const f=fields[j],k=f[0],v=p[k];
   if(!v||(keep&&$id(k).value)){resumeStep=i;resumeField=j+1;saveResume();continue}
   const w=$id('w_'+k),el=$id(k);w.scrollIntoView({block:'center',behavior:'smooth'});w.className='f live';st.textContent=`✍️ ${W.doing}: ${lb(f)}`;await sleep(250);await typeIn(el,v);w.className='f green';pb.style.width=(Math.min(92,((j+1)/Math.max(1,fields.length))*92))+'%';
   resumeStep=i;resumeField=j+1;saveResume();await sleep(160);if(stop){return done(W.stp)}}
  if(!ok(i)){resumeStep=i;resumeField=0;saveResume();return done(X.need)}
  resumeStep=i+1;resumeField=0;saveResume();if(i<2){show(i+1);await sleep(180)}}
 if(stop){saveResume();return done(W.stp)}
 st.textContent='📎 '+W.files;await sleep(350);resumeStep=3;resumeField=0;saveResume();
 const docKeys=['photo','signature'];for(let j=0;j<docKeys.length;j++){if(stop){resumeStep=3;resumeField=j;saveResume();return done(W.stp)}const k=docKeys[j];if(keep&&$id(k).files[0]){resumeField=j+1;saveResume();continue}
  try{const bl=await(await fetch(`/api/file/${M}/${k}`)).blob();if(bl.size&&!bl.type.startsWith('application/json')){const dt=new DataTransfer();dt.items.add(new File([bl],k+'.jpg',{type:bl.type}));const input=$id(k);input.scrollIntoView({block:'center',behavior:'smooth'});input.files=dt.files;input.dispatchEvent(new Event('change'));await sleep(400)}}catch(e){}resumeField=j+1;saveResume()}
 pb.style.width='100%';await sleep(250);show(3);if(ok(3)){show(4);resumeStep=4;resumeField=0;saveResume();done(W.fin)}else{resumeStep=3;resumeField=0;saveResume();done(W.nof)}}
async function start(){if(running)return;const u=await(await fetch('/api/user/'+M)).json(),p=u.profile||{};const out=document.getElementById('ao');out.innerHTML='';let open=0;
 ALL.forEach(f=>{const k=f[0],v=p[k];
  if(k=='category'&&v=='OBC'&&!(keep&&$id(k).value)){open++;out.insertAdjacentHTML('beforeend',`<div>⚠️ ${lb(f)}: ${W.chk} (OBC) <button data-k=category data-v=OBC-A>OBC-A</button><button data-k=category data-v=OBC-B>OBC-B</button></div>`);return}
  if(v||(k=='email'&&p.skip_email)||(keep&&$id(k).value))return;
  open++;out.insertAdjacentHTML('beforeend',`<div>❌ ${lb(f)} — ${W.miss} <input id=in_${k} type="${f[4]||'text'}"> <button data-k=${k}>${W.save}</button></div>`)});
 out.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k,v=b.dataset.v||document.getElementById('in_'+k)?.value;if(!v)return;p[k]=v;
  await fetch('/api/profile',{method:'POST',body:JSON.stringify({mobile:M,profile:p,lang:localStorage.as_lang||'en'})});b.parentElement.remove();if(!out.querySelector('button')){out.innerHTML='';live(p)}};
 if(!open)live(p)}
$id('af').onclick=()=>{keep=false;resumeStep=0;resumeField=0;saveResume();start()};
$id('ct').onclick=()=>{keep=true;start()};
$id('ag').onclick=()=>{keep=false;resumeStep=0;resumeField=0;saveResume();start()};
$id('gr').onclick=()=>{fromReview=false;$id('ao').innerHTML='';show(4);scrollTo({top:0,behavior:'smooth'})};}
