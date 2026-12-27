/* 词库生成器：把整理好的词表写成 js/words.js
 * 用法：node tools/build-words.js
 * 每行格式：单词|中文|表情(可空)|分类   以 ## 开头的行是单元标题 */
var fs = require('fs');
var path = require('path');

var TABLE = `
## 4a-1 I love sports
sport|体育运动|🏅|sport
jump|跳|🦘|sport
high|高高地|⬆️|sport
far|远|🔭|sport
ping-pong|乒乓球|🏓|sport
volleyball|排球|🏐|sport
across|穿过|↔️|action
hope|希望|🌟|other
lose|失去|💔|action
because|因为|🔗|other
cancer|癌症|🎗️|other
other|其他的|➕|other
money|钱|💰|thing
hard|困难的|🪨|adj
kind|友好的；善良的|💛|adj
keep|保持；继续|🔒|action
month|月；月份|📅|time
ill|生病的|🤒|feeling
anymore|（不）再|⏹️|other
year|年|🗓️|time
remember|记住|🧠|action
fail|失败|❌|action
give|给予|🎁|action
never|从不；永不|🚫|other
try|努力；尝试|💪|action
star|明星；最出色者|⭐|people
ability|能力；才能|🎯|other
player|运动员；选手|🏃|people
=because of|因为，由于||other
=give up|放弃|🏳️|action
=try your best|尽最大努力|💯|action
## 4a-2 Helping at home
phew|啊，哟（松一口气）|😅|other
wash|洗|🧼|chore
dish|盘子；碟子|🍽️|chore
feed|喂养|🍼|chore
sweep|扫；打扫|🧹|chore
floor|地板|🪵|chore
rubbish|垃圾|🗑️|chore
chore|家庭杂务|🧺|chore
Mr|先生|👨|people
may|可以（表示允许）|✅|other
outside|在室外|🌳|place
tidy|整理；整洁的|🧽|chore
easy|容易的|👌|adj
clean|弄干净；清洁|✨|chore
woof|汪汪（狗叫声）|🐶|other
job|任务；事情|📋|thing
dirty|脏的|🦠|adj
desk|书桌|🪑|thing
wall|墙|🧱|thing
again|又；再一次|🔁|other
also|也；还|➕|other
sunshine|阳光|☀️|weather
must|应该；必须|❗|other
sometimes|有时|⏳|other
feel|感觉；觉得|💭|feeling
tired|疲惫的|😫|feeling
helpful|乐于助人的|🤝|adj
warm|（使）温暖起来|🔥|weather
house|房屋|🏠|place
water|给……浇水|💧|chore
yard|庭院|🏡|place
helper|帮手；助手|🧑‍🤝‍🧑|people
pick|采；摘|🍓|action
pig|猪|🐷|animal
cow|奶牛|🐄|animal
cut|修剪|✂️|chore
grass|草地；草|🌿|plant
=to-do list|待办清单|📝|thing
=Good job|干得好！|👍|other
=warm up|（使）变暖|🤸|action
## 4a-3 What's the weather like?
weather|天气|🌦️|weather
sunny|阳光充足的|☀️|weather
cloud|云|☁️|weather
by|经过|➡️|other
cloudy|多云的；阴天的|🌥️|weather
wind|风|🌬️|weather
blow|吹；刮|💨|weather
windy|多风的|🍃|weather
rain|雨|🌧️|weather
rainy|多雨的|☔|weather
snow|雪|❄️|weather
any|任何一个|🔢|other
cold|冷的；寒冷的|🥶|weather
or|或者|🔀|other
enjoy|享受……的乐趣|😄|action
diary|日记|📔|thing
teacher|教师；老师|👩‍🏫|people
taste|有……的味道|👅|action
real|真的；真正的|✔️|adj
later|之后；后来|⏭️|time
December|十二月|🎄|time
coat|外套|🧥|clothes
turn|转身；转动|🔄|action
TV|电视|📺|thing
report|报道|📰|action
=ice cream|冰激凌|🍦|food
=turn on|打开|🔛|action
## 4a-4 Wonderful seasons
wonderful|令人惊叹的；奇妙的|🌈|adj
season|季节|🍂|season
spring|春天|🌸|season
summer|夏天|🏖️|season
autumn|秋天|🍁|season
winter|冬天|⛄|season
favourite|最喜欢的|💖|adj
birthday|生日|🎂|time
fly|放飞；飞|🪁|action
happen|发生|⚡|action
snowstorm|雪暴；暴风雪|🌨️|weather
wait|等；等候|⏳|action
beach|海滩；沙滩|🏝️|place
sea|海；海洋|🌊|place
equator|赤道|🌍|place
round|循环地；周而复始地|🔁|other
quite|非常；十分|💯|other
join|参与；加入|🤝|action
=all year round|全年|🗓️|time
## 4a-5 Let's go!
bus|公交车|🚌|transport
car|汽车|🚗|transport
train|火车|🚆|transport
city|城市|🏙️|place
town|镇；城镇|🏘️|place
ship|轮船|🚢|transport
plane|飞机|✈️|transport
sky|天空|🌤️|weather
place|地方；地点|📍|place
near|近的|📏|direction
travel|旅行|🧳|action
way|方式；路|🛣️|thing
picnic|野餐|🧺|thing
minute|分钟|⏱️|time
wear|穿；戴|👕|action
live|住；居住|🏡|action
away|离开；相距|↔️|other
truck|货车；卡车|🚚|transport
bamboo|竹子|🎍|plant
bike|自行车|🚲|transport
ring|（钟、铃）鸣响|🔔|action
beep|（喇叭）鸣响|📯|action
subway|地铁|🚇|transport
whoosh|飞快移动|💨|action
tram|有轨电车|🚊|transport
chug|突突地缓慢前进|🚂|action
## 4a-6 Find your way
wheel|车轮|🛞|thing
left|向左；朝左|⬅️|direction
straight|笔直地|⬆️|direction
library|图书馆|📚|place
centre|中心|🎯|place
cinema|电影院|🎬|place
hospital|医院|🏥|place
supermarket|超市|🛒|place
museum|博物馆|🏛️|place
tomorrow|明天|🌅|time
woman|成年女子；妇女|👩|people
wish|愿望|🌠|other
step|步；一步|👣|action
own|自己的|🙋|other
walk|走；行走|🚶|action
cross|横穿|🚸|action
careful|谨慎的；小心的|⚠️|adj
girl|女孩；女儿|👧|people
underground|在地（面）下|⬇️|direction
=on one's own|独立地|🧍|other
=be careful|当心，小心|⚠️|other
## 4b-1 People at work
doctor|医生|👨‍⚕️|job
fireman|消防队员|🧑‍🚒|job
farmer|农民|👨‍🌾|job
cook|厨师|👨‍🍳|job
police|警察|👮|job
station|所；站；台；局|🚉|place
often|经常；时常|🔁|other
field|田地；田野|🌾|place
painter|画家|🎨|job
use|用；使用|🔧|action
brush|刷子；画笔|🖌️|thing
scientist|科学家|🔬|job
writer|作家|✍️|job
worker|工人|👷|job
night|夜晚|🌙|time
owl|猫头鹰|🦉|animal
driver|司机|🚕|job
taxi|出租车|🚕|transport
safe|安全的|🛡️|adj
nurse|护士|🧑‍⚕️|job
light|照亮|💡|action
uncle|叔叔；伯伯|👨|people
bake|烘；烤|🥐|action
bee|蜜蜂|🐝|animal
same|相同的|🟰|adj
sound|声音|🔊|thing
postman|邮递员|📮|job
life|生活|🌱|other
mountain|高山|⛰️|place
aunt|姑母；姨母|👩|people
=police officer|警察；警官|👮|job
=police station|警察局|🚓|place
=night owl|夜猫子|🦉|people
## 4b-2 How do you feel today?
laugh|笑|😂|feeling
sad|伤心的；难过的|😢|feeling
scared|害怕的|😨|feeling
angry|生气的|😠|feeling
excited|兴奋的；激动的|🤩|feeling
opera|歌剧|🎭|thing
next|紧接着的；下次的|⏭️|time
cough|咳嗽|😷|action
better|好转的|🙂|feeling
gift|礼物|🎁|thing
model|模型|🧩|thing
shout|大声说；喊叫|📢|action
should|应当；应该|✔️|other
feeling|感觉；感触|💭|feeling
huge|巨大的|🐘|adj
worried|担心的；焦虑的|😟|feeling
street|大街；街道|🛣️|place
hit|撞击；碰撞|💥|action
## 4b-3 Everyone's got talent!
talent|天赋；才能|🌟|other
act|演出；扮演|🎭|action
magic|魔术；戏法|🪄|thing
shine|表现突出；出众|✨|action
puzzle|拼图游戏|🧩|thing
dancer|舞蹈演员|💃|job
win|获胜；赢|🏆|action
just|就；只是|👉|other
boy|男孩；儿子|👦|people
slowly|缓慢地；慢慢地|🐢|other
## 4b-4 Plant life
seed|种子|🌰|plant
earth|泥土；土壤|🟫|plant
root|根|🌱|plant
stem|茎；梗；柄|🌿|plant
thin|细的|📏|adj
leaf|叶；叶子|🍃|plant
dig|挖；掘|⛏️|action
sunflower|向日葵|🌻|plant
plant|种植；栽种|🌱|action
dream|梦想；愿望|💭|other
sleep|睡；睡觉|😴|action
will|将；会；要|🔮|other
true|真的；真实的|✔️|adj
paper|纸|📄|thing
=come true|实现|🌠|action
## 4b-5 School activities
drama|戏剧|🎭|school
trip|旅游；旅行；出行|🚌|school
fair|集市；义卖会|🎪|school
festival|节；节庆；汇演|🎉|school
horn|角|🦌|thing
dot|点；小圆点|⚫|thing
raindrop|雨点；雨滴|💧|weather
more|更多的|➕|other
special|特殊的；特别的|🌟|adj
keeper|看守人；保管人|🔐|job
hey|嘿；喂|👋|other
lovely|美好的；可爱的|🥰|adj
student|学生|🧑‍🎓|people
culture|文化|🏮|other
hour|小时|🕐|time
note|笔记；记录|📝|thing
vote|选票|🗳️|thing
design|设计|📐|action
hometown|家乡；故乡|🏡|place
## 4b-6 Cool clothes
T-shirt|T恤衫|👕|clothes
skirt|半身裙；裙子|👗|clothes
shorts|短裤|🩳|clothes
shirt|衬衫|👔|clothes
trousers|裤子|👖|clothes
scarf|围巾|🧣|clothes
sweater|毛线衣；毛衣|🧶|clothes
dress|连衣裙|👗|clothes
party|聚会；宴会|🎈|thing
dressmaker|裁缝|🧵|job
wrong|不正确的；错误的|❌|adj
clever|聪明的|💡|adj
whale|鲸|🐋|animal
uniform|制服|🥋|clothes
robe|长袍|👘|clothes
`;

