# 工作台架构

[工作台入口](../../index.html)支持独立运行和同源嵌入。独立模式使用本地项目库。嵌入模式由 [SDK](../sdk/embedding.md) 创建 iframe，宿主可通过[适配器](../sdk/host-adapter.md)传入快照和服务。

## 数据流

- **编辑**。版本 1 编辑快照保存剧情状态和面板信息。浏览器项目和[磁盘项目](project-storage.md)分别使用站点存储和授权目录。宿主模式由宿主决定持久化策略。
- **交换**。版本 2 剧情蓝图保留剧情和素材引用。选择集合、诊断结果和试玩计数不写入剧情。导入时由[蓝图导入模块](../../src/features/interactive-drama/story-import.ts)校验。
- **播放**。试玩与导出页面共享[互动逻辑](../product/interactions.md)。[网页发布包](../guides/export-and-publish.md)包含播放页和可打包的素材，无法替代编辑项目。

## 构建和回滚

在项目目录运行 `npm ci` 和 `npm run check`。部署完整的 `dist/`，包括按需加载的 ZIP 模块。回滚时恢复上一版完整静态目录，保持站点来源和用户项目目录不变。
