export function createLoadingProgress(status) {
  const bar = document.createElement("progress")
  bar.max = 100
  bar.setAttribute("aria-label", "加载进度")
  bar.style.cssText = "width:min(220px,70vw);height:8px;accent-color:#60a5fa;margin-bottom:8px"
  status.before(bar)
  return {
    update({ ready, total }) {
      bar.hidden = false
      bar.value = total > 0 ? Math.floor(100 * ready / total) : 0
      status.textContent = `正在加载 ${bar.value}%`
    },
    hide() {
      bar.hidden = true
    },
  }
}
