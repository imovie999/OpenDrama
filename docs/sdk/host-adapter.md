# 宿主适配器

同一份 index.html 可以本地运行或由宿主挂载。将 dist 部署到站点的 /studio/，下列代码在宿主页运行。container 需要明确高度。未传 adapter 时默认使用本地项目库。传入 adapter 后，宿主自行加载、保存和鉴权，挂载时传入服务回调。请勿把令牌放入 URL、项目或 SDK 消息。

```js
import { createStudio } from "/studio/sdk/index.js"
const studio = createStudio({
  container: document.getElementById("editor"),
  src: "/studio/index.html",
  adapter(runtime) {
    // 演示空项目。生产使用宿主恢复的快照和文件服务。
    const editor = runtime.mount({
      snapshot: {version:1,state:{nodes:[],assets:[]},panels:[],closed:[],mediaPanel:null}
    })
    if (!editor) return
    runtime.document.defaultView.addEventListener("drama-change", () => {
      const snapshot = editor.getSnapshot()
      console.log("当前片段数", snapshot.state.nodes.length)
    })
  }
})
```

SDK 的完整类型定义在 [sdk/index.d.ts](../../sdk/index.d.ts)。media 提供上传和临时地址解析，shares 提供链接、查询、发布及撤销，story 用于只读播放。runtime.ui 提供工具栏、项目库和作品库等挂载点。销毁前主动保存，宿主负责版本冲突、重试和素材持久化。含 blob 地址的快照不能原样写入服务器。仅允许可信同源宿主，iframe 不构成安全隔离。

## 接入检查

- **恢复与保存**。挂载前读取快照。示例只监听变更，接入时需将 `getSnapshot()` 的结果交给宿主持久化。保存失败时保留未同步的修改，重新打开项目核对片段与素材。
- **素材**。用 `media.upload` 获取稳定引用，播放前用 `media.resolve` 解析可访问的地址。授权失败时提示重新授权。
- **分享**。由宿主服务校验发布权限、修订号和写入标识。验证撤销后访客无法重新获取作品。

服务类型见 [studio-types.ts](../../sdk/studio-types.ts)，存储接口见 [snapshot-store.ts](../../sdk/snapshot-store.ts)。
