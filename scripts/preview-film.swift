// Render a silent walkthrough from real screens produced by test/tour.py. macOS only.
// swiftc scripts/preview-film.swift -o review/film
// review/film --proof   (render thumbnails)      review/film --export  (two MP4s)
import Foundation
import AppKit
import AVFoundation
import CoreVideo
import CoreGraphics

struct Scene {
    let time: Int
    let topic: String
    let title: [String]
    let detail: [String]
    let first: String
    let second: String
    let desktop: String?
    init(_ time:Int,_ topic:String,_ title:[String],_ detail:[String],_ first:String,_ second:String,_ desktop:String?=nil){
        self.time=time;self.topic=topic;self.title=title;self.detail=detail
        self.first=first;self.second=second;self.desktop=desktop
    }
}
let scenes=[
    Scene(4,"双端联动",["从门店预约","到居家跟练"],["在管理端和用户端，","查看同一份虚构档案。"],"office","client"),
    Scene(5,"预约到店",["用户选时间","前台确认"],["先提交意向时间，","确认后双方同步看到结果。"],"intent","confirmed"),
    Scene(5,"预约日历",["按治疗师","查看日程"],["点选空位即可登记。","改期确认前保留原时段。"],"schedule-phone","schedule-phone","schedule-wide"),
    Scene(5,"到店开单",["登记到店","核对订单"],["自动带入用户和预约项目。","演示金额自行填写，不会扣款。"],"billing-draft","billing-order"),
    Scene(5,"安全建档",["完成建档","等待专业审核"],["核对授权和问答，","专业人员批准后才可跟练。"],"health","approval"),
    Scene(5,"AI 安排",["选方便的时段","预览本周计划"],["本地规则只分配时段，","保留课程、时长和休息日。"],"preferences","plan"),
    Scene(7,"录音跟练",["跟随录音","看清当前进度"],["动作提示与录音同步。","支持暂停和前后跳转 15 秒。"],"breath","feedback"),
    Scene(5,"持续记录",["记录感受","按天回顾"],["本演示可快进到结尾。","两节均完成才计为有效日。"],"feedback","record"),
    Scene(5,"专业复核",["身体不适","上报即暂停"],["恢复训练需要专业复核。","技术反馈不触发暂停。"],"paused","review"),
    Scene(5,"科普与活动",["看科普","预约到店"],["可从科普或活动进入预约。","打卡和有效训练分别记录。"],"orientation","reward"),
    Scene(5,"门店管理",["56 个入口","78 个页签"],["查看收银、库存和排班。","在演示页顶部切换体验场景。"],"apps-phone","apps-phone","apps-wide")
]
let mobileTitles=[
    "从门店预约到居家跟练","用户选时间，前台确认","按治疗师查看预约日历","从到店登记到订单审核","建档后，等待专业审核",
    "选择时段，预览本周计划","跟随录音，查看当前进度","记录感受，按天回顾","上报身体不适，暂停训练",
    "看完科普，预约到店","56 个管理入口，78 个页签"
]
let fps=24
let total=scenes.reduce(0){$0+$1.time}
let fm=FileManager.default
let root=URL(fileURLWithPath:fm.currentDirectoryPath,isDirectory:true)
let source=root.appendingPathComponent("review/tour",isDirectory:true)
let check=root.appendingPathComponent("review/tour-check",isDirectory:true)
let target=root.appendingPathComponent(CommandLine.arguments.contains("--stage") ? "review/film-candidate" : "delivery",isDirectory:true)
let space=CGColorSpace(name:CGColorSpace.sRGB)!
let flags=CGBitmapInfo.byteOrder32Little.rawValue|CGImageAlphaInfo.premultipliedFirst.rawValue
func color(_ rgb:Int,_ opacity:Double=1)->NSColor{
    NSColor(srgbRed:Double((rgb>>16)&255)/255,green:Double((rgb>>8)&255)/255,blue:Double(rgb&255)/255,alpha:opacity)
}
let ink=color(0x111c33),blue=color(0x155be3),slate=color(0x465872),paper=color(0xffffff)
func ease(_ t:Double)->Double{let value=min(1,max(0,t));return 1-pow(1-value,3)}
func smooth(_ t:Double)->Double{let s=min(1,max(0,t));return s*s*(3-2*s)}
func tile(_ rect:CGRect,_ radius:Double,_ fill:NSColor){
    fill.setFill();NSBezierPath(roundedRect:rect,xRadius:radius,yRadius:radius).fill()
}
func type(_ string:String,_ position:CGPoint,_ size:Double,_ weight:NSFont.Weight,_ tint:NSColor,_ width:Double,_ kern:Double=0){
    let attributes:[NSAttributedString.Key:Any]=[.font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:tint,.kern:kern]
    let length=(string as NSString).size(withAttributes:attributes).width
    precondition(length<=width,"Outside safe horizontal margin \(string): \(length)> \(width)")
    (string as NSString).draw(at:position,withAttributes:attributes)
}
func withCanvas(_ c:CGContext,_ height:Int,body:()->Void){
    NSGraphicsContext.saveGraphicsState();c.saveGState()
    defer{c.restoreGState();NSGraphicsContext.restoreGraphicsState()}
    c.translateBy(x:0,y:Double(height));c.scaleBy(x:1,y:-1)
    let graphics=NSGraphicsContext(cgContext:c,flipped:true)
    NSGraphicsContext.current=graphics
    graphics.imageInterpolation = .high
    body()
}
func bitmap(_ w:Int,_ h:Int)->CGContext{
    CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:space,bitmapInfo:flags)!
}
func write(_ image:CGImage,to path:URL){
    try! NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:])!.write(to:path)
}
func draw(_ image:NSImage,_ rect:CGRect,_ alpha:Double=1){
    image.draw(in:rect,from:.zero,operation:.sourceOver,fraction:alpha,respectFlipped:true,hints:nil)
}
final class Film {
    let portrait:Bool
    var w:Int {portrait ? 1080:1920}
    var h:Int {portrait ? 1920:1080}
    var tag:String {portrait ? "mobile":"wide"}
    private var cache:[String:NSImage]=[:]
    private var background:NSImage!
    init(_ mobile:Bool){
        portrait=mobile
        let ctx=bitmap(w,h)
        withCanvas(ctx,h){
            NSGradient(starting:color(0xfbfcff),ending:color(0xdeeafb))!.draw(in:CGRect(x:0,y:0,width:w,height:h),angle:32)
            let x=portrait ? 78.0:108.0,y=portrait ? 54.0:72.0
            type("rui",CGPoint(x:x,y:y),70,.bold,ink,110,-3.6)
            tile(CGRect(x:x+116,y:y+24,width:2,height:43),1,color(0xc9d6eb))
            type("双端演示",CGPoint(x:x+142,y:y+24),32,.medium,slate,200)
            type("虚构数据   ·   仅供演示",CGPoint(x:x,y:portrait ? 1818:962),portrait ? 30:25,.regular,slate,430)
        }
        background=NSImage(cgImage:ctx.makeImage()!,size:NSSize(width:w,height:h))
    }
    func shot(_ name:String,_ time:Double)->NSImage{
        let resolved=name=="breath" ? String(format:"breath-%03d",min(83,max(0,Int(time*12)))):name
        if let image=cache[resolved]{return image}
        guard let image=NSImage(contentsOf:source.appendingPathComponent(resolved+".png")) else{fatalError("No frame "+resolved)}
        if name=="breath"{
            for k in Array(cache.keys) where k.hasPrefix("breath-"){cache.removeValue(forKey:k)}
        }
        cache[resolved]=image
        return image
    }
    func screen(_ name:String,_ rect:CGRect,_ radius:Double,_ t:Double,_ c:CGContext,next:String?=nil,slide:Double=0){
        let image=shot(name,t)
        precondition(abs(image.size.width/image.size.height-rect.width/rect.height)<0.01,"Unexpected screenshot dimensions "+name)
        let outside=rect.insetBy(dx:-6,dy:-6)
        c.saveGState()
        c.setShadow(offset:CGSize(width:0,height:-17),blur:44,color:color(0x25498d,0.175).cgColor)
        tile(outside,radius+6,color(0xfbfdfd))
        c.restoreGState()
        c.saveGState()
        let border=NSBezierPath(roundedRect:rect,xRadius:radius,yRadius:radius)
        border.addClip()
        if let next=next, slide>0 {
            let following=shot(next,t)
            precondition(abs(following.size.width/following.size.height-rect.width/rect.height)<0.01)
            let offset=(slide*rect.width).rounded()
            if offset<rect.width {draw(image,rect.offsetBy(dx:-offset,dy:0))}
            draw(following,rect.offsetBy(dx:rect.width-offset,dy:0))
        }else{draw(image,rect)}
        c.restoreGState()
        color(0x213667,0.11).setStroke();border.lineWidth=1.4;border.stroke()
    }
    func chapter(_ i:Int,_ t:Double,_ opacity:Double,_ c:CGContext){
        if opacity<=0{return}
        let scene=scenes[i]
        let x=portrait ? 78.0:108.0
        let arrive=i==0 ? 1:ease(t/0.56)
        let rise=24*(1-arrive)
        c.saveGState()
        if opacity<1{c.setAlpha(opacity);c.beginTransparencyLayer(auxiliaryInfo:nil)}
        defer{if opacity<1{c.endTransparencyLayer()};c.restoreGState()}
        let topic=String(format:"%02d   ",i+1)+scene.topic
        type(topic,CGPoint(x:portrait ? 731:x,y:portrait ? 81:274+rise),portrait ? 32:33,.semibold,blue,305)
        if portrait{
            let sentence=mobileTitles[i]
            let size=sentence.count>12 ? 65.0:72.0
            type(sentence,CGPoint(x:x-3,y:183+rise),size,.bold,ink,935,-1.5)
            for (n,text) in scene.detail.enumerated(){
                type(text,CGPoint(x:x,y:304+Double(n)*56+rise),39,.regular,slate,930)
            }
        }else{
            for (n,text) in scene.title.enumerated(){
                type(text,CGPoint(x:x-4,y:358+Double(n)*107+rise),85,.bold,ink,622,-1)
            }
            for (n,text) in scene.detail.enumerated(){
                type(text,CGPoint(x:x,y:639+Double(n)*58+rise),36,.regular,slate,630)
            }
        }
        let duration=Double(scene.time),fraction=max(0,min(1,t/duration))
        for k in 0..<scenes.count{
            let len=((portrait ? 492.0:521.0)-Double(scenes.count-1)*9)/Double(scenes.count)
            let bar=CGRect(x:(portrait ? 492:x)+Double(k)*(len+9),y:portrait ? 1836:836,width:len,height:8)
            tile(bar,4,color(0xcad9ef))
            let amount=k<i ? 1.0:k==i ? fraction:0
            if amount>0.01{tile(CGRect(x:bar.minX,y:bar.minY,width:bar.width*amount,height:8),4,blue)}
        }
        if portrait{
            let single=scene.first==scene.second||scene.first=="breath"
            let switchToSecond=single ? 0:smooth((t-duration/2+0.16)/0.32)
            let rect=CGRect(x:244,y:468+rise,width:592,height:592*844/390)
            screen(scene.first,rect,50,t,c,next:scene.second,slide:switchToSecond)
        }else if let wide=scene.desktop{
            let width=1090.0
            let rect=CGRect(x:732,y:118+rise,width:width,height:width*790/1020)
            screen(wide,rect,24,t,c)
        }else{
            let width=411.0,height=width*844/390
            let second=i==0 ? 1:ease((t-0.13)/0.56)
            let a=CGRect(x:871+15*(1-arrive),y:73+rise,width:width,height:height)
            let b=CGRect(x:1354+24*(1-second),y:119+35*(1-second),width:width,height:height)
            screen(scene.first,a,36,t,c)
            screen(scene.second,b,36,t,c)
        }
    }
    func render(_ frame:Int,_ context:CGContext){
        let now=Double(frame)/Double(fps)
        var i=0,start=0.0
        while i<scenes.count-1&&now>=start+Double(scenes[i].time){start+=Double(scenes[i].time);i+=1}
        let t=now-start
        withCanvas(context,h){
            draw(background,CGRect(x:0,y:0,width:w,height:h))
            if i>0&&t<0.28{
                let f=smooth(t/0.28)
                chapter(i-1,Double(scenes[i-1].time),1-f,context)
                chapter(i,t,f,context)
            }else{chapter(i,t,1,context)}
        }
    }
    func proof(){
        let thumbW=portrait ? 300:640, thumbH=portrait ? 533:360
        let columns=portrait ? 4:2,rows=(scenes.count+columns-1)/columns
        let collage=bitmap(thumbW*columns,thumbH*rows)
        var start=0
        for i in 0..<scenes.count{
            autoreleasepool{
                let c=bitmap(w,h)
                render(start*fps + min(fps*2,scenes[i].time*fps/2 - fps/2),c)
                let picture=c.makeImage()!
                write(picture,to:check.appendingPathComponent("\(tag)-\(i).png"))
                withCanvas(collage,thumbH*rows){
                    draw(NSImage(cgImage:picture,size:NSSize(width:w,height:h)),
                          CGRect(x:i%columns*thumbW,y:i/columns*thumbH,width:thumbW,height:thumbH))
                }
                if portrait&&scenes[i].first != scenes[i].second{
                    let second=bitmap(w,h)
                    render((start+scenes[i].time-1)*fps,second)
                    write(second.makeImage()!,to:check.appendingPathComponent("\(tag)-\(i)b.png"))
                }
                start+=scenes[i].time
            }
        }
        write(collage.makeImage()!,to:check.appendingPathComponent("\(tag)-board.png"))
        print("PASS",tag,"storyboard",scenes.count,"chapters",total,"seconds")
    }
    func export() throws {
        let base=portrait ? "rui-preview-mobile.mp4":"rui-preview.mp4"
        let destination=target.appendingPathComponent(base)
        let work=check.appendingPathComponent(UUID().uuidString+".mp4")
        let writer=try AVAssetWriter(outputURL:work,fileType:.mp4)
        writer.shouldOptimizeForNetworkUse=true
        let settings:[String:Any]=[
           AVVideoCodecKey:AVVideoCodecType.h264,AVVideoWidthKey:w,AVVideoHeightKey:h,
           AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:3_800_000,AVVideoMaxKeyFrameIntervalKey:fps,
            AVVideoProfileLevelKey:AVVideoProfileLevelH264HighAutoLevel]]
        let track=AVAssetWriterInput(mediaType:.video,outputSettings:settings)
        track.expectsMediaDataInRealTime=false
        let properties:[String:Any]=[
          kCVPixelBufferPixelFormatTypeKey as String:Int(kCVPixelFormatType_32BGRA),
          kCVPixelBufferWidthKey as String:w,kCVPixelBufferHeightKey as String:h,
          kCVPixelBufferCGImageCompatibilityKey as String:true,kCVPixelBufferCGBitmapContextCompatibilityKey as String:true]
        let adapter=AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:track,sourcePixelBufferAttributes:properties)
        guard writer.canAdd(track) else {fatalError("Missing H.264 encoder")}
        writer.add(track)
        guard writer.startWriting() else{print("Encoding unavailable:",String(describing:writer.error));exit(1)}
        writer.startSession(atSourceTime:.zero)
        for frame in 0..<(fps*total){
            while !track.isReadyForMoreMediaData{
                guard writer.status == .writing else{fatalError("Writer error \(String(describing:writer.error))")}
                Thread.sleep(forTimeInterval:0.004)
            }
            if frame%(fps*10)==0{print("Rendering",base,frame/fps,"/",total)}
            autoreleasepool{
                var pixel:CVPixelBuffer?
                guard let pool=adapter.pixelBufferPool,CVPixelBufferPoolCreatePixelBuffer(nil,pool,&pixel)==kCVReturnSuccess,let buffer=pixel else{fatalError("Missing video buffer")}
                CVPixelBufferLockBaseAddress(buffer,[])
                let c=CGContext(data:CVPixelBufferGetBaseAddress(buffer),width:w,height:h,bitsPerComponent:8,
                    bytesPerRow:CVPixelBufferGetBytesPerRow(buffer),space:space,bitmapInfo:flags)!
                render(frame,c)
                CVPixelBufferUnlockBaseAddress(buffer,[])
                guard adapter.append(buffer,withPresentationTime:CMTime(value:Int64(frame),timescale:Int32(fps))) else{fatalError("Append failed")}
            }
        }
        track.markAsFinished()
        writer.endSession(atSourceTime:CMTime(value:Int64(total),timescale:1))
        let done=DispatchSemaphore(value:0)
        writer.finishWriting{done.signal()}
        guard done.wait(timeout:.now()+60) == .success && writer.status == .completed else{fatalError("Incomplete export")}
        if fm.fileExists(atPath:destination.path){_ = try fm.replaceItemAt(destination,withItemAt:work)}
        else{try fm.moveItem(at:work,to:destination)}
        print("PASS",base,total,"seconds",fps,"fps")
    }
}
try fm.createDirectory(at:check,withIntermediateDirectories:true)
try fm.createDirectory(at:target,withIntermediateDirectories:true)
precondition(scenes.count==mobileTitles.count && scenes.count==11 && total==56)
for format in [false,true]{
    let film=Film(format)
    if CommandLine.arguments.contains("--export"){try film.export()}else{film.proof()}
}
