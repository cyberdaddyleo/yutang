// Stroke recipes for the welcome fish, and one koi used in the demo film (board coordinates 900 x 600, head to the left).
// author.cjs replays them with the studio's own brush.
const C={zhusha:'#d2402c',yanzhi:'#a82d4a',shuhong:'#f0716b',tenghuang:'#f4b52a',zheshi:'#a4603a',jin:'#d9a94a',shilv:'#2a9d7f',sanlv:'#8fcfa8',shiqing:'#1f7fb5',huaqing:'#27466e',dianlan:'#5b6fc0',zi:'#7c5aa6',mo:'#1d1c1b',danmo:'#7b7a78',bai:'#fbf8ef',fen:'#f6c9cf'};
const T={
 goldfish:['M190 310 C190 215 300 165 400 180 C500 195 560 250 570 300 C560 365 500 420 400 432 C300 440 190 400 190 310 Z','M560 280 C640 170 760 150 800 190 C760 240 720 285 690 300','M560 325 C640 440 760 465 800 420 C760 370 720 320 690 300','M570 300 L690 300','M330 182 C370 105 470 110 500 205','M360 428 C350 480 410 500 440 428'],
 fish:['M170 300 C200 200 420 160 590 262 L735 175 C712 262 712 338 735 425 L590 338 C420 440 200 400 170 300 Z','M330 205 C385 135 470 140 520 222','M360 392 C378 452 440 455 462 386','M285 240 C312 285 312 318 284 362'],
 puffer:['M210 300 C210 190 320 140 450 150 C580 160 660 230 660 300 C660 370 580 440 450 450 C320 460 210 410 210 300 Z','M655 300 L760 245 C745 285 745 315 760 355 Z','M430 300 C470 270 520 285 520 320 C500 345 455 340 430 300 Z'],
 tadpole:['M200 300 C200 235 260 200 330 205 C400 210 440 255 440 300 C440 345 400 390 330 395 C260 400 200 365 200 300 Z','M430 300 C520 262 580 338 660 312 C720 292 760 300 810 318'],
 koi:['M120 300 C150 235 330 205 520 240 C600 255 660 275 690 290 L800 215 C785 275 785 325 800 385 L690 312 C660 330 600 350 520 362 C330 395 150 365 120 300 Z','M140 318 C120 345 112 362 122 380','M165 330 C150 356 150 374 160 388','M330 222 C400 170 500 180 560 245','M300 350 C290 400 340 425 380 372'],
};
// each step: ['trace', path, tool, color, size, opacity, speed] | ['line', [[x,y]...], tool, color, size, opacity, speed] | ['fill', x, y, color, opacity]
const ring=(cx,cy,r,n=14)=>Array.from({length:n+1},(_,i)=>[cx+Math.cos(i/n*6.283)*r,cy+Math.sin(i/n*6.283)*r]);
const FISH={
 // 丹顶金鱼: white body, a red cap from brow to tail root, flowing red tail
 zhu:{name:'阿朱',eye:[262,292],eyeStyle:'圆睛',eyeSize:19,steps:[
  ['trace',T.goldfish[0],'brush',C.yanzhi,7,1,9],['fill',380,340,C.bai,1],
  ['line',[[196,326],[236,300],[300,282],[380,276],[460,282],[530,296],[566,300]],'brush',C.zhusha,6,1,9],['fill',380,230,C.zhusha,1],
  ['trace',T.goldfish[1],'brush',C.zhusha,8,1,11],['trace',T.goldfish[2],'brush',C.zhusha,8,1,11],['trace',T.goldfish[3],'brush',C.zhusha,6,1,9],
  ['fill',680,240,C.shuhong,.95],['fill',680,360,C.shuhong,.95],
  ['trace',T.goldfish[4],'brush',C.zhusha,8,1,10],['fill',420,165,C.shuhong,.95],
  ['trace',T.goldfish[5],'brush',C.zhusha,7,1,10],['fill',398,462,C.shuhong,.95],
  ['line',[[250,250],[320,222],[400,212],[480,232]],'wash',C.yanzhi,16,.55,4],
  ['line',[[240,320],[330,300],[430,296],[520,306]],'wash',C.fen,12,.7,4],
  ...[[590,292,770,196],[596,296,790,224],[600,300,760,262],[596,306,790,392],[590,310,770,424],[600,304,762,344]].map(([a,b,c,d])=>['line',[[a,b],[(a+c)/2,(b+d)/2+(d>300?10:-10)],[c,d]],'liner',C.yanzhi,7,.8,14]),
  ...[[372,172,392,134],[410,168,428,128],[448,176,462,142]].map(([a,b,c,d])=>['line',[[a,b],[c,d]],'liner',C.yanzhi,6,.75,12]),
  ...[[330,326],[372,316],[414,326],[352,360],[396,354],[440,362],[456,330],[310,366]].map(([x,y])=>['line',[[x-13,y-9],[x,y+3],[x+13,y-9]],'liner',C.shuhong,6,.85,10]),
  ['line',[[250,334],[262,338]],'wash',C.fen,13,1,3],
  ['line',[[205,330],[222,338],[236,332]],'liner',C.yanzhi,5,.9,8],
 ]},
 // 墨蝌蚪: a blob of ink and one flick of the wrist
 mo:{name:'小墨',eye:null,eyeStyle:'不点',eyeSize:10,steps:[
  ['line',[[420,300],[470,284],[530,294],[590,318],[650,318],[710,302],[770,304],[822,320]],'brush',C.mo,40,1,7,['taper',40]],
  ['trace',T.tadpole[0],'brush',C.mo,12,1,8],['fill',320,300,C.mo,1],
  ['line',[[282,262],[330,246],[386,262]],'wash',C.danmo,12,.75,5],
  ['line',[[262,286],[266,288]],'brush',C.bai,12,1,3],
 ]},
 // 青花小鱼: porcelain white, cobalt marks
 qing:{name:'青团',eye:[262,280],eyeStyle:'墨点',eyeSize:14,steps:[
  ['trace',T.fish[0],'brush',C.huaqing,7,1,10],['fill',380,300,C.bai,1],
  ['trace',T.fish[1],'brush',C.huaqing,7,1,10],['fill',430,188,C.shiqing,.9],
  ['trace',T.fish[2],'brush',C.huaqing,6,1,10],['fill',412,420,C.shiqing,.9],
  ['line',[[610,282],[690,240]],'wash',C.shiqing,18,1,5],['line',[[610,318],[690,360]],'wash',C.shiqing,18,1,5],['line',[[640,300],[706,300]],'wash',C.shiqing,12,.8,5],
  ['line',[[596,264],[660,236],[722,192]],'liner',C.huaqing,6,.9,12],['line',[[600,300],[665,300],[716,300]],'liner',C.huaqing,6,.9,12],['line',[[596,336],[660,364],[722,408]],'liner',C.huaqing,6,.9,12],
  ['trace',T.fish[3],'liner',C.huaqing,7,1,10],
  ['line',[[250,244],[320,216],[400,204],[480,212],[556,248]],'wash',C.shiqing,22,1,4],
  ['line',[[290,236],[380,218],[470,224],[540,252]],'wash',C.shiqing,20,1,4],
  ['line',[[330,250],[420,238],[520,262]],'wash',C.dianlan,14,.9,4],
  ...[[340,290],[386,276],[432,290],[478,282],[362,326],[408,318],[454,328],[500,312],[524,292]].map(([x,y])=>['line',[[x-13,y-10],[x+1,y+3],[x+14,y-10]],'liner',C.shiqing,7,.9,10]),
  ...[[330,366],[384,376],[440,372]].map(([x,y])=>['line',[[x,y],[x+3,y+2]],'brush',C.shiqing,9,.9,3]),
  ['line',[[188,306],[206,316],[222,308]],'liner',C.huaqing,5,.9,8],
  ['line',[[236,318],[246,322]],'wash',C.fen,12,1,3],
 ]},
 bao:{name:'元宝',eye:[300,270],eyeStyle:'笑眼',eyeSize:20,steps:[
  ['trace',T.puffer[0],'brush',C.zheshi,8,1,10],['fill',440,300,C.tenghuang,1],
  ['trace',T.puffer[1],'brush',C.zheshi,7,1,10],['fill',720,300,C.jin,1],
  ['line',[[270,372],[350,410],[450,422],[550,408],[620,366]],'wash',C.bai,30,1,5],['line',[[300,392],[400,424],[520,418],[590,388]],'wash',C.bai,26,1,5],
  ['line',[[290,214],[380,176],[480,172],[580,206],[630,250]],'wash',C.jin,24,.9,5],
  ['trace',T.puffer[2],'brush',C.zheshi,6,1,10],['fill',478,312,C.jin,1],
  ...[[350,214],[420,196],[492,200],[556,226],[384,244],[462,238],[532,256],[596,274]].map(([x,y])=>['line',[[x,y],[x+4,y+2]],'brush',C.zheshi,15,.85,3]),
  ['line',[[226,318],[250,334],[274,320]],'liner',C.zheshi,6,1,8],
  ['line',[[286,330],[298,334]],'wash',C.fen,15,1,3],
  ...[[300,170,288,146],[384,152,380,126],[474,150,480,124],[558,176,574,154]].map(([a,b,c,d])=>['line',[[a,b],[c,d]],'liner',C.zheshi,6,1,12]),
 ]},
 // 红白锦鲤 (demo only): ink outline, white body, three vermilion patches, a red tail
 koi:{name:'锦书',eye:[176,286],eyeStyle:'圆睛',eyeSize:13,steps:[
  ['trace',T.koi[0],'brush',C.mo,7,1,10],['fill',400,300,C.bai,1],
  ['line',[[690,284],[694,300],[690,318]],'brush',C.mo,6,1,9],['fill',760,300,C.shuhong,.95],
  ['trace',T.koi[3],'brush',C.mo,7,1,10],['fill',450,205,C.shuhong,.9],
  ['trace',T.koi[4],'brush',C.mo,6,1,10],['fill',335,385,C.shuhong,.9],
  ['line',ring(232,268,36,16),'brush',C.zhusha,6,1,9],['fill',232,268,C.zhusha,1],
  ['line',[[330,248],[380,236],[440,238],[490,252],[500,280],[470,300],[410,304],[350,296],[322,274],[330,248]],'brush',C.zhusha,6,1,9],['fill',410,270,C.zhusha,1],
  ['line',[[560,272],[600,268],[640,282],[640,304],[604,318],[566,310],[552,290],[560,272]],'brush',C.zhusha,6,1,9],['fill',600,292,C.zhusha,1],
  ['line',[[205,250],[232,240],[258,250]],'wash',C.shuhong,14,.7,4],['line',[[350,256],[410,248],[470,262]],'wash',C.shuhong,16,.7,4],
  ...[[704,288,790,232],[706,296,792,268],[706,304,792,332],[704,312,790,368]].map(([a,b,c,d])=>['line',[[a,b],[(a+c)/2,(b+d)/2],[c,d]],'liner',C.yanzhi,7,.8,14]),
  ...[[400,212,420,190],[450,206,468,186],[500,218,516,200]].map(([a,b,c,d])=>['line',[[a,b],[c,d]],'liner',C.yanzhi,6,.75,12]),
  ...[[300,318],[346,330],[392,336],[438,334],[484,326],[530,318],[324,300],[540,296]].map(([x,y])=>['line',[[x-12,y-8],[x,y+3],[x+12,y-8]],'liner',C.danmo,6,.8,10]),
  ['trace',T.koi[1],'liner',C.mo,6,.9,9],['trace',T.koi[2],'liner',C.mo,6,.9,9],
  ['line',[[128,306],[146,314],[160,306]],'liner',C.mo,5,.9,8],
  ['line',[[196,304],[206,308]],'wash',C.fen,13,1,3],
 ]},
};
module.exports={C,T,FISH};
