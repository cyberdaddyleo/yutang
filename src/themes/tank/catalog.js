// 画鱼缸 · everything that can be chosen: scenery, plants, floors, waters, pigments, names.
export const STORE_KEY='mofish-tank-v1';
export const SPRITE_KEY='mofish-tank-fish-';
export const MAX_FISH=24;
export const MAX_ITEMS=40;
export const MAX_NAME=8;

/** Rendered scenery. `art` names an entry of the generated art manifest; `size` is the default scale. */
export const SCENERY=Object.freeze({
 'seiryu-peak':{name:'青龙石 · 主峰',group:'stone',size:.92,min:.45,max:1.6},
 'seiryu-ridge':{name:'青龙石 · 连岭',group:'stone',size:.95,min:.45,max:1.6},
 'seiryu-low':{name:'青龙石 · 卧石',group:'stone',size:.9,min:.4,max:1.6},
 'seiryu-small':{name:'青龙石 · 碎石',group:'stone',size:.8,min:.4,max:1.6},
 'taihu-tall':{name:'太湖石 · 立峰',group:'stone',size:.9,min:.45,max:1.6},
 'taihu-arch':{name:'太湖石 · 卧云',group:'stone',size:.9,min:.45,max:1.6},
 'layered-cliff':{name:'千层石 · 叠嶂',group:'stone',size:.9,min:.45,max:1.6},
 'layered-low':{name:'千层石 · 平台',group:'stone',size:.9,min:.45,max:1.6},
 'pebbles':{name:'溪石',group:'stone',size:.8,min:.4,max:1.5},
 'wood-reach':{name:'沉木 · 探枝',group:'wood',size:1,min:.5,max:1.7},
 'wood-stump':{name:'沉木 · 立桩',group:'wood',size:.95,min:.5,max:1.6},
 'pavilion':{name:'六角亭',group:'ornament',size:.62,min:.3,max:1.3},
 'bridge':{name:'石拱桥',group:'ornament',size:.8,min:.35,max:1.4},
 'moon-gate':{name:'月洞门',group:'ornament',size:.9,min:.4,max:1.5},
 'pagoda':{name:'石塔',group:'ornament',size:.72,min:.3,max:1.4},
 'jar':{name:'陶罐',group:'ornament',size:.75,min:.35,max:1.4},
 'vase':{name:'青花梅瓶',group:'ornament',size:.7,min:.35,max:1.3},
});

/** Painted plants. Heights and widths are world units at scale 1 (the water is 9.2 units deep). */
export const PLANTS=Object.freeze({
 ribbon:{name:'水兰',height:5.6,width:1.1,sway:1,min:.5,max:1.6,note:'长叶随水摇'},
 sweetflag:{name:'菖蒲',height:2.2,width:1.5,sway:.35,min:.5,max:1.6,note:'一丛剑叶'},
 hornwort:{name:'金鱼藻',height:2.9,width:1.2,sway:.8,min:.5,max:1.6,note:'细叶轮生'},
 pennywort:{name:'铜钱草',height:1.7,width:1.8,sway:.55,min:.5,max:1.6,note:'圆叶如钱'},
 redstem:{name:'红蝴蝶',height:2.4,width:1.3,sway:.7,min:.5,max:1.6,note:'一点胭脂色'},
 broadleaf:{name:'水榕',height:1.35,width:1.9,sway:.3,min:.5,max:1.6,note:'宽叶贴石'},
 bamboo:{name:'水竹',height:4.6,width:1.7,sway:.28,min:.5,max:1.5,note:'节节青翠'},
 moss:{name:'莫斯团',height:.62,width:1.35,sway:.12,min:.5,max:1.8,note:'一团绒绿'},
 antler:{name:'鹿角草',height:1.7,width:1.1,sway:.3,min:.5,max:1.6,note:'叉叶向上'},
 lotus:{name:'睡莲',height:0,width:3.0,sway:.5,min:.6,max:1.4,note:'叶浮水面，一枝花苞',surface:true},
});

export const ITEM_KINDS=Object.freeze({...Object.fromEntries(Object.keys(SCENERY).map(k=>[k,'scenery'])),...Object.fromEntries(Object.keys(PLANTS).map(k=>[k,'plant']))});
export const itemName=kind=>SCENERY[kind]?.name||PLANTS[kind]?.name||'摆件';
export const itemLimits=kind=>SCENERY[kind]||PLANTS[kind];

