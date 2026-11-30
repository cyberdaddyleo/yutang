# 画鱼缸的素材是怎么做出来的

没有现成图片，也没有 AI 生成图。石头、亭桥、沙床用 Blender（Python 模块 `bpy`）按程序建模和渲染；远山和水底光纹用 numpy 画；水草在程序运行时现画，不在这里。

所有渲染件用**同一台相机**（正交，向下俯 12°）和**同一组灯**（上方偏前的暖色主灯 + 后方冷色轮廓光 + 正面弱补光），所以在缸里随便怎么摆，光的方向和沙床的透视都对得上。

## 文件

| 文件 | 作用 |
| --- | --- |
| `common.py` | 场景、相机、灯光、取景，以及旋转体、扫掠管、布尔等建模小工具 |
| `sdf.py` | 用「体积」雕石头的工具（噪声、多面体、孔洞、网格化） |
| `rocks.py` | 青龙石 4 块、太湖石 2 块、千层石 2 块、溪石 |
| `ornaments.py` | 月洞门、石拱桥、六角亭、石塔、陶罐、青花梅瓶（花纹也是程序画的）、沉木 2 段 |
| `sand.py` | 四种沙床长条（含贴着玻璃的那一截剖面）和沙面高度图 |
| `backdrops.py` | 淡墨远山、可平铺的水底光纹 |
| `post.py` | 裁边、把影子拆成单独一张、转 WebP、生成 `src/themes/tank/art-manifest.js` |
| `fish/recipes.cjs` | 迎客鱼（和演示里那尾锦鲤）的笔画顺序 |
| `fish/author.cjs` | 用程序里的画鱼面板把这些笔画重画一遍并导出 |

## 重新生成

```bash
pip install bpy numpy scipy scikit-image pillow      # bpy 约 430 MB，需要 Python 3.13
export TANK_ART_OUT=/tmp/tank-art
python3 rocks.py all            # 每块 2–4 分钟（双核）
python3 ornaments.py all        # 每件 2–5 分钟
python3 sand.py all             # 每条约 3 分钟
python3 backdrops.py ../..      # 几秒
python3 post.py $TANK_ART_OUT/raw ../..
```

加 `--draft` 是低精度预览（每件约 40 秒）。只做一件就把 `all` 换成名字，例如 `python3 rocks.py taihu-tall --draft`。

每件会渲染两遍：一遍是物体本身（沙面只反光、不入镜），一遍是半尺寸的带影子版本；`post.py` 用两者之差得到单独的影子图。这样把亭子摆到石头上时，不会带着一块地面影子悬在水里。

迎客的五尾鱼不是渲染出来的：它们是用程序里的画鱼面板、同一套画笔，按 `fish/recipes.cjs` 的笔画顺序画出来再导出的（其中「点点」和「小墨」共用一张画）。重画：

```bash
pnpm dev                                         # 另开一个终端
node source-art/tank/fish/author.cjs /tmp/tank-fish
# 把 /tmp/tank-fish/<名字>.webp 放进 public/assets/tank/fish/，
# 把打印出来的眼睛位置填回 src/themes/tank/catalog.js 的 STARTERS
```
