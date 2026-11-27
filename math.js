(function (root) {
  'use strict';
  const fnTable = {sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,exp:Math.exp,log:Math.log,ln:Math.log,sqrt:Math.sqrt,abs:Math.abs,min:Math.min,max:Math.max,floor:Math.floor,ceil:Math.ceil,sign:Math.sign,pow:Math.pow};
  function compileExpression(expression) {
      if (!expression.trim() || expression.length>400) throw new Error('Wpisz wzór o długości od 1 do 400 znaków.');
      const raw = expression.replaceAll('π','pi').replaceAll('−','-').replaceAll('·','*').replaceAll('×','*').replaceAll('**','^');
      const tokens=[]; let pos=0;
      while (pos<raw.length) {
        const tail=raw.slice(pos);
        if (/^\s/.test(tail)) {pos++;continue;}
        const number=tail.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
        const name=tail.match(/^[a-zA-Z_][a-zA-Z_0-9]*/);
        const op=tail.match(/^(?:<=|>=|==|!=|&&|\|\||[+\-*/^(),?:<>])/);
        if(number){tokens.push({kind:'number',value:Number(number[0])});pos+=number[0].length;}
        else if(name){tokens.push({kind:'name',value:name[0]});pos+=name[0].length;}
        else if(op){tokens.push({kind:op[0],value:op[0]});pos+=op[0].length;}
        else throw new Error('Nieznany znak „'+raw[pos]+'”. Użyj kropki dziesiętnej i przecinka między argumentami.');
      }
      const ts=[];
      const ends=t=>t&&(t.kind==='number'||t.kind===')'||(t.kind==='name'&&['t','pi','e'].includes(t.value)));
      const starts=t=>t&&(t.kind==='number'||t.kind==='name'||t.kind==='(');
      for(const token of tokens){if(ends(ts[ts.length-1])&&starts(token))ts.push({kind:'*'});ts.push(token);}
      ts.push({kind:'end'}); let index=0;
      const peek=()=>ts[index].kind;
      const take=kind=>{if(peek()===kind){index++;return true;}return false;};
      const need=kind=>{if(!take(kind))throw new Error('Oczekiwano „'+kind+'”.');};
      function atom(){
        const t=ts[index];
        if(t.kind==='number'){index++;return ()=>t.value;}
        if(take('(')){const a=conditional();need(')');return a;}
        if(t.kind==='name'){
          index++;
          if(t.value==='t')return v=>v;
          if(t.value==='pi')return ()=>Math.PI;
          if(t.value==='e')return ()=>Math.E;
          const fun=fnTable[t.value];
          if(!fun)throw new Error('Nieznana nazwa „'+t.value+'”. Zmienną we wzorach jest t.');
          need('(');const args=[];
          if(peek()!==')'){args.push(conditional());while(take(','))args.push(conditional());}
          need(')');
          const required=t.value==='pow'?2:1;
          if((t.value==='min'||t.value==='max')?args.length<1:args.length!==required)throw new Error('Funkcja '+t.value+' wymaga '+(t.value==='min'||t.value==='max'?'co najmniej jednego argumentu':required+' argumentów')+'.');
          return v=>fun(...args.map(a=>a(v)));
        }
        throw new Error('Niepełny wzór przy „'+String(t.value||t.kind)+'”.');
      }
      function power(){let a=atom();if(take('^')){const b=unary(),left=a;a=v=>Math.pow(left(v),b(v));}return a;}
      function unary(){if(take('+'))return unary();if(take('-')){const a=unary();return v=>-a(v);}return power();}
      function mul(){let a=unary();while(peek()==='*'||peek()==='/'){const op=ts[index++].kind,b=unary(),left=a;a=op==='*'?v=>left(v)*b(v):v=>left(v)/b(v);}return a;}
      function add(){let a=mul();while(peek()==='+'||peek()==='-'){const op=ts[index++].kind,b=mul(),left=a;a=op==='+'?v=>left(v)+b(v):v=>left(v)-b(v);}return a;}
      function compare(){let a=add();while(['<','>','<=','>=','==','!='].includes(peek())){const op=ts[index++].kind,b=add(),left=a;a=v=>{const l=left(v),r=b(v);return Number(op==='<'?l<r:op==='>'?l>r:op==='<='?l<=r:op==='>='?l>=r:op==='=='?l===r:l!==r);};}return a;}
      function and(){let a=compare();while(take('&&')){const b=compare(),left=a;a=v=>Number(Boolean(left(v))&&Boolean(b(v)));}return a;}
      function or(){let a=and();while(take('||')){const b=and(),left=a;a=v=>Number(Boolean(left(v))||Boolean(b(v)));}return a;}
      function conditional(){const a=or();if(take('?')){const yes=conditional();need(':');const no=conditional();return v=>a(v)?yes(v):no(v);}return a;}
      const result=conditional();if(peek()!=='end')throw new Error('Nieoczekiwany fragment wzoru.');return result;
    }

  function parseBound(value) {
    const text=String(value).trim().replaceAll('−','-').toLowerCase();
    if(['inf','+inf','infinity','+infinity','∞','+∞'].includes(text))return Infinity;
    if(['-inf','-infinity','-∞'].includes(text))return -Infinity;
    if(!text||/\bt\b/.test(text))throw new Error('Kraniec przedziału musi być stałą, np. -1, pi lub inf.');
    const result=compileExpression(text)(0);
    if(!Number.isFinite(result))throw new Error('Nieprawidłowy kraniec przedziału.');
    return result;
  }

  function compileDefinition(definition) {
    if(!definition||!['formula','intervals'].includes(definition.mode))throw new Error('Wybierz wzór lub przedziały.');
    if(definition.mode==='formula')return {fn:compileExpression(definition.expression),breakpoints:[],support:isZero(definition.expression)?[0,0]:null,definition};
    const rows=definition.intervals||[];
    if(rows.length>50)throw new Error('Maksymalna liczba przedziałów to 50.');
    const intervals=rows.map((row,index)=>{
      try{
        const low=parseBound(row.low),high=parseBound(row.high);
        if(low>=high)throw new Error('Początek przedziału musi być mniejszy od końca.');
        return {low,high,leftClosed:row.leftClosed!==false,rightClosed:row.rightClosed!==false,fn:compileExpression(row.expression)};
      }catch(error){throw new Error('Przedział '+(index+1)+': '+error.message);}
    });
    const outside=compileExpression(definition.outside||'0');
    const active=intervals.filter((_,i)=>!isZero(rows[i].expression));
    const support=isZero(definition.outside||'0')&&active.every(row=>Number.isFinite(row.low)&&Number.isFinite(row.high))
      ?(active.length?[Math.min(...active.map(row=>row.low)),Math.max(...active.map(row=>row.high))]:[0,0]):null;
    return {
      definition,
      support,
      breakpoints:[...new Set(intervals.flatMap(row=>[row.low,row.high]).filter(Number.isFinite))].sort((a,b)=>a-b),
      fn:t=>{
        for(const row of intervals){
          const left=t>row.low||(row.leftClosed&&t===row.low);
          const right=t<row.high||(row.rightClosed&&t===row.high);
          if(left&&right)return row.fn(t);
        }
        return outside(t);
      }
    };
  }

  function isZero(expression){const text=String(expression).trim();return text!==''&&Number(text)===0;}

  const gaussNodes=[.1834346424956498,.525532409916329,.7966664774136267,.9602898564975363];
  const gaussWeights=[.362683783378362,.3137066458778873,.2223810344533745,.1012285362903763];

  function checkedValue(fn,t,name) {
    const value=fn(t);
    if(!Number.isFinite(value)||Math.abs(value)>1e10)throw new Error(name+' nie ma skończonej wartości dla argumentu ≈ '+Number(t.toPrecision(5))+'.');
    return value;
  }

  function convolve(f,g,x,low,high) {
    if(!Number.isFinite(x)||!Number.isFinite(low)||!Number.isFinite(high)||low>=high)throw new Error('Nieprawidłowy zakres całkowania.');
    const cuts=[low,high];
    for(const point of f.breakpoints||[])if(point>low&&point<high)cuts.push(point);
    for(const point of g.breakpoints||[]){const shifted=x-point;if(shifted>low&&shifted<high)cuts.push(shifted);}
    cuts.sort((a,b)=>a-b);
    const boundaries=[...new Set(cuts)];
    const targetStep=(high-low)/64;
    let sum=0;
    for(let k=0;k<boundaries.length-1;k++){
      const from=boundaries[k],to=boundaries[k+1],panels=Math.max(1,Math.ceil((to-from)/targetStep));
      const width=(to-from)/panels;
      for(let panel=0;panel<panels;panel++){
        const center=from+(panel+.5)*width,half=width/2;
        for(let node=0;node<gaussNodes.length;node++){
          const shift=half*gaussNodes[node];
          const t1=center-shift,t2=center+shift;
          const p1=checkedValue(f.fn,t1,'f')*checkedValue(g.fn,x-t1,'g');
          const p2=checkedValue(f.fn,t2,'f')*checkedValue(g.fn,x-t2,'g');
          sum+=half*gaussWeights[node]*(p1+p2);
        }
      }
    }
    if(!Number.isFinite(sum))throw new Error('Całka przekracza zakres obliczeń.');
    return sum;
  }

  function convolveWhole(f,g,x,options={}){
    if(!Number.isFinite(x))throw new Error('Nieprawidłowe przesunięcie x.');
    const tolerance=options.tolerance||1e-8;
    let evaluations=0;
    const product=t=>{
      if(++evaluations>120000)throw new Error('Nie udało się uzyskać stabilnej całki na całej osi. Sprawdź zbieżność splotu.');
      const fv=f.fn(t),gv=g.fn(x-t);
      if(fv===0||gv===0)return 0;
      const value=fv*gv;
      if(!Number.isFinite(value))throw new Error('Nie udało się obliczyć skończonej całki na całej osi dla tych funkcji.');
      return value;
    };
    const gauss=(fn,a,b)=>{
      const center=(a+b)/2,half=(b-a)/2;let value=0,absolute=0;
      for(let j=0;j<gaussNodes.length;j++){
        const offset=half*gaussNodes[j],v1=fn(center-offset),v2=fn(center+offset);
        if(!Number.isFinite(v1)||!Number.isFinite(v2))throw new Error('Całka nie jest numerycznie stabilna.');
        value+=gaussWeights[j]*(v1+v2);absolute+=gaussWeights[j]*(Math.abs(v1)+Math.abs(v2));
      }
      return {value:value*half,absolute:absolute*half,error:0};
    };
    const add=(a,b)=>({value:a.value+b.value,absolute:a.absolute+b.absolute,error:a.error+b.error});
    const adaptive=(fn,a,b,tol,depth=26)=>{
      if(a===b)return {value:0,absolute:0,error:0};
      const coarse=gauss(fn,a,b),middle=(a+b)/2;
      const fine=add(gauss(fn,a,middle),gauss(fn,middle,b));
      const error=Math.max(Math.abs(fine.value-coarse.value),Math.abs(fine.absolute-coarse.absolute));
      if(error<=tol*(1+fine.absolute))return {...fine,error};
      if(depth===0)throw new Error('Nie uzyskano wymaganej dokładności całki. Splot może być rozbieżny.');
      return add(adaptive(fn,a,middle,tol/2,depth-1),adaptive(fn,middle,b,tol/2,depth-1));
    };
    const anchors=[0,x,...(f.breakpoints||[]),...(g.breakpoints||[]).map(point=>x-point)];
    let low=f.support?f.support[0]:-Infinity,high=f.support?f.support[1]:Infinity;
    if(g.support){low=Math.max(low,x-g.support[1]);high=Math.min(high,x-g.support[0]);}
    if(low>=high)return {value:0,absolute:0,error:0,exactSupport:true};
    const compact=Number.isFinite(low)&&Number.isFinite(high);
    if(!compact){low=Math.min(...anchors)-4;high=Math.max(...anchors)+4;}
    const cuts=[...new Set([low,high,...anchors.filter(v=>v>low&&v<high)])].sort((a,b)=>a-b);
    let result={value:0,absolute:0,error:0};
    for(let j=0;j<cuts.length-1;j++){
      const a=cuts[j],b=cuts[j+1],count=Math.min(64,Math.max(1,Math.ceil(b-a)));
      for(let i=0;i<count;i++)result=add(result,adaptive(product,a+(b-a)*i/count,a+(b-a)*(i+1)/count,tolerance/(cuts.length*count)));
    }
    if(!compact){
      const limits=[0,.5,.9,.99,1];
      for(const direction of [-1,1]){
        const edge=direction<0?low:high;
        const tail=u=>{const remaining=1-u;return product(edge+direction*u/remaining)/(remaining*remaining);};
        for(let j=0;j<limits.length-1;j++)result=add(result,adaptive(tail,limits[j],limits[j+1],tolerance/16));
      }
    }
    if(!Number.isFinite(result.value)||!Number.isFinite(result.absolute))throw new Error('Nie uzyskano skończonej całki.');
    return {...result,exactSupport:compact};
  }

  const api={compileExpression,compileDefinition,parseBound,checkedValue,convolve,convolveWhole};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ConvolutionMath=api;
})(globalThis);
