# 猫咪 v6 步态图生成脚本

生成 `public/assets/cats/walk-v6/<品种>.webp`（16 个品种，每张 2 行 × 16 帧）和 `src/themes/cats/walk-manifest.js` 里的数据。

## 做法

每只猫只用它自己原画里的第一张走路姿势（朝镜头一张、背对镜头一张），**不重画、不换设计**：

1. `legs.py`：沿轮廓找到伸出身体的那条腿，在"腋下"的位置把腿和身体分开。
2. `rig.py`：身体保持原画不动；腿绕着藏在身体里的关节摆动，按真实猫的四拍步态走——爪子向前伸、落地、踩住不动让身体从上面走过去、抬起、再向前迈。看不见的另一侧那条腿，用同一条腿画在身体后面、晚半个周期。
3. `build_sheets.py`：每个方向烘焙 16 帧，并算出"走完一个周期身体前进多远"（`cycle`），程序按这个距离推进帧，所以落地的爪子不会在地上打滑。

`seg.py` 负责从动作图集里按 `source_rects.json` 精确裁出每个姿势。

## 重新生成

```bash
pip install numpy opencv-python pillow scipy
python3 build_sheets.py                 # 全部品种，约 3 分钟
python3 build_sheets.py ragdoll siamese # 只重做指定品种
```

运行后把打印的 `walk_manifest.json` 内容同步到 `src/themes/cats/walk-manifest.js`（每个品种补一个顶层 `referenceWidth`，取 `away.referenceWidth`）。
`qa_sheet_0.png` / `qa_sheet_1.png` 是检查用的总览图。