export const SUBSTRATES=Object.freeze([
 {id:'white',name:'细白沙',note:'明净，衬得鱼色鲜亮'},
 {id:'gold',name:'金沙',note:'暖黄河沙，夕照一般'},
 {id:'pebble',name:'雨花石',note:'五色卵石铺底'},
 {id:'dark',name:'玄砂',note:'深色底砂，沉静如夜'},
]);

/** Water tones: top and bottom of the water column by day and by night, the haze that swallows the far sand, the lamp's colour. */
export const WATERS=Object.freeze([
 {id:'dai',name:'黛青',note:'深水微光，鱼与石最分明',day:['#2b7f8c','#123f50','#0a2733'],night:['#123a55','#081c30','#040d19'],haze:'#17505c',lamp:'#fff3d6'},
 {id:'celadon',name:'青瓷',note:'浅碧清透，像一汪春水',day:['#9fd4cb','#4f9f9b','#2a6a70'],night:['#1e5560','#0d2c3a','#06141d'],haze:'#5fa9a3',lamp:'#fffbe8'},
 {id:'ink',name:'墨玉',note:'近乎夜色，只留一束灯',day:['#17454f','#081f2a','#030b11'],night:['#0c2633','#05111a','#02060a'],haze:'#0c2a33',lamp:'#ffe9c4'},
 {id:'paper',name:'宣纸',note:'水色如纸，游鱼入画',day:['#efe6d1','#d9ccb0','#b7a98a'],night:['#4a4a52','#2a2c36','#16181f'],haze:'#d8cbb0',lamp:'#ffffff'},
]);

export const BACKDROPS=Object.freeze([
 {id:'mountains',name:'远山',note:'水后一带淡墨山'},
 {id:'moon',name:'月窗竹影',note:'圆窗透光，竹影横斜'},
 {id:'none',name:'素水',note:'只有水与光'},
]);

/** Chinese painting pigments for the studio. */
export const PIGMENTS=Object.freeze([
 {id:'zhusha',name:'朱砂',color:'#d2402c'},{id:'yanzhi',name:'胭脂',color:'#a82d4a'},{id:'shuhong',name:'曙红',color:'#f0716b'},
 {id:'tenghuang',name:'藤黄',color:'#f4b52a'},{id:'zheshi',name:'赭石',color:'#a4603a'},{id:'jin',name:'泥金',color:'#d9a94a'},
 {id:'shilv',name:'石绿',color:'#2a9d7f'},{id:'sanlv',name:'三绿',color:'#8fcfa8'},{id:'shiqing',name:'石青',color:'#1f7fb5'},
 {id:'huaqing',name:'花青',color:'#27466e'},{id:'dianlan',name:'靛蓝',color:'#5b6fc0'},{id:'zi',name:'青莲',color:'#7c5aa6'},
 {id:'mo',name:'墨',color:'#1d1c1b'},{id:'danmo',name:'淡墨',color:'#7b7a78'},{id:'taibai',name:'钛白',color:'#fbf8ef'},{id:'fen',name:'粉',color:'#f6c9cf'},
]);

export const TOOLS=Object.freeze([
 {id:'brush',name:'毛笔',note:'快则细、慢则润'},
 {id:'liner',name:'勾线',note:'细而匀的线'},
 {id:'wash',name:'晕染',note:'淡淡铺一层色'},
 {id:'fill',name:'填色',note:'点一下，填满一块'},
 {id:'eraser',name:'橡皮',note:'擦掉重来'},
]);

export const EYES=Object.freeze([
 {id:'dot',name:'墨点'},{id:'round',name:'圆睛'},{id:'smile',name:'笑眼'},{id:'none',name:'不点'},
]);

export const TEMPERS=Object.freeze([
 {id:'lively',name:'活泼',note:'满缸巡游，抢食最快'},
 {id:'calm',name:'悠然',note:'不紧不慢，爱在中层'},
 {id:'shy',name:'怕生',note:'贴着水草和石头走'},
]);

/** Names offered by the dice. Short, homely, a little bookish. */
export const NAMES=Object.freeze(['阿朱','小墨','团团','元宝','阿福','糯米','青团','汤圆','桂圆','半夏','知乐','逍遥','不语','如意','锦书','阿绿','豆包','小满','芒种','谷雨','白露','惊蛰','阿青','点点','墨墨','朱朱','阿黛','小舟','听雨','观澜','一苇','柿子','栗子','年糕','芝麻','阿拙','大吉','小吉','平安','喜乐','阿鲤','小鳞','泡泡','阿游','悠悠']);

/**
 * Ready-made tanks. Each item: [kind, x, d, scale, flip, on].
 * x: 0..1 across the screen; d: 0 at the glass .. 1 at the back; on: index of the piece
 * this one stands on (a pavilion on a peak) - its height is worked out from the art.
 */
