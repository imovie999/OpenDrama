# 同源嵌入

参考 [embed.html](../../embed.html)。宿主提供有明确高度的容器，通过 [sdk/index.js](../../sdk/index.js) 的 createStudio 传入 container、src、onReady 和 onError。收到 onReady 后可调用 importFile(File) 导入图片或视频，或调用 preview() 试玩。卸载时调用 destroy()。使用同源部署，不传登录令牌。消息通道为 opendrama/v1。仅嵌入可信代码。

## 验证嵌入

运行 `npm run dev`，打开 [嵌入示例](http://localhost:5176/drama/embed.html)。等待工作台就绪后导入本地素材，再进入试玩。若页面空白，先检查容器高度、入口地址及协议、主机、端口是否一致。

默认使用本地项目库。需要接入自己的项目库、素材或分享服务时，请配置[宿主适配器](host-adapter.md)。
