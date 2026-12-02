import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import {SparkRenderer,SplatMesh} from './vendor/spark.module.js';

const $ = (selector) => document.querySelector(selector);
const views = globalThis.__offlineViews || await fetch('assets/views.json').then(r => { if(!r.ok) throw Error('No se pudieron cargar las vistas'); return r.json(); });
const info = globalThis.__offlineModel || await fetch('assets/model.json', {cache:'no-store'}).then(r => r.json()).catch(() => ({ready:false}));
let current=0, mode='photos', timer=null, renderer, camera, controls, scene, sculpture, cloud, loading, dirty=true;
let resetTween=null, lastFrameTime=null, photoToken=0, experience='bust';
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const photoCache=new Map();
const photoFadeTimers=new WeakMap();
function removePhoto(img){clearTimeout(photoFadeTimers.get(img));photoFadeTimers.delete(img);img.getAnimations().forEach(animation=>animation.cancel());img.remove();}
function decodedPhoto(index){
  if(!photoCache.has(index)){
    const img=new Image();img.src=views[index].file;
    photoCache.set(index,img.decode().then(()=>img).catch(error=>{photoCache.delete(index);throw error}));
  }
  return photoCache.get(index);
}
function alignPhoto(img){
  if(!img.naturalWidth)return;
  const stage=$('#photo-stage'),style=getComputedStyle(img),view=views[Number(img.dataset.index)];
  const width=stage.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  const height=stage.clientHeight*.98-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
  const scale=Math.min(width/img.naturalWidth,height/img.naturalHeight);
  img.style.transform=`translateX(${(.5-(view?.anchorX??.5))*img.naturalWidth*scale}px)`;
}
async function transitionPhoto(index,immediate=false){
  const token=++photoToken;
  try{await decodedPhoto(index)}catch(error){console.error(error);return}
  if(token!==photoToken)return;
  const existing=$('#main-photo');
  if(Number(existing?.dataset.index)===index){alignPhoto(existing);return;}
  const img=new Image();img.className='photo-layer';img.src=views[index].file;img.dataset.index=index;
  img.alt=`Busto de Perón. ${views[index].label}. Fotografía original ${views[index].source}.`;img.draggable=false;
  const previous=[...$('#photo-layers').children];previous.forEach(old=>old.removeAttribute('id'));
  img.id='main-photo';img.style.opacity=immediate||reduceMotion?'1':'0';$('#photo-layers').append(img);alignPhoto(img);
  if(immediate||reduceMotion){previous.forEach(removePhoto);return;}
  for(const old of previous){
    const opacity=getComputedStyle(old).opacity;clearTimeout(photoFadeTimers.get(old));old.getAnimations().forEach(animation=>animation.cancel());
    const fade=old.animate([{opacity},{opacity:0}],{duration:260,easing:'ease-in-out',fill:'forwards'});
    const cleanup=()=>{if(photoFadeTimers.get(old)===timer)removePhoto(old)};
    const timer=setTimeout(cleanup,300);photoFadeTimers.set(old,timer);
    fade.finished.then(cleanup).catch(()=>{});
  }
  const fade=img.animate([{opacity:0},{opacity:1}],{duration:260,easing:'ease-in-out',fill:'forwards'});
  const finish=()=>{if(img.id==='main-photo'&&photoFadeTimers.get(img)===timer){img.style.opacity='1';clearTimeout(timer);photoFadeTimers.delete(img);fade.cancel()}};
  const timer=setTimeout(finish,300);photoFadeTimers.set(img,timer);fade.finished.then(finish).catch(()=>{});
}

