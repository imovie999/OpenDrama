import { expect, it } from "vitest"
import { createLoadingProgress } from "./loading-progress"

it("shows completed media as a percentage and resets on retry", () => {
  const parent = document.createElement("div")
  const status = document.createElement("p")
  parent.append(status)
  const progress = createLoadingProgress(status)
  const bar = parent.querySelector("progress")
  progress.update({ ready: 4, total: 10 })
  expect(status.textContent).toBe("正在加载 40%")
  expect(bar.value).toBe(40)
  progress.hide()
  expect(bar.hidden).toBe(true)
  progress.update({ ready: 0, total: 0 })
  expect(bar.hidden).toBe(false)
  expect(status.textContent).toBe("正在加载 0%")
})
