import { expect, it } from "vitest"
import { buildStandalonePlayerHtml } from "./player-html.js"

it("exports a demo without platform or CDN requests and escapes embedded JSON",()=>{
  const html=buildStandalonePlayerHtml({meta:{title:"</script>"},passages:[]})
  expect(html).not.toContain("cdn.jsdelivr")
  expect(html).toContain("&lt;/script&gt;")
  const doc=new DOMParser().parseFromString(html,"text/html")
  expect(doc.scripts).toHaveLength(1)
  expect(()=>new Function(doc.scripts[0].textContent)).not.toThrow()
})
