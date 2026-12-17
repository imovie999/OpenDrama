import { expect, it } from "vitest"
import { markerIcon } from "./marker-art.js"
import { activities } from "./activities.js"
import { renderGestureMarker } from "./gesture.js"

it("gives each available interaction its own silhouette or pictogram",()=>{
  const kinds=["click","repeat","hold","swipe","delivery","panorama","dialogue",...Object.keys(activities())]
  const shapes=kinds.map(kind=>markerIcon(kind).querySelector(".marker-symbol").getAttribute("d"))
  expect(new Set(shapes).size).toBe(kinds.length)
})

it("retains custom artwork, direction and color together",()=>{
  const btn=document.createElement("button")
  renderGestureMarker(btn,{gesture:"swipe",swipeAngle:132,accentColor:"#123456",buttonImage:"data:image/png;base64,AA=="})
  expect(btn.querySelector("img")).not.toBeNull()
  expect(btn.querySelector(".marker-badge").style.rotate).toBe("132deg")
  expect(btn.style.getPropertyValue("--marker-color")).toBe("#123456")
})