export const PRESETS=Object.freeze([
 {id:'xishan',name:'溪山',note:'一主峰、一连岭，亭立山头',substrate:'white',water:'dai',backdrop:'mountains',items:[
  ['seiryu-peak',.265,.62,1.12],['seiryu-low',.15,.40,.9],['seiryu-ridge',.71,.68,1.1],['seiryu-small',.585,.6,.8],['seiryu-small',.88,.36,.62,true],
  ['pavilion',.262,.62,.5,false,0],['pebbles',.45,.14,.7],['bridge',.47,.66,.52],
  ['ribbon',.055,.82,1.05],['ribbon',.955,.86,1.15,true],['ribbon',.5,.92,.8],['hornwort',.345,.56,.9],['sweetflag',.81,.3,.85],['sweetflag',.2,.2,.7,true],
  ['pennywort',.645,.32,.75],['redstem',.905,.56,.9],['moss',.33,.24,.9],['antler',.76,.2,1],['lotus',.4,.64,1],
 ]},
 {id:'yuanlin',name:'园林',note:'粉墙月洞，太湖石与修竹',substrate:'white',water:'celadon',backdrop:'moon',items:[
  ['moon-gate',.67,.74,.98],['taihu-tall',.29,.62,1.05],['taihu-arch',.86,.44,.74],['bridge',.47,.64,.62],['jar',.12,.32,.62],
  ['bamboo',.92,.88,1.0],['bamboo',.80,.92,.82,true],['bamboo',.045,.9,.9],['sweetflag',.21,.28,.8],['pennywort',.655,.2,.8],['broadleaf',.355,.34,.8],
  ['hornwort',.74,.3,.7],['moss',.9,.32,.8],['antler',.29,.16,.95],['lotus',.55,.6,1.05],['pebbles',.73,.12,.6],
 ]},
 {id:'taying',name:'塔影',note:'千层叠嶂，石塔与沉木',substrate:'gold',water:'dai',backdrop:'mountains',items:[
  ['layered-cliff',.73,.68,1.08],['layered-low',.47,.66,.86],['pagoda',.3,.6,.78],['wood-reach',.2,.32,.95],['seiryu-small',.89,.3,.7],
  ['pavilion',.735,.68,.42,false,0],['vase',.66,.24,.5],['ribbon',.965,.88,1.1],['ribbon',.035,.86,.95,true],['redstem',.41,.64,.95],['redstem',.86,.5,.7],['hornwort',.11,.62,.9],
  ['broadleaf',.62,.6,.8],['sweetflag',.345,.18,.7],['moss',.79,.16,.8],['antler',.13,.2,1],['lotus',.87,.56,.95],
 ]},
 {id:'sushi',name:'素石',note:'几块石，一丛草，留白给鱼',substrate:'pebble',water:'ink',backdrop:'none',items:[
  ['taihu-tall',.66,.62,1.25],['seiryu-low',.3,.5,1.0],['pebbles',.5,.7,.85],['wood-stump',.14,.7,.95],['seiryu-small',.83,.32,.7],
  ['ribbon',.92,.88,1.05],['ribbon',.04,.9,.8,true],['hornwort',.8,.42,.8],['sweetflag',.35,.26,.75],['moss',.655,.14,.8],['broadleaf',.22,.26,.7],['antler',.86,.22,1],
 ]},
]);

/** The welcome fish that are already swimming in a new tank. Sprites ship with the app. */
export const STARTERS=Object.freeze([
 {key:'zhu',name:'阿朱',temper:'lively',size:1.05,sprite:'assets/tank/fish/zhu.webp',eye:{x:0.877,y:0.473,r:0.054,style:'round'}},
 {key:'mo',name:'小墨',temper:'lively',size:.66,sprite:'assets/tank/fish/mo.webp',eye:{x:.8,y:.42,r:.08,style:'none'}},
 {key:'dou',name:'点点',temper:'lively',size:.6,sprite:'assets/tank/fish/mo.webp',eye:{x:.8,y:.42,r:.08,style:'none'}},
 {key:'qing',name:'青团',temper:'calm',size:.95,sprite:'assets/tank/fish/qing.webp',eye:{x:0.834,y:0.443,r:0.049,style:'dot'}},
 {key:'bao',name:'元宝',temper:'shy',size:.9,sprite:'assets/tank/fish/bao.webp',eye:{x:0.831,y:0.443,r:0.060,style:'smile'}},
]);
