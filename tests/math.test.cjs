const test=require('node:test');
const assert=require('node:assert/strict');
const {compileExpression,compileDefinition,convolve,convolveWhole,parseBound}=require('../math.js');
const formula=expression=>compileDefinition({mode:'formula',expression});
const interval=(low,high,expression='1',outside='0')=>compileDefinition({mode:'intervals',outside,intervals:[{low:String(low),high:String(high),expression,leftClosed:true,rightClosed:true}]});
const near=(actual,expected,tolerance=1e-9)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);

test('parser: potęgi, mnożenie domyślne, stałe i warunki',()=>{
  assert.equal(compileExpression('-t^2')(3),-9);
  assert.equal(compileExpression('2t+1')(3),7);
  near(compileExpression('sin(pi/2)+exp(0)')(0),2);
  assert.equal(compileExpression('abs(t)<1 ? sqrt(1-t^2) : 0')(2),0);
  assert.equal(compileExpression('2^3^2')(0),512);
});
test('g = 1 na [-1,1], poza nim 0',()=>{
  const g=interval(-1,1);
  for(const t of [-1,-.5,0,1])assert.equal(g.fn(t),1);
  for(const t of [-2,-1.01,1.01,4])assert.equal(g.fn(t),0);
  assert.deepEqual(g.breakpoints,[-1,1]);
});
test('otwarte krańce i wzory w wielu przedziałach',()=>{
  const f=compileDefinition({mode:'intervals',outside:'-1',intervals:[
    {low:'0',high:'1',expression:'t^2',leftClosed:true,rightClosed:false},
    {low:'1',high:'2',expression:'2t',leftClosed:true,rightClosed:true}
  ]});
  near(f.fn(.5),.25);assert.equal(f.fn(1),2);assert.equal(f.fn(2),4);assert.equal(f.fn(3),-1);
});
test('nakładające się przedziały: pierwszy pasujący wiersz',()=>{
  const f=compileDefinition({mode:'intervals',outside:'0',intervals:[{low:'0',high:'2',expression:'1'},{low:'1',high:'3',expression:'5'}]});
  assert.equal(f.fn(1.5),1);assert.equal(f.fn(2.5),5);
});
test('nieskończone krańce i stałe matematyczne',()=>{
  assert.equal(parseBound('-inf'),-Infinity);assert.equal(parseBound('∞'),Infinity);near(parseBound('pi/2'),Math.PI/2);
  const f=interval('-inf',0,'-1','1');assert.equal(f.fn(-100),-1);assert.equal(f.fn(100),1);
});
test('splot prostokątów zgadza się z długością przecięcia',()=>{
  const f=interval(-1,1),g=interval(-.5,.5);
  for(const x of [-2,-1.49,-1,-.2,0,.4,1,1.49,1.5,2]){
    const expected=Math.max(0,Math.min(1,x+.5)-Math.max(-1,x-.5));
    near(convolve(f,g,x,-3,3),expected);
  }
});
test('wąski przedział nie znika między próbkami',()=>{
  const f=interval(.1234,.1235),g=interval(-1,1);
  near(convolve(f,g,0,-4,4),.0001,1e-12);
});
test('asymetryczne funkcje: poprawne przesunięcie g(x-t)',()=>{
  const f=formula('exp(-20*(t-1)^2)'),g=formula('exp(-20*(t+0.5)^2)');
  assert.ok(convolve(f,g,.5,-4,4)>100*convolve(f,g,-.5,-4,4));
});
test('splot Gaussów: zgodność ze wzorem analitycznym',()=>{
  const f=formula('exp(-t^2)'),g=formula('exp(-2*t^2)');
  for(const x of [-1,0,1])near(convolve(f,g,x,-6,6),Math.sqrt(Math.PI/3)*Math.exp(-2*x*x/3),1e-8);
});
test('przemienność dla funkcji o nośnikach w zakresie całkowania',()=>{
  const f=interval(-1,.7,'2+t'),g=interval(-.5,1,'1-t/2');
  for(const x of [-1,0,.7,1.5])near(convolve(f,g,x,-4,4),convolve(g,f,x,-4,4));
});
test('walidacja błędnych wzorów i przedziałów',()=>{
  assert.throws(()=>compileExpression('sin('));
  assert.throws(()=>compileExpression('sqrt(t,2)'));
  assert.throws(()=>compileExpression('globalThis.alert(1)'));
  assert.throws(()=>compileDefinition({mode:'intervals',intervals:[{low:'2',high:'1',expression:'1'}]}));
  assert.throws(()=>parseBound('t+1'));
});

test('cała oś: normalizowane jądro nie traci masy przy krawędzi wykresu',()=>{
  const f=formula('t'),g=interval(-.5,.5,'1');
  for(const x of [-100,-4,-3.8,0,3.8,4,100])near(convolveWhole(f,g,x).value,x,1e-8);
  assert.ok(Math.abs(convolve(f,g,4,-4,4)-4)>1);
});
test('cała oś: abs(t) z wąskim jądrem Gaussa zachowuje krańce',()=>{
  const f=formula('abs(t)'),g=formula('exp(-(t/0.2)^2)/(0.2*sqrt(pi))');
  near(convolveWhole(f,g,0).value,.2/Math.sqrt(Math.PI),1e-7);
  for(const x of [-4,-3.5,3.5,4])near(convolveWhole(f,g,x).value,Math.abs(x),1e-7);
});
test('cała oś: ogony Cauchy’ego nie są ucinane',()=>{
  const f=formula('1'),g=formula('1/(pi*(1+t^2))');
  for(const x of [-4,0,4])near(convolveWhole(f,g,x).value,1,1e-7);
});
test('cała oś: rozbieżny splot zgłasza brak stabilnej całki',()=>{
  assert.throws(()=>convolveWhole(formula('1'),formula('1'),0),/całk|zbież|dokład|stabil|oblicze/i);
});
test('cała oś: załamania trójkąta są poprawnie całkowane',()=>{
  const f=formula('max(1-abs(t),0)'),g=interval(-1,1);
  for(const x of [-2,-1.9777777778,-1.3,-.8,0,.8,1.3,1.9777777778,2]){
    const a=Math.abs(x),expected=a>=2?0:a<=1?1-a*a/2:(2-a)**2/2;
    near(convolveWhole(f,g,x).value,expected,1e-8);
  }
});
