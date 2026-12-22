const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../data/encartes/revisao-global-v3');
const {poseAt,IDENTITY}=require(path.join(root,'motion.cjs'));
const report=[];
for(const entry of fs.readdirSync(root,{withFileTypes:true})){
 if(!entry.isDirectory())continue;
 const plan=path.join(root,entry.name,'plano.json');if(!fs.existsSync(plan))continue;
 const p=JSON.parse(fs.readFileSync(plan,'utf8'));
 const presets=p.style.animacoes.lista;
 const results={};
 for(const preset of presets){ results[preset]={};
 for(const [fmt,args] of Object.entries(p.formats)){
  const layers=args.elementos.map((e,index)=>({id:e.id,kind:'layer',index,count:args.elementos.length,cx:e.cx,cy:e.cy,still:!!e.parado}));
  const poses=layers.map(e=>({id:e.id,still:e.still,frames:[0,.4,2.3,6.7,10].map(t=>poseAt(preset,e,t,10))}));
  for(const e of poses){
   if(e.still && e.frames.some(x=>JSON.stringify(x)!==JSON.stringify(IDENTITY)))throw Error('static badge moved');
   if(!e.still && e.frames.every(x=>JSON.stringify(x)===JSON.stringify(IDENTITY)))throw Error('floating object did not move');
  }
  const base=[0,.4,2.3,6.7,10].map(t=>poseAt(preset,{kind:'base',index:0,count:1,cx:.5,cy:.5},t,10));
  if(base.some(x=>JSON.stringify(x)!==JSON.stringify(IDENTITY)))throw Error('background moved');
  results[preset][fmt]={baseStatic:true,objects:poses};
 }
 }
 report.push({id:p.theme_id,presets,formats:results});
}
fs.writeFileSync(path.join(root,'animacoes-default.json'),JSON.stringify(report,null,2));
console.log(report.length+' themes, default motion verified');
