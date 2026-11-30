# 赶海 v6 素材生成脚本

生成 `public/assets/coast/art-v6/` 里的两张图：

| 输出 | 内容 |
| --- | --- |
| `bed.webp`（3200×1800） | 整个场景的"底"：奶油色细沙、参考视频风格的礁盘（圆瓣状、带放射纹）、海葵、棕榈叶影子。既是干沙滩的背景，也是海水下面被折射的海底，所以里面没有任何跟潮位有关的东西。 |
| `relief.png`（1600×900） | 给海水着色器用的数据：R = 礁盘高出沙面的高度，G = 外海的缓坑（让深水区有深浅变化），B = 礁盘覆盖范围。 |

## 礁盘位置从哪来

`rock-footprint.png` 是游戏运行时从 `art-reference-v2/terrain-clean.webp` 算出来的礁石范围（寻路、避障、藏身石缝都用它）。
`reef.py` 只在这个范围里铺礁盘，所以**礁石的位置和形状跟玩法用的完全一致**，换的只是画出来的样子。
`geo.json` 是游戏里各潮位的水域边界，用来决定礁盘的配色（深水偏蓝、浅水偏青、潮间带偏灰褐、永远晒在岸上的偏灰白）和海葵只长在常年泡水的礁盘上。

## 重新生成

```bash
pip install numpy opencv-python pillow scipy
python3 bed.py            # 约 80 秒，输出到 ./out/
cp out/bed.webp out/relief.png ../../../public/assets/coast/art-v6/
```

脚本是确定性的（固定随机种子），重复运行结果相同。
