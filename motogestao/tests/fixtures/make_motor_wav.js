// gera um WAV de motor monocilíndrico em marcha lenta (1400 rpm) com 20% de falhas
const fs=require('fs');const sr=22050,sec=8,n=sr*sec,x=new Float32Array(n);
let s=7;const r=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296*2-1;};
for(let i=0;i<n;i++)x[i]=0.01*r();
const f=1400/120;let t=0.05,k=0;
while(t<sec){const st=Math.floor(t*sr);let lp=0;if(((k*7919)%100)/100>=0.2)for(let j=0;j<sr*0.03&&st+j<n;j++){lp=lp*0.85+0.15*r();x[st+j]+=0.35*Math.exp(-j/(sr*0.006))*(0.6*Math.sin(2*Math.PI*180*j/sr)+1.2*lp);}t+=1/f*(1+0.02*r());k++;}
const b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
for(let i=0;i<n;i++)b.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(x[i]*32767))),44+i*2);
fs.writeFileSync(process.argv[2],b);
