/* 单文件打包：把 index.html + css + js 合成一个可以双击离线打开的网页
 * 用法：node tools/build-single.js
 * 产物：dist/egg-detective.html
 */
var fs = require('fs');
var path = require('path');
var root = path.join(__dirname, '..');

var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
var jsDir = path.join(root, 'js');

var out = html.replace(/<link rel="stylesheet" href="css\/style\.css">/, '<style>\n' + css + '\n</style>');
out = out.replace(/<script src="js\/([^"]+)"><\/script>/g, function (m, name) {
  var src = fs.readFileSync(path.join(jsDir, name), 'utf8');
  if (src.indexOf('</script') >= 0) throw new Error(name + ' 里有 </script>，不能直接内联');
  return '<script>\n' + src + '\n</script>';
});
if (/<script src=|<link rel="stylesheet"/.test(out)) throw new Error('还有没内联的外部文件');

out = out.replace('<meta charset="utf-8">',
  '<meta charset="utf-8">\n<!-- 单文件版：双击即可离线游玩，词库 / 地图 / 界面全部内嵌，无需联网 -->');

var dir = path.join(root, 'dist');
if (!fs.existsSync(dir)) fs.mkdirSync(dir);
var target = path.join(dir, 'egg-detective.html');
fs.writeFileSync(target, out, 'utf8');
console.log('写入 ' + target + '：' + out.length + ' 字符，' + Math.round(out.length / 1024) + ' KB');