var CATS = {
  sport: '运动', chore: '家务', weather: '天气', season: '季节', transport: '交通',
  place: '地点', direction: '方向', job: '职业', feeling: '情绪', talent: '才艺',
  plant: '植物', school: '校园', clothes: '服装', time: '时间', people: '人物',
  animal: '动物', food: '食物', action: '动作', adj: '形容词', number: '数字',
  thing: '物品', other: '其他'
};
var SORTABLE = ['sport', 'chore', 'weather', 'season', 'transport', 'place', 'job', 'feeling', 'plant', 'clothes', 'animal', 'time'];

var lines = TABLE.split('\n');
var books = {};
var order = [];
var cur = null;
var seen = {};
var errors = [];
var total = 0;
lines.forEach(function (raw) {
  var line = raw.trim();
  if (!line) return;
  if (line.indexOf('## ') === 0) {
    var head = line.slice(3).split(' ');
    var uid = head[0];
    var bk = uid.split('-')[0];
    if (!books[bk]) { books[bk] = { id: bk, name: bk === '4a' ? '四年级上册' : '四年级下册', units: [] }; order.push(bk); }
    cur = { id: uid, title: head.slice(1).join(' '), words: [] };
    books[bk].units.push(cur);
    return;
  }
  var phrase = line.charAt(0) === '=';
  if (phrase) line = line.slice(1);
  var f = line.split('|');
  if (f.length !== 4) { errors.push('格式错误: ' + line); return; }
  var w = f[0].trim(), zh = f[1].trim(), e = f[2].trim(), c = f[3].trim();
  var key = w.toLowerCase();
  if (!CATS[c]) errors.push('未知分类 ' + c + ': ' + w);
  if (seen[key]) { errors.push('重复单词 ' + w + '（' + seen[key] + ' 与 ' + cur.id + '）'); return; }
  seen[key] = cur.id;
  var item = { w: w, zh: zh, c: c, u: cur.id };
  if (e) item.e = e;
  if (phrase) item.p = 1;
  cur.words.push(item);
  total++;
});