for (const [i,view] of views.entries()) {
  const button=document.createElement('button'); button.className='thumb';
  button.setAttribute('aria-label',`${i+1}. ${view.label}`);
  const image=document.createElement('img');image.src=view.file;image.alt='';image.loading='lazy';
  const number=document.createElement('span');number.textContent=String(i+1).padStart(2,'0');
  button.append(image,number);button.addEventListener('click',()=>{setMode('photos');show(i);stopRotation();});
  $('#filmstrip').append(button);
}
function show(index,immediate=false){
  current=(index+views.length)%views.length;
  transitionPhoto(current,immediate);
  if(mode==='photos') $('#view-counter').textContent=`${String(current+1).padStart(2,'0')} / 14`;
  document.querySelectorAll('.thumb').forEach((b,i)=>{b.classList.toggle('active',i===current);b.setAttribute('aria-pressed',String(i===current));});
}
function stopRotation(){
  clearInterval(timer);timer=null;
  if(controls) controls.autoRotate=false;
  $('#rotate').textContent=mode==='photos'?'↻ Recorrer':'↻ Girar';$('#rotate').setAttribute('aria-pressed','false');
}
async function setMode(next){
  const wasPhoto=mode==='photos';stopRotation();mode=next;const isPhoto=mode==='photos';
  $('#photo-stage').hidden=!isPhoto;$('#model-stage').hidden=isPhoto;$('#reset').hidden=isPhoto;$('#rotate').hidden=false;
  $('#rotate').textContent=isPhoto?'↻ Recorrer':'↻ Girar';
  $('#photo-mode').classList.toggle('active',isPhoto);$('#model-mode').classList.toggle('active',!isPhoto);
  $('#photo-mode').setAttribute('aria-pressed',String(isPhoto));$('#model-mode').setAttribute('aria-pressed',String(!isPhoto));
  $('.model-options').hidden=true;
  $('#view-counter').textContent=isPhoto?`${String(current+1).padStart(2,'0')} / 14`:'ÓRBITA LIBRE';
  $('#interaction-hint').textContent=isPhoto?'Arrastrá para recorrer las 14 fotografías':'Arrastrá para girar · Rueda o pellizco para acercar';
  if(isPhoto){cancelReset();document.querySelectorAll('.photo-layer').forEach(alignPhoto);}
  lastFrameTime=null;
  if(!isPhoto){try{await init3D();resize();if(wasPhoto&&typeof views[current]?.azimuth==='number')resetCamera(true,views[current].azimuth);}catch(e){$('#model-message').textContent='No se pudo abrir el volumen 3D en este navegador. Las 14 fotografías siguen disponibles.';console.error(e);}}
}
$('#photo-mode').addEventListener('click',()=>setMode('photos'));
$('#model-mode').addEventListener('click',()=>setMode('model'));
$('.prev').addEventListener('click',()=>{stopRotation();show(current-1)});
$('.next').addEventListener('click',()=>{stopRotation();show(current+1)});
$('#photo-stage').addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();stopRotation();show(current+(event.key==='ArrowRight'?1:-1))}});
let pointer;
$('#photo-stage').addEventListener('pointerdown',event=>{if(event.target.closest('button'))return;stopRotation();pointer={x:event.clientX,y:event.clientY,id:event.pointerId,index:current};});
window.addEventListener('pointermove',event=>{
  if(!pointer||pointer.id!==event.pointerId||mode!=='photos')return;
  const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
  if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>12){pointer=null;return;}
  const index=((pointer.index-Math.trunc(dx/35))%views.length+views.length)%views.length;
  if(index!==current)show(index);
});
window.addEventListener('pointerup',()=>pointer=null);
window.addEventListener('pointercancel',()=>pointer=null);
window.addEventListener('blur',()=>pointer=null);
$('#rotate').addEventListener('click',()=>{
  if(timer||controls?.autoRotate){stopRotation();return;}
  if(mode==='photos')timer=setInterval(()=>show(current+1),650);
  else{if(!controls)return;cancelReset();controls.autoRotate=true;lastFrameTime=null;dirty=true;}
  $('#rotate').textContent='Ⅱ Pausar';$('#rotate').setAttribute('aria-pressed','true');
});
$('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('.stage-wrap').requestFullscreen();}catch{} resize();});
$('#reset').addEventListener('click',()=>{stopRotation();resetCamera(true)});
$('#wireframe').addEventListener('change',event=>{if(sculpture)sculpture.material.wireframe=event.target.checked;dirty=true});
$('#points').addEventListener('change',event=>{if(cloud)cloud.visible=event.target.checked;dirty=true});
document.addEventListener('visibilitychange',()=>{lastFrameTime=null;if(document.hidden)stopRotation()});

if(info.ready){$('#model-status').textContent=info.label;$('#model-note').textContent=info.note;
  if(info.mesh){$('#download-model').hidden=false;$('#download-model').href=info.download_mesh||info.mesh;$('#download-model').download=info.download_mesh?'Peron_busto360.glb':'Peron_malla_parcial.ply';if(info.download_mesh)$('#download-model').textContent='Descargar modelo GLB ↗';}
} else {$('#model-status').textContent='Reconstrucción incompleta';$('#model-note').textContent='El registro fotográfico está completo. El modelo todavía necesita unir y validar sus vistas; no se presenta como una reproducción terminada.';}
function resize(){document.querySelectorAll('.photo-layer').forEach(alignPhoto);if(!renderer)return;const host=$('#webgl'),width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();dirty=true;}
function cancelReset(){resetTween=null;if(controls)controls.enabled=true;}
function clearInertia(){
  const position=camera.position.clone(),target=controls.target.clone(),damping=controls.enableDamping;
  controls.enableDamping=false;controls.update(0);camera.position.copy(position);controls.target.copy(target);controls.update(0);controls.enableDamping=damping;
}
function resetCamera(animated=false,azimuth=null){
  if(!camera)return;cancelReset();clearInertia();
  const direction=typeof azimuth==='number'?[Math.sin(azimuth*Math.PI/180),0,Math.cos(azimuth*Math.PI/180)]:(info.front||[0,0,1]),destination=new THREE.Vector3(direction[0]*3.9,.1+direction[1]*3.9,direction[2]*3.9);
  if(!animated||reduceMotion){camera.position.copy(destination);controls.target.set(0,0,0);controls.update(0);dirty=true;return;}
  const from=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const to=new THREE.Spherical().setFromVector3(destination);to.theta=from.theta+Math.atan2(Math.sin(to.theta-from.theta),Math.cos(to.theta-from.theta));
  resetTween={start:performance.now(),from,to,target:controls.target.clone(),duration:Math.min(1400,Math.max(450,Math.abs(to.theta-from.theta)/Math.PI*1200))};controls.enabled=false;dirty=true;
}
async function init3D(){
  if(loading)return loading;
  if(!info.ready){$('#model-message').textContent='La reconstrucción todavía está en proceso. Podés recorrer la pieza real en la pestaña Fotografías.';return;}
  loading=(async()=>{
    const host=$('#webgl');scene=new THREE.Scene();scene.background=new THREE.Color('#e7e7df');
    camera=new THREE.PerspectiveCamera(39,1,0.01,100);renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;
    host.append(renderer.domElement);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=!reduceMotion;controls.dampingFactor=.12;controls.rotateSpeed=.55;controls.zoomSpeed=.65;controls.panSpeed=.6;controls.minDistance=1.8;controls.maxDistance=8;controls.autoRotateSpeed=.65;controls.addEventListener('change',()=>dirty=true);
    renderer.domElement.addEventListener('pointerdown',cancelReset,{capture:true});controls.addEventListener('start',stopRotation);
    scene.add(new THREE.HemisphereLight(0xfff7e5,0x67634c,2.3));
    const key=new THREE.DirectionalLight(0xffecd3,2.8);key.position.set(-2,4,5);scene.add(key);
    const rim=new THREE.DirectionalLight(0xf3f7ff,1.7);rim.position.set(3,2,-3);scene.add(rim);
    const spark=new SparkRenderer({renderer});scene.add(spark);
    sculpture=new SplatMesh({url:info.splat,fileType:"ply"});scene.add(sculpture);
    const t=info.transform,a=t.axes,c=t.center,o=t.offset,s=t.scale;
    const matrix=new THREE.Matrix4().set(
      s*a[0][0],s*a[1][0],s*a[2][0],-s*(a[0][0]*c[0]+a[1][0]*c[1]+a[2][0]*c[2]+o[0]),
      s*a[0][1],s*a[1][1],s*a[2][1],-s*(a[0][1]*c[0]+a[1][1]*c[1]+a[2][1]*c[2]+o[1]),
      s*a[0][2],s*a[1][2],s*a[2][2],-s*(a[0][2]*c[0]+a[1][2]*c[1]+a[2][2]*c[2]+o[2]),0,0,0,1);
    sculpture.matrixAutoUpdate=false;sculpture.matrix.copy(matrix);sculpture.updateMatrixWorld(true);
    await sculpture.initialized;
    $('#wireframe').disabled=true;$('#points').disabled=true;
    let settleUntil=performance.now()+5000,lastRenderTime=0;
    controls.addEventListener('change',()=>settleUntil=performance.now()+350);
    resetCamera();resize();new ResizeObserver(resize).observe(host);$('#model-message').textContent='Preparando vista…';
    let slowFrames=0,performanceWindow=performance.now();const qualityWarmup=performance.now()+4000,preferredRatio=Math.min(window.devicePixelRatio,1.5);
    renderer.setAnimationLoop(time=>{
      if(mode!=='model'||document.hidden||experience!=='bust'){lastFrameTime=null;return;}
      const rawDelta=lastFrameTime===null?1/60:(time-lastFrameTime)/1000;
      const delta=Math.min(.05,Math.max(.001,rawDelta));lastFrameTime=time;
      controls.dampingFactor=1-Math.pow(1-.12,delta*60);
      if(resetTween){
        const t=Math.min(1,(time-resetTween.start)/resetTween.duration),ease=t*t*(3-2*t),from=resetTween.from,to=resetTween.to;
        controls.target.copy(resetTween.target).multiplyScalar(1-ease);
        const spherical=new THREE.Spherical(THREE.MathUtils.lerp(from.radius,to.radius,ease),THREE.MathUtils.lerp(from.phi,to.phi,ease),THREE.MathUtils.lerp(from.theta,to.theta,ease));
        camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));camera.lookAt(controls.target);dirty=true;
        if(t===1){cancelReset();clearInertia();}
      }else controls.update(delta);
      if(dirty || time<settleUntil || time-lastRenderTime>120){
        if(rawDelta>.04)slowFrames++;
        if(time-performanceWindow>1500){
          if(time>qualityWarmup){
            const ratio=renderer.getPixelRatio();
            if(slowFrames>8&&ratio>.75){renderer.setPixelRatio(Math.max(.75,ratio*.85));resize();}
            else if(slowFrames<3&&ratio<preferredRatio){renderer.setPixelRatio(Math.min(preferredRatio,ratio/.9));resize();}
          }
          slowFrames=0;performanceWindow=time;
        }
        renderer.render(scene,camera);if(spark.activeSplats>0&&$('#model-message').textContent)$('#model-message').textContent='';lastRenderTime=time;dirty=false;
      }
    });
    window.__viewer={renderer,scene,controls,camera,info,sculpture,spark};
  })();return loading;
}
new ResizeObserver(()=>document.querySelectorAll('.photo-layer').forEach(alignPhoto)).observe($('#photo-stage'));

