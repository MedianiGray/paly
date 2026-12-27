const fs = require('fs');
const p = '_local/pages.js';
let t = fs.readFileSync(p, 'utf8');

const D = [
  '(function(){',
  'var p0=__pos(),nn=0,mm=false;K.Input.press("left");',
  'for(var i=0;i<40;i++){K.Clock.tick(K.Clock.step,true);nn++;var pp=__pos();if(Math.hypot(pp.x-p0.x,pp.y-p0.y)>1){mm=true;break;}}',
  'K.Input.release("left");',
  'var lat={steps:nn,ms:+(nn*(1000/120)).toFixed(1),moved:mm};',
  'var seq=[],curve=[],pk=0;',
  'for(var i2=0;i2<48;i2++){__bot(10);var d=__pos();var s=__state();seq.push([Math.round(d.x),Math.round(d.y)]);curve.push([s.kills-pk,Math.round(s.hp),s.chapter,s.inDungeon?1:0]);pk=s.kills;}',
  'var mv=0;for(var j=1;j<=9;j++){if(Math.hypot(seq[j][0]-seq[j-1][0],seq[j][1]-seq[j-1][1])>3)mv++;}',
  'var s2=__state();',
  'var ka=curve.map(function(c){return c[0];});',
  'var maxK=Math.max.apply(null,ka);',
  'var sumK=ka.reduce(function(a,b){return a+b;},0);',
  'var avgK=sumK/ka.length;',
  'var peaks=0,valleys=0;',
  'for(var k=0;k<ka.length;k++){if(ka[k]>=18)peaks++;if(ka[k]<=2)valleys++;}',
  'var hp0=curve[0][1],hp1=curve[curve.length-1][1];',
  'return{',
  'feel:lat,',
  'progress:{ok:mv>=8&&s2.kills>=5,moves:mv,kills:s2.kills,detail:"60 秒位移段 "+mv+"/9，击杀 "+s2.kills+"，章节 "+s2.chapter},',
  'tension:{ok:peaks>=2&&valleys>=3,peaks:peaks,valleys:valleys,maxK:maxK,avgK:+avgK.toFixed(1),hpFrom:hp0,hpTo:hp1,detail:"峰 "+peaks+" 段 / 谷 "+valleys+" 段，单段最高 "+maxK+" 杀，均值 "+avgK.toFixed(1)+"，血量 "+hp0+"→"+hp1},',
  'settle:__settle(),',
  'mode:s2.mode};',
  '})()'
].join('');

const re = /(\n    drive: ')[\s\S]*?(',\n    progress:)/;
if (!re.test(t)) { console.log('NO MATCH'); process.exit(1); }
t = t.replace(re, (m, a, b) => a + D + b);
fs.writeFileSync(p, t);
console.log('drive replaced, len', D.length);
