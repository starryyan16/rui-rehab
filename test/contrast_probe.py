"""Sample real page backgrounds in the disposable local browser where axe cannot resolve a gradient.

Only visible direct text with solid, opaque ink is sampled. This is a supplementary check,
not a replacement for manual inspection, zoom testing or an accessibility assessment.
"""
import base64


TEXT = r"""selectors=>{
  const output=[];
  for (const selector of selectors) {
    let el;
    try { el=document.querySelector(selector) } catch { continue }
    if (!el) continue;
    const style=getComputedStyle(el), ink=style.webkitTextFillColor||style.color;
    if (!/^rgb\(/.test(ink)) continue;
    let opaque=true;
    for (let node=el;node;node=node.parentElement) {
      if (getComputedStyle(node).opacity!=="1") opaque=false;
    }
    if (!opaque) continue;
    const font=parseFloat(style.fontSize), bold=Number(style.fontWeight)>=700;
    const points=[];
    for (const child of el.childNodes) {
      if (child.nodeType!==3 || !child.textContent.trim()) continue;
      const range=document.createRange();
      range.selectNodeContents(child);
      for (const rect of range.getClientRects()) {
        if (rect.width<4||rect.height<5) continue;
        for (const dx of [.08,.25,.5,.75,.92]) for (const dy of [.25,.5,.75]) {
          const x=rect.left+rect.width*dx,y=rect.top+rect.height*dy;
          if (x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&document.elementFromPoint(x,y)===el) {
            points.push([x,y]);
          }
        }
      }
    }
    if (points.length) output.push({selector,points,ink:ink.match(/\d+/g).map(Number),
        minimum:(font>=24||bold&&font>=56/3)?3:4.5});
  }
  return output;
}"""

# The screenshot stays local. Decode it only for reading RGB, and discard all image data.
PIXELS = r"""async ({png,targets,offset})=>{
  const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
  const image=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
  const width=image.width, height=image.height;
  const surface=new OffscreenCanvas(width,height);
  const context=surface.getContext("2d");
  context.drawImage(image,0,0);
  image.close();
  const data=context.getImageData(0,0,width,height).data;
  function luminance(rgb) {
    const linear=rgb.map(channel=>channel/255).map(c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4));
    return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
  }
  const result=[];
  for (const {selector,points,ink,minimum} of targets) {
    const fg=luminance(ink);
    let worst=22,samples=0,paper;
    for (const [rx,ry] of points) {
      const x=Math.floor(rx+offset.x),y=Math.floor(ry+offset.y);
      if (x<0||y<0||x>=width||y>=height) continue;
      const start=4*(width*y+x);
      const rgb=[data[start],data[start+1],data[start+2]];
      const bg=luminance(rgb),ratio=(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
      if (ratio<worst) { worst=ratio; paper=rgb }
      samples++;
    }
    if (samples) result.push({selector,ink,paper,samples,minimum,
      contrast:Number(worst.toFixed(3)),pass:worst>=minimum});
  }
  return result;
}"""


def probe(frame, incomplete):
    selectors = [selector for rule in incomplete if rule["id"] == "color-contrast"
                 for selector, reason in rule["nodes"] if "gradient" in reason or "pseudo element" in reason]
    if not selectors:
        return []
    page = getattr(frame, "page", frame)
    # A short-lived toast has pointer-events:none. Hit testing sees through it, but
    # the screenshot still contains its dark background. Let the real toast expire
    # rather than treating its pixels as the permanent backdrop of the list below.
    toast = page.locator("#toast")
    if toast.is_visible():
        toast.wait_for(state="hidden", timeout=5500)
    offset = {"x": 0, "y": 0}
    if frame is not page:
        iframe = frame.frame_element()
        box = iframe.bounding_box()
        if not box:
            return []
        border = iframe.evaluate("el=>({x:el.clientLeft,y:el.clientTop})")
        offset = {k: box[k] + border[k] for k in ("x", "y")}
    targets = frame.evaluate(TEXT, selectors)
    if not targets:
        return []
    # Hide only the ink while retaining geometry, currentColor decorations and gradients.
    temporary = frame.add_style_tag(content="*{-webkit-text-fill-color:transparent!important;text-shadow:none!important}")
    try:
        png = page.screenshot(scale="css", caret="hide")
    finally:
        temporary.evaluate("el=>el.remove()")
    return page.evaluate(PIXELS, {"png": base64.b64encode(png).decode("ascii"),
                                  "targets": targets, "offset": offset})