function setExperience(next){
  experience=next;stopRotation();lastFrameTime=null;
  const avatar=next==='avatar',video=$('#avatar-video');
  $('#bust-panel').hidden=avatar;$('#avatar-panel').hidden=!avatar;
  $('h1 span').textContent=avatar?'Un homenaje en movimiento.':'El busto, en 360°.';
  $('.intro .eyebrow').textContent=avatar?'02 / BUSTO · PRUEBA DE VOZ':'01 / ESCULTURA · ESTUDIO FOTOGRÁFICO';
  $('.intro-note').innerHTML=avatar?'Nuestro busto y la voz que elegimos.<br>Una primera prueba del homenaje.':'La huella del tiempo, la expresión y el volumen.<br>Un recorrido alrededor de la pieza original.';
  for(const name of ['bust','avatar']){
    const button=$('#'+name+'-tab'),active=name===next;
    button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;
  }
  if(avatar){if(!video.dataset.loaded){video.preload='metadata';video.load();video.dataset.loaded='true'}}
  else{video.pause();requestAnimationFrame(resize)}
}
for(const name of ['bust','avatar']){
  const button=$('#'+name+'-tab');button.addEventListener('click',()=>setExperience(name));
  button.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();const next=name==='bust'?'avatar':'bust';setExperience(next);$('#'+next+'-tab').focus()}});
}

show(0,true);window.__study={views,info,setMode,show,setExperience};setMode(info.initial_mode==='model'?'model':'photos');

if(location.hash==='#avatar')setExperience('avatar');
