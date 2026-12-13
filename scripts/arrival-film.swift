// Build an original 19-second captioned orientation clip. macOS tool only.
// Input is the assessment copy from the local reservation prototype. No patient image or recording.
import Foundation
import AppKit
import AVFoundation
import CoreVideo
import CoreGraphics

let w = 1280, h = 720, fps = 24, seconds = 19
let fm=FileManager.default
let path=URL(fileURLWithPath:CommandLine.arguments.count>1 ? CommandLine.arguments[1] : "review/arrival",isDirectory:true)
try fm.createDirectory(at:path,withIntermediateDirectories:true)
let destination=path.appendingPathComponent("assessment.mp4")
let poster=path.appendingPathComponent("assessment.jpg")
guard !fm.fileExists(atPath:destination.path), !fm.fileExists(atPath:poster.path) else {
  fatalError("Choose an unused output folder")
}
func color(_ hex:Int,_ a:Double=1) -> NSColor{
  NSColor(srgbRed:Double(hex >> 16 & 255)/255,green:Double(hex >> 8 & 255)/255,blue:Double(hex & 255)/255,alpha:a)
}
let ink=color(0x122038), muted=color(0x445977), blue=color(0x165fe3),grey=color(0x5a6c83), white=color(0xffffff)
func tile(_ x:Double,_ y:Double,_ width:Double,_ height:Double,_ radius:Double,_ c:NSColor){
  let path=NSBezierPath(roundedRect:NSRect(x:x,y:y,width:width,height:height),xRadius:radius,yRadius:radius)
  c.setFill();path.fill()
}
func circle(_ x:Double,_ y:Double,_ r:Double,_ c:NSColor){
  c.setFill();NSBezierPath(ovalIn:NSRect(x:x-r,y:y-r,width:r*2,height:r*2)).fill()
}
func line(_ points:[(Double,Double)],_ width:Double,_ c:NSColor){
  let path=NSBezierPath()
  for (i,p) in points.enumerated(){
    let pt=NSPoint(x:p.0,y:p.1)
    if i==0{path.move(to:pt)}else{path.line(to:pt)}
  }
  path.lineCapStyle = .round;path.lineJoinStyle = .round;path.lineWidth=width
  c.setStroke();path.stroke()
}
func label(_ text:String,_ x:Double,_ y:Double,_ size:Double,_ weight:NSFont.Weight,_ col:NSColor,_ maxWidth:Double=1140){
  let attr:[NSAttributedString.Key:Any]=[.font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:col]
  let measure=(text as NSString).size(withAttributes:attr)
  precondition(measure.width<=maxWidth,"Text exceeds safe area: "+text)
  (text as NSString).draw(at:NSPoint(x:x,y:y),withAttributes:attr)
}
func ease(_ raw:Double) -> Double{
  let s=min(1,max(0,raw))
  return 1-pow(1-s,3)
}
let starts:[Double]=[0,3.5,8.5,13.5]
let titles=[["第一次到店评估","会做什么？"],["核对预约，聊聊需求"],["听取说明，再做决定"],["了解下一步安排"]]
let lines=[["用三个步骤，提前了解流程。"],["先核对到店信息，再和康复师","说说你想了解的问题。"],["康复师会说明评估流程。","你可以提问，再决定是否继续。"],["一起讨论评估结果和后续安排。","居家训练须经专业人员批准。"]]
let badge=["到店评估","01    到店登记","02    评估沟通","03    评估结束"]
func symbol(_ i:Int,_ t:Double,_ c:CGContext){
  c.saveGState()
  defer {c.restoreGState()}
  let e=ease(t/0.52)
  c.translateBy(x:1020+24*(1-e),y:337+sin(t*1.7)*4)
  c.scaleBy(x:0.92+e*0.08,y:0.92+e*0.08)
  circle(0,0,192,color(0xeaf2ff))
  circle(0,0,157,color(0xd6e7ff))
  circle(-151,-113,16,color(0x8bb9ff))
  circle(153,-108,7,color(0x679aff))
  circle(106,138,26,color(0x96d7ff))
  c.saveGState()
  c.rotate(by:(-0.08+0.1*(1-e)))
  switch i{
    case 0:
      tile(-112,-90,224,199,37,color(0x5a8eee))
      tile(-112,-98,224,199,37,white)
      tile(-112,-98,224,61,31,blue)
      tile(-112,-64,224,27,0,blue)
      for x in [-62.0,62.0] {line([(x,-115),(x,-78)],16,muted)}
      for row in 0...1 {for col in 0...2{
        tile(-74+60*Double(col),-12+49*Double(row),28,27,8,color(col==1 && row==0 ? 0x1466ea : 0xcfe0fa))
      }}
    case 1:
      tile(-91,-112,182,227,29,color(0x679aff))
      tile(-96,-121,182,227,29,white)
      tile(-45,-136,80,35,15,blue)
      circle(-6,-48,24,color(0x588fee))
      tile(-51,-16,90,27,14,color(0x588fee))
      for row in 0...1{tile(-60,34+Double(row)*31,112,11,6,color(0xbcd4fa))}
    case 2:
      tile(-135,-97,182,121,33,blue)
      line([(-88,-7),(-101,33),(-56,8)],21,blue)
      line([(-97,-54),(13,-54)],11,white)
      line([(-97,-23),(-49,-23)],11,white)
      c.translateBy(x:0,y:17*(1-e))
      tile(-57,-26,188,123,34,white)
      line([(86,57),(88,110),(34,71)],14,white)
      for n in 0...2{circle(-10+47*Double(n),34,11*(0.92+0.08*cos(t*4-Double(n))),blue)}
    default:
      tile(-97,-117,195,228,28,blue)
      tile(-81,-104,163,200,20,white)
      for i in 0...2{
        let y = -59.0+Double(i)*55
        line([(-51,y),(-42,y+9),(-24,y-11)],7,blue)
        tile(-5,y-6,63,12,6,color(0x97bdfa))
      }
  }
  c.restoreGState()
  if i != 2 {
    c.saveGState()
    let k=0.6+0.4*ease((t-0.12)/0.4)
    c.translateBy(x:87,y:74);c.scaleBy(x:k,y:k)
    circle(0,0,60,white);circle(0,0,51,color(0x1976f1))
    line([(-23,-1),(-7,17),(26,-17)],11,white)
    c.restoreGState()
  }
}
func render(_ frame:Int,_ context:CGContext){
  let now=Double(frame)/Double(fps)
  let idx=starts.lastIndex(where:{$0<=now}) ?? 0
  let t=now-starts[idx]
  NSGraphicsContext.saveGraphicsState()
  defer {NSGraphicsContext.restoreGraphicsState()}
  context.translateBy(x:0,y:Double(h));context.scaleBy(x:1,y:-1)
  NSGraphicsContext.current=NSGraphicsContext(cgContext:context,flipped:true)
  let rect=CGRect(x:0,y:0,width:w,height:h)
  let bg=NSGradient(starting:color(0xf7faff),ending:color(0xe6f0ff))!
  bg.draw(in:rect,angle:20)
  tile(38,36,1204,648,50,white)
  label("rui",89,62,57,.bold,ink)
  tile(181,80,2,38,1,color(0xd9e4f3))
  label("到店指南",207,80,31,.semibold,muted)
  for n in 0..<4{
    let x=912+Double(n)*72
    tile(x,96,58,9,4.5,color(0xe4ecfc))
    let end=n<3 ? starts[n+1] : Double(seconds)
    let amount=min(1,max(0,(now-starts[n])/(end-starts[n])))
    if amount>0{tile(x,96,58*amount,9,4.5,blue)}
  }
  let delta=16*(1-ease(t/0.42))
  label(badge[idx],91,184+delta,37,.semibold,blue)
  for (i,title) in titles[idx].enumerated(){label(title,87,252+Double(i)*85+delta,idx==0 ? 73:67,.semibold,ink,729)}
  for (i,line) in lines[idx].enumerated(){label(line,91,(idx==0 ? 468:386)+Double(i)*67+delta,44,.regular,muted,718)}
  symbol(idx,t,context)
  tile(87,566,1106,2,1,color(0xe3ebf6))
  label("演示流程，实际安排以机构确认为准。",91,592,30,.regular,grey)
}
let writer=try AVAssetWriter(outputURL:destination,fileType:.mp4)
writer.shouldOptimizeForNetworkUse=true
let settings:[String:Any]=[
  AVVideoCodecKey:AVVideoCodecType.h264,
  AVVideoWidthKey:w,AVVideoHeightKey:h,
  AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:1400000,AVVideoMaxKeyFrameIntervalKey:fps,AVVideoProfileLevelKey:AVVideoProfileLevelH264HighAutoLevel]
]
let input=AVAssetWriterInput(mediaType:.video,outputSettings:settings)
input.expectsMediaDataInRealTime=false
let properties:[String:Any]=[
  kCVPixelBufferPixelFormatTypeKey as String:Int(kCVPixelFormatType_32BGRA),
  kCVPixelBufferWidthKey as String:w,kCVPixelBufferHeightKey as String:h,
  kCVPixelBufferCGImageCompatibilityKey as String:true,kCVPixelBufferCGBitmapContextCompatibilityKey as String:true
]
let adapter=AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:input,sourcePixelBufferAttributes:properties)
guard writer.canAdd(input) else {fatalError("Missing H.264 input")}
writer.add(input)
guard writer.startWriting() else {fatalError("Encoder failed \(String(describing: writer.error))")}
writer.startSession(atSourceTime:.zero)
let space=CGColorSpace(name:CGColorSpace.sRGB)!
for frame in 0..<(fps*seconds){
  while !input.isReadyForMoreMediaData{
    guard writer.status == .writing else {fatalError("Writer stopped \(String(describing: writer.error))")}
    Thread.sleep(forTimeInterval:0.004)
  }
  autoreleasepool{
    var pixel:CVPixelBuffer?
    guard let pool=adapter.pixelBufferPool,CVPixelBufferPoolCreatePixelBuffer(nil,pool,&pixel)==kCVReturnSuccess,let buffer=pixel else {fatalError("No buffer")}
    CVPixelBufferLockBaseAddress(buffer,[])
    let flags=CGBitmapInfo.byteOrder32Little.rawValue|CGImageAlphaInfo.premultipliedFirst.rawValue
    let c=CGContext(data:CVPixelBufferGetBaseAddress(buffer),width:w,height:h,bitsPerComponent:8,bytesPerRow:CVPixelBufferGetBytesPerRow(buffer),space:space,bitmapInfo:flags)!
    render(frame,c)
    if frame==fps{
      let image=NSBitmapImageRep(cgImage:c.makeImage()!)
      try! image.representation(using:.jpeg,properties:[.compressionFactor:0.92])!.write(to:poster)
    }
    CVPixelBufferUnlockBaseAddress(buffer,[])
    guard adapter.append(buffer,withPresentationTime:CMTime(value:Int64(frame),timescale:Int32(fps))) else {fatalError("Frame not appended \(String(describing: writer.error))")}
  }
}
input.markAsFinished()
writer.endSession(atSourceTime:CMTime(value:Int64(seconds),timescale:1))
let done=DispatchSemaphore(value:0)
writer.finishWriting{done.signal()}
guard done.wait(timeout:.now()+30) == .success && writer.status == .completed else {fatalError("Encoding incomplete \(String(describing: writer.error))")}
print("Wrote \(seconds) seconds at \(fps) fps into "+path.lastPathComponent)

