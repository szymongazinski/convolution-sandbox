(function () {
  'use strict';
  const root=document.getElementById('convolution-sandbox');
  const q=selector=>root.querySelector(selector);
  const math=globalThis.ConvolutionMath;
  const ui={form:q('#functions-form'),low:q('#range-low'),high:q('#range-high'),tLow:q('#t-range-low'),tHigh:q('#t-range-high'),tRange:q('#t-view-range'),xRange:q('#x-view-range'),outside:q('#outside-note'),preset:q('#preset'),error:q('#error'),slider:q('#x-slider'),x:q('#x-value'),play:q('#play'),area:q('#area-value'),integral:q('#integral-value'),domain:q('#integration-domain'),status:q('#status'),dirty:q('#dirty-hint')};
  const svgNS='http://www.w3.org/2000/svg';
  const fm=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:3,minimumFractionDigits:3});
  const fx=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2,minimumFractionDigits:2});
  const tickFormat=n=>new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2}).format(Math.abs(n)<1e-10?0:n);
  const STORAGE_KEY='convolution-sandbox-v1';
  const state={low:-4,high:4,tLow:-8,tHigh:8,x:-.8,running:false,ready:false,last:0,raf:0,F:null,G:null,curve:[],scale:{},plots:{},elapsed:0,applied:null,results:new Map()};
  let rowId=0,completionId=0;
  const attachedInputs=new WeakSet();
  const suggestions=[
    ['sin','sin(t)','sinus'],['cos','cos(t)','cosinus'],['tan','tan(t)','tangens'],
    ['exp','exp(t)','funkcja wykładnicza'],['sqrt','sqrt(t)','pierwiastek'],['abs','abs(t)','wartość bezwzględna'],
    ['min','min(a, b)','minimum'],['max','max(a, b)','maksimum'],['log','log(t)','logarytm naturalny'],
    ['ln','ln(t)','logarytm naturalny'],['pow','pow(t, n)','potęga'],['floor','floor(t)','część całkowita w dół'],
    ['ceil','ceil(t)','część całkowita w górę'],['sign','sign(t)','znak'],['asin','asin(t)','arcus sinus'],
    ['acos','acos(t)','arcus cosinus'],['atan','atan(t)','arcus tangens'],
    ['pi','pi','liczba π'],['e','e','liczba e'],['t','t','zmienna']
  ];

  function attachAutocomplete(input){
    if(attachedInputs.has(input))return;attachedInputs.add(input);
    const container=input.closest('.expression-field');
    const popup=document.createElement('div');popup.className='suggestions';popup.hidden=true;popup.id='completion-'+(++completionId);popup.setAttribute('role','listbox');popup.setAttribute('aria-label','Podpowiedzi składni');container.append(popup);
    input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',popup.id);input.setAttribute('aria-expanded','false');
    let options=[],active=0,start=0,end=0;
    const close=()=>{popup.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');};
    function highlight(){for(const [i,option] of [...popup.children].entries())option.setAttribute('aria-selected',String(i===active));if(popup.children[active])input.setAttribute('aria-activedescendant',popup.children[active].id);}
    function insert(index){
      const name=options[index][0],isFunction=!['t','pi','e'].includes(name),suffix=input.value.slice(end),hasBrackets=suffix.startsWith('(');
      const insertion=name+(isFunction&&!hasBrackets?'()':'');
      input.value=input.value.slice(0,start)+insertion+suffix;
      const caret=start+name.length+(isFunction?1:0);
      close();input.focus();input.setSelectionRange(caret,caret);input.dispatchEvent(new Event('input',{bubbles:true}));close();
    }
    function refresh(){
      const caret=input.selectionStart??input.value.length;
      const before=input.value.slice(0,caret),prefix=before.match(/[a-zA-Z_]+$/);
      if(!prefix){close();return;}
      start=caret-prefix[0].length;end=caret+(input.value.slice(caret).match(/^[a-zA-Z_]*/)||[''])[0].length;
      options=suggestions.filter(s=>s[0].startsWith(prefix[0].toLowerCase())).slice(0,7);active=0;
      if(!options.length){close();return;}
      popup.replaceChildren();
      options.forEach((item,index)=>{
        const option=document.createElement('div');option.className='suggestion';option.id=popup.id+'-'+index;option.setAttribute('role','option');
        const name=document.createElement('span');name.className='suggestion-name';name.textContent=item[1];
        const detail=document.createElement('span');detail.className='suggestion-description';detail.textContent=item[2];option.append(name,detail);
        option.addEventListener('pointerdown',event=>{event.preventDefault();insert(index);});popup.append(option);
      });
      popup.hidden=false;input.setAttribute('aria-expanded','true');highlight();
    }
    input.addEventListener('input',refresh);
    input.addEventListener('keydown',event=>{
      if(popup.hidden)return;
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();active=(active+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;highlight();}
      else if(event.key==='Enter'||event.key==='Tab'){event.preventDefault();insert(active);}
      else if(event.key==='Escape'){event.preventDefault();close();}
    });
    input.addEventListener('blur',close);
  }

  function stop(save=true){state.running=false;state.last=0;cancelAnimationFrame(state.raf);ui.play.textContent=state.x>=state.high-1e-8?'Odtwórz ponownie':'Odtwórz';if(save&&state.ready){announce();persist();}}
  function markDirty(){stop(false);ui.dirty.hidden=false;ui.play.disabled=true;ui.preset.value='custom';}
  function syncMode(name){const intervals=q('[data-mode="'+name+'"]').value==='intervals';q('[data-formula="'+name+'"]').hidden=intervals;q('[data-pieces="'+name+'"]').hidden=!intervals;}
  function addPiece(name,piece={low:'-1',high:'1',expression:'1',leftClosed:true,rightClosed:true},dirty=true){
    const rows=q('[data-rows="'+name+'"]');if(rows.children.length>=50)return;
    const id=name+'-piece-'+(++rowId),row=document.createElement('div');row.className='piece-row';row.dataset.piece='';
    function textField(title,key,value,isExpression){
      const wrap=document.createElement('div');wrap.className=isExpression?'expression-field piece-value':'piece-bound';
      const label=document.createElement('label');label.htmlFor=id+'-'+key;label.textContent=title;
      const input=document.createElement('input');input.type='text';input.id=id+'-'+key;input.dataset[key]='';input.value=String(value);input.spellcheck=false;input.autocomplete='off';if(isExpression)input.className='math-input';
      wrap.append(label,input);row.append(wrap);input.addEventListener('input',markDirty);if(isExpression)attachAutocomplete(input);
    }
    textField('Od','low',piece.low,false);textField('Do','high',piece.high,false);textField('Wartość / wzór','value',piece.expression,true);
    const footer=document.createElement('div');footer.className='piece-footer';const checks=document.createElement('div');checks.className='piece-options';
    for(const [key,labelText] of [['leftClosed','Lewy kraniec'],['rightClosed','Prawy kraniec']]){
      const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=piece[key]!==false;input.dataset[key]='';input.addEventListener('change',markDirty);label.append(input,document.createTextNode(labelText));checks.append(label);
    }
    const remove=document.createElement('button');remove.type='button';remove.className='button small remove-piece';remove.textContent='Usuń';remove.setAttribute('aria-label','Usuń ten przedział funkcji '+name);remove.addEventListener('click',()=>{row.remove();markDirty();});footer.append(checks,remove);row.append(footer);rows.append(row);if(dirty)markDirty();
  }
  function readDefinition(name){
    return {
      mode:q('[data-mode="'+name+'"]').value,
      expression:q('[data-expression="'+name+'"]').value,
      outside:q('[data-outside="'+name+'"]').value,
      intervals:[...q('[data-rows="'+name+'"]').children].map(row=>({low:row.querySelector('[data-low]').value,high:row.querySelector('[data-high]').value,expression:row.querySelector('[data-value]').value,leftClosed:row.querySelector('[data-left-closed]').checked,rightClosed:row.querySelector('[data-right-closed]').checked}))
    };
  }
  function writeDefinition(name,definition){
    q('[data-mode="'+name+'"]').value=definition.mode;
    q('[data-expression="'+name+'"]').value=definition.expression||'0';q('[data-outside="'+name+'"]').value=definition.outside||'0';
    q('[data-rows="'+name+'"]').replaceChildren();for(const row of definition.intervals||[])addPiece(name,row,false);syncMode(name);
  }
  const formula=expression=>({mode:'formula',expression,intervals:[],outside:'0'});
  const interval=(low,high,expression='1')=>({mode:'intervals',expression:'0',outside:'0',intervals:[{low:String(low),high:String(high),expression,leftClosed:true,rightClosed:true}]});
  const presets={
    interval:{f:formula('max(1-abs(t),0)'),g:interval(-1,1),low:-4,high:4},
    average:{f:formula('max(1-abs(t),0)'),g:interval(-.8,.8,'1/1.6'),low:-4,high:4},
    bumps:{f:formula('max(1-abs(t),0)'),g:formula('exp(-8*(t+0.4)^2)+0.65*exp(-14*(t-0.65)^2)'),low:-4,high:4},
    boxes:{f:interval(-1,1),g:interval(-.5,.5),low:-3,high:3},
    gauss:{f:formula('exp(-t^2)'),g:formula('exp(-2*t^2)'),low:-4,high:4}
  };
  function persist(){if(!state.applied)return;try{localStorage.setItem(STORAGE_KEY,JSON.stringify({...state.applied,x:state.x,version:2}));}catch(_){}}
  function announce(){ui.status.textContent='x = '+fx.format(state.x)+'; całka = '+fm.format(integrate(state.x));}
  function resultFor(F,G,x,cache){if(!cache.has(x))cache.set(x,math.convolveWhole(F,G,x));return cache.get(x);}
  function integrate(x){return resultFor(state.F,state.G,x,state.results).value;}
  function scale(values){let lo=Math.min(0,...values),hi=Math.max(0,...values);if(hi-lo<1e-8){lo=-.5;hi=.5;}const pad=(hi-lo)*.15;return[lo-pad,hi+pad];}
  function positions(low,high,breakpoints=[],count=620){
    const result=Array.from({length:count+1},(_,i)=>low+(high-low)*i/count),epsilon=(high-low)*1e-8;
    for(const point of breakpoints)if(point>=low&&point<=high){for(const v of [point-epsilon,point,point+epsilon])if(v>=low&&v<=high)result.push(v);}
    return [...new Set(result)].sort((a,b)=>a-b);
  }
  function viewData(F,G,low,high,tLow,tHigh,cache){
    for(const [a,b] of [[low,high],[tLow,tHigh]])if(!Number.isFinite(a)||!Number.isFinite(b)||b-a<1e-6||b-a>10000)throw new Error('Nieprawidłowy zakres osi: szerokość musi wynosić od 0,000001 do 10 000.');
    const fValues=positions(tLow,tHigh,F.breakpoints,700).map(t=>math.checkedValue(F.fn,t,'f'));
    const gValues=positions(low-tHigh,high-tLow,G.breakpoints,700).map(t=>math.checkedValue(G.fn,t,'g'));
    const curve=Array.from({length:361},(_,i)=>{const x=low+(high-low)*i/360;return[x,resultFor(F,G,x,cache).value];});
    const bound=Math.max(...fValues.map(Math.abs))*Math.max(...gValues.map(Math.abs));
    const negative=fValues.some(v=>v<0)||gValues.some(v=>v<0);
    return {curve,scale:{f:scale(fValues),g:scale(gValues),p:scale(negative?[-bound,bound]:[0,bound]),c:scale(curve.map(p=>p[1]))}};
  }
  function syncRanges(){
    ui.low.value=state.low;ui.high.value=state.high;ui.tLow.value=state.tLow;ui.tHigh.value=state.tHigh;
    ui.slider.min=state.low;ui.slider.max=state.high;ui.slider.step=(state.high-state.low)/2000;ui.slider.value=state.x;
    ui.tRange.textContent='['+tickFormat(state.tLow)+'; '+tickFormat(state.tHigh)+']';ui.xRange.textContent='['+tickFormat(state.low)+'; '+tickFormat(state.high)+']';
    ui.domain.textContent='Całkowanie po całej osi t ∈ ℝ';
  }
  function zoom(axis,factor){
    if(!state.ready)return;stop(false);
    try{
      let {low,high,tLow,tHigh}=state;
      if(axis==='x'){const half=(high-low)*factor/2;low=state.x-half;high=state.x+half;}
      else{const half=(tHigh-tLow)*factor/2;tLow=state.x-half;tHigh=state.x+half;}
      const data=viewData(state.F,state.G,low,high,tLow,tHigh,state.results);
      Object.assign(state,{low,high,tLow,tHigh,...data});Object.assign(state.applied,{low,high,tLow,tHigh});syncRanges();layout();announce();persist();ui.error.hidden=true;
    }catch(error){ui.error.textContent=error.message;ui.error.hidden=false;}
  }
  function apply(save=true){
    stop(false);ui.error.hidden=true;
    try{
      const low=Number(ui.low.value),high=Number(ui.high.value),tLow=Number(ui.tLow.value),tHigh=Number(ui.tHigh.value);
      const f=readDefinition('f'),g=readDefinition('g');let F,G;
      try{F=math.compileDefinition(f);}catch(error){throw new Error('f: '+error.message);}
      try{G=math.compileDefinition(g);}catch(error){throw new Error('g: '+error.message);}
      const results=new Map(),data=viewData(F,G,low,high,tLow,tHigh,results);
      Object.assign(state,{F,G,low,high,tLow,tHigh,results,...data,ready:true,applied:{f,g,low,high,tLow,tHigh}});
      state.x=Math.max(low,Math.min(high,state.x));syncRanges();
      ui.dirty.hidden=true;ui.play.disabled=false;q('.plots').hidden=false;layout();if(save){announce();persist();}return true;
    }catch(error){ui.error.textContent=error.message;ui.error.hidden=false;ui.play.disabled=true;q('.plots').hidden=true;ui.outside.hidden=true;return false;}
  }

    function element(tag,attributes,text){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attributes||{}))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
    function path(points,p){let d='';for(const point of points){const y=point[1];if(!Number.isFinite(y)){d+=' ';continue;}d+=(d&&d.trim()?'L':'M')+p.sx(point[0]).toFixed(2)+','+p.sy(y).toFixed(2);}return d;}
    function ticks(a,b,n){const step=(b-a)/n,p=Math.pow(10,Math.floor(Math.log10(step))),s=step/p;const nice=(s<=1?1:s<=2?2:s<=2.5?2.5:s<=5?5:10)*p;const out=[];for(let t=Math.ceil(a/nice)*nice;t<=b+nice*1e-8;t+=nice)out.push(Math.abs(t)<nice*1e-8?0:t);return out;}
    function buildPlot(name,height){
      const svg=q('[data-plot="'+name+'"]'),width=Math.max(240,svg.parentElement.clientWidth),left=38,right=15,top=14,bottom=30;
      const [ymin,ymax]=state.scale[name],W=width-left-right,H=height-top-bottom;
      const axisLow=name==='c'?state.low:state.tLow,axisHigh=name==='c'?state.high:state.tHigh;
      svg.replaceChildren();svg.setAttribute('height',height);svg.setAttribute('viewBox','0 0 '+width+' '+height);
      const p={svg,width,height,left,right,top,bottom,tickLabels:[],sx:v=>left+(v-axisLow)/(axisHigh-axisLow)*W,sy:v=>top+(ymax-v)/(ymax-ymin)*H};
      const title=element('title',{},name==='c'?'Cały wykres splotu i wartość dla bieżącego x':name==='f'?'f(t)':name==='g'?'g(x−t)':'f(t)g(x−t) i pole ze znakiem');svg.append(title);
      const clipId='ce-clip-'+name+'-v1';const defs=element('defs');const clip=element('clipPath',{id:clipId});clip.append(element('rect',{x:left,y:top,width:W,height:H}));defs.append(clip);svg.append(defs);
      const y0=p.sy(0),x0=p.sx(Math.max(axisLow,Math.min(axisHigh,0)));
      svg.append(element('line',{x1:left,y1:y0,x2:width-right,y2:y0,class:'axis'}));
      svg.append(element('line',{x1:x0,y1:top,x2:x0,y2:height-bottom,class:'axis'}));
      for(const t of ticks(axisLow,axisHigh,width<350?3:5)){
        const px=p.sx(t);svg.append(element('line',{x1:px,y1:y0-3,x2:px,y2:y0+3,class:'axis'}));
        const label=element('text',{x:px,y:height-9,'text-anchor':'middle',class:'text-small'},tickFormat(t));svg.append(label);p.tickLabels.push({element:label,x:px});
      }
      for(const t of ticks(ymin,ymax,name==='c'?4:2)){
        if(Math.abs(t)<1e-10)continue;
        const py=p.sy(t);svg.append(element('text',{x:left-7,y:py+4,'text-anchor':'end',class:'text-small'},tickFormat(t)));
      }
      svg.append(element('text',{x:width-right+1,y:Math.max(top+12,y0-8),'text-anchor':'end',class:'direct'},name==='c'?'x':'t'));
      const marks=element('g',{'clip-path':'url(#'+clipId+')'});svg.append(marks);
      p.area=element('path',{class:'area'});p.negative=element('path',{class:'area-negative'});
      p.curve=element('path',{class:'curve '+(name==='f'?'f-line':name==='g'?'g-line':'p-line')});
      p.guide=element('line',{class:'guide'});p.horizontal=element('line',{class:'guide'});p.dot=element('circle',{r:5,class:'dot'});
      if(name==='p')marks.append(p.area,p.negative);
      marks.append(p.curve);
      if(name==='c')marks.append(p.guide,p.horizontal,p.dot);
      if(name==='g'){
        p.marker=element('path',{class:'marker'});svg.append(p.marker);
        p.markText=element('text',{'text-anchor':'middle',class:'text-small direct'});svg.append(p.markText);
      }
      const count=600;
      if(name==='f')p.curve.setAttribute('d',path(positions(state.tLow,state.tHigh,state.F.breakpoints,count).map(t=>[t,state.F.fn(t)]),p));
      if(name==='c')p.curve.setAttribute('d',path(state.curve,p));
      return p;
    }
    function layout(){if(!state.ready)return;const wide=window.innerWidth>760;state.plots={f:buildPlot('f',145),g:buildPlot('g',145),p:buildPlot('p',145),c:buildPlot('c',wide?481:265)};update();}
    function update(){
      if(!state.ready)return;
      const x=state.x,pointsG=[],pointsP=[],count=800;
      const cuts=[...state.F.breakpoints,...state.G.breakpoints.map(b=>x-b)];
      for(const t of positions(state.tLow,state.tHigh,cuts,count)){const g=state.G.fn(x-t);pointsG.push([t,g]);pointsP.push([t,state.F.fn(t)*g]);}
      const {g,p,c}=state.plots;
      if(!g)return;
      g.curve.setAttribute('d',path(pointsG,g));p.curve.setAttribute('d',path(pointsP,p));
      const area=positive=>{const a=[[state.tLow,0],...pointsP.map(v=>[v[0],positive?Math.max(0,v[1]):Math.min(0,v[1])]),[state.tHigh,0]];return path(a,p)+'Z';};
      p.area.setAttribute('d',area(true));p.negative.setAttribute('d',area(false));
      const gx=g.sx(x),gy=g.sy(0);
      g.marker.setAttribute('d','M'+gx+','+(gy+4)+'l-4,7h8Z');
      g.markText.setAttribute('x',gx);g.markText.setAttribute('y',g.height-8);g.markText.textContent='x';
      const markerVisible=x>=state.tLow&&x<=state.tHigh;g.marker.setAttribute('visibility',markerVisible?'visible':'hidden');g.markText.setAttribute('visibility',markerVisible?'visible':'hidden');
      for(const tick of g.tickLabels)tick.element.setAttribute('visibility',Math.abs(tick.x-gx)<18?'hidden':'visible');
      const whole=resultFor(state.F,state.G,x,state.results),value=whole.value,cx=c.sx(x),cy=c.sy(value),zero=c.sy(0),axis=c.sx(Math.max(state.low,Math.min(state.high,0)));
      for(const [k,v] of Object.entries({x1:cx,y1:zero,x2:cx,y2:cy}))c.guide.setAttribute(k,v);
      for(const [k,v] of Object.entries({x1:axis,y1:cy,x2:cx,y2:cy}))c.horizontal.setAttribute(k,v);
      c.dot.setAttribute('cx',cx);c.dot.setAttribute('cy',cy);
      ui.x.textContent=fx.format(x);ui.slider.value=x;ui.area.textContent=fm.format(value);ui.integral.textContent=fm.format(value);
      let visibleAbsolute=0;for(let i=1;i<pointsP.length;i++)visibleAbsolute+=(pointsP[i][0]-pointsP[i-1][0])*(Math.abs(pointsP[i][1])+Math.abs(pointsP[i-1][1]))/2;
      ui.outside.hidden=whole.absolute-visibleAbsolute<=Math.max(1e-5,whole.absolute*.005);
    }

  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function frame(time){
    if(!state.running)return;
    const dt=state.last?Math.min((time-state.last)/1000,.08):0;state.last=time;state.elapsed+=dt;
    const span=state.high-state.low;
    try{
      if(reduced.matches){if(state.elapsed>=.45){state.x=Math.min(state.high,state.x+span/24);state.elapsed=0;update();}}
      else{state.x=Math.min(state.high,state.x+span*dt/16);update();}
    }catch(error){stop(false);ui.error.textContent=error.message;ui.error.hidden=false;return;}
    if(state.x>=state.high-1e-9){state.x=state.high;update();stop();return;}
    state.raf=requestAnimationFrame(frame);
  }

  for(const name of ['f','g']){
    q('[data-mode="'+name+'"]').addEventListener('change',()=>{syncMode(name);markDirty();});
    q('[data-add="'+name+'"]').addEventListener('click',()=>addPiece(name));
    for(const field of [q('[data-expression="'+name+'"]'),q('[data-outside="'+name+'"]')]){field.addEventListener('input',markDirty);attachAutocomplete(field);}
  }
  for(const field of [ui.low,ui.high,ui.tLow,ui.tHigh])field.addEventListener('input',markDirty);
  for(const button of root.querySelectorAll('[data-zoom]'))button.addEventListener('click',()=>zoom(button.dataset.zoom,Number(button.dataset.factor)));
  ui.form.addEventListener('submit',event=>{event.preventDefault();apply();});
  ui.preset.addEventListener('change',()=>{const preset=presets[ui.preset.value];if(!preset)return;writeDefinition('f',preset.f);writeDefinition('g',preset.g);ui.low.value=preset.low;ui.high.value=preset.high;ui.tLow.value=preset.low-4;ui.tHigh.value=preset.high+4;state.x=-.8;apply();});
  ui.slider.addEventListener('input',()=>{stop(false);state.x=Number(ui.slider.value);try{update();}catch(error){ui.error.textContent=error.message;ui.error.hidden=false;}});
  ui.slider.addEventListener('change',()=>{announce();persist();});
  ui.play.addEventListener('click',()=>{if(!state.ready)return;if(state.running){stop();return;}if(state.x>=state.high-1e-8)state.x=state.low;state.running=true;state.last=0;state.elapsed=0;ui.play.textContent='Pauza';state.raf=requestAnimationFrame(frame);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.running)stop();});

  let saved=null;
  try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(value&&[1,2].includes(value.version)&&value.f&&value.g&&Number.isFinite(value.low)&&Number.isFinite(value.high)&&value.low<value.high)saved=value;}catch(_){}
  const initial=saved||presets.interval;
  writeDefinition('f',initial.f);writeDefinition('g',initial.g);ui.low.value=initial.low;ui.high.value=initial.high;ui.tLow.value=initial.tLow??initial.low-4;ui.tHigh.value=initial.tHigh??initial.high+4;if(Number.isFinite(initial.x))state.x=initial.x;if(saved)ui.preset.value='custom';
  apply(false);
  const observer=new ResizeObserver(()=>layout());observer.observe(q('.plots'));
})();
