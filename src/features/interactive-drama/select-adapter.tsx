import { createRoot, type Root } from "react-dom/client"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"

// Preserve the imported editor's option/value/change API while rendering the
// application's shared, keyboard-accessible Select instead of native controls.
class DramaSelect extends HTMLElement {
  private root: Root | undefined
  private currentValue = ""
  private observer = new MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          record.target === this || record.target instanceof HTMLOptionElement
      )
    ) {
      this.refresh()
    }
  })

  get value() {
    return this.currentValue
  }

  set value(value: string) {
    this.currentValue = value
    this.renderSelect()
  }

  connectedCallback() {
    const mount = document.createElement("div")
    this.append(mount)
    this.root = createRoot(mount)
    this.observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["selected"],
    })
    this.refresh()
  }

  disconnectedCallback() {
    this.observer.disconnect()
    const root = this.root
    queueMicrotask(() => root?.unmount())
  }

  private refresh() {
    // Legacy code replaces innerHTML when rebuilding destination options.
    if (!this.querySelector("div")) {
      this.root?.unmount()
      const mount = document.createElement("div")
      this.append(mount)
      this.root = createRoot(mount)
    }
    const options = Array.from(this.querySelectorAll("option"))
    this.currentValue =
      options.find((option) => option.selected)?.value ??
      options[0]?.value ??
      ""
    this.renderSelect()
  }

  private renderSelect() {
    const options = Array.from(this.querySelectorAll("option"))
    this.root?.render(
      <Select
        value={this.currentValue}
        onValueChange={(value) => {
          this.currentValue = value ?? ""
          this.renderSelect()
          this.dispatchEvent(new Event("change", { bubbles: true }))
        }}
      >
        <SelectTrigger
          size="sm"
          className="h-7 w-full min-w-0 rounded-md border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 shadow-none"
          aria-label={this.title || "跳转目标"}
        >
          <SelectValue>
            {options.find((option) => option.value === this.currentValue)
              ?.textContent || "请选择"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.textContent}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }
}

customElements.define("drama-select", DramaSelect)