var out = [];
out.push('/* 怪盗疯人院 · 单词大冒险 —— 词库');
out.push(' * 教材：外研版（三年级起点）2024 新教材 · 四年级上册（2025 秋）+ 四年级下册（2026 春）');
out.push(' * 由 tools/build-words.js 生成，请勿手改；改词表请改生成器后重新运行。');
out.push(' * 字段：w 单词/短语, zh 中文, e 表情(可选), c 分类, u 单元, p 1=短语 */');
out.push('(function () {');
out.push("  'use strict';");
out.push('  var EG = (window.EG = window.EG || {});');
out.push('  EG.WORDS = {');
out.push("    edition: '外研版（三年级起点）2024 新教材',");
out.push('    categories: ' + JSON.stringify(CATS) + ',');
out.push('    sortable: ' + JSON.stringify(SORTABLE) + ',');
out.push('    books: ' + JSON.stringify(order.map(function (k) { return books[k]; })));
out.push('  };');
out.push('})();');
var js = out.join('\n') + '\n';
var target = path.join(__dirname, '..', 'js', 'words.js');
fs.writeFileSync(target, js, 'utf8');
console.log('写入 ' + target + '：' + total + ' 个词条，' + order.map(function (k) { return k + '=' + books[k].units.reduce(function (n, u) { return n + u.words.length; }, 0); }).join('，'));
if (errors.length) { console.log('问题：\n' + errors.join('\n')); process.exit(1); }
