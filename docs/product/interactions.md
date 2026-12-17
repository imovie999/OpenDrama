# 互动与分支

片段承载画面，分支决定接下来的去向。以岔路口为例，给同一片段添加「进森林」和「去海边」两个选项，分别指向不同结局。更改按键文案后，用分支右侧箭头核对目标片段。

## 触发与结果

- 需要观众随时选择时用全程显示。需要先交代剧情时可选最后 3 秒、播完或指定时间。指定时间模式可设置是否暂停。
- 对有成功和失败结果的互动，分别检查两条路径。允许独立完成的互动可以没有成功目标。
- 使用图片按键时可以留空文案。试玩和导出后都要检查图片、文字和点击区域的位置。

![互动标记示例，包括点击、长按、滑动、选择题和密码解锁](../assets/interaction-markers.png)

## 扩展玩法

在 [interaction-plugins.js](../../src/features/interactive-drama/interaction-plugins.js) 中通过 `registerInteraction` 注册可信的构建期插件。参考记录文本和密码解锁，使用 `settings` 配置编辑选项，在 `mount` 中调用 `success` 或 `retry`。同步更新 [蓝图导入校验](../../src/features/interactive-drama/story-import.ts) 和测试，验证保存、重新导入、试玩和网页播放。禁止从用户 JSON 或 URL 加载可执行插件。
