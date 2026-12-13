// Optional verification of both H.264 walkthroughs. Decodes every image and checks time and luma.
// swiftc -parse-as-library test/film-check.swift -o review/check-film
import Foundation
import AVFoundation
import CoreVideo

@main struct FilmCheck {
    static func verify(_ path:String,width:Int,height:Int) async throws {
        let video = AVURLAsset(url:URL(fileURLWithPath:path))
        let duration=try await video.load(.duration)
        let tracks=try await video.loadTracks(withMediaType:.video)
        let sounds=try await video.loadTracks(withMediaType:.audio)
        guard tracks.count==1,let track=tracks.first,sounds.isEmpty,
              abs(duration.seconds-56)<0.01 else{fatalError("Container mismatch "+path)}
        let formats=try await track.load(.formatDescriptions)
        guard let format=formats.first,CMFormatDescriptionGetMediaSubType(format)==kCMVideoCodecType_H264 else{
            fatalError("Expected H.264")
        }
        let reader=try AVAssetReader(asset:video)
        let options=[kCVPixelBufferPixelFormatTypeKey as String:Int(kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange)]
        let output=AVAssetReaderTrackOutput(track:track,outputSettings:options)
        output.alwaysCopiesSampleData=false
        reader.add(output)
        guard reader.startReading() else{print("Cannot decode:",String(describing:reader.error));exit(1)}
        var count=0,minContrast=255
        while let sample=output.copyNextSampleBuffer(){
            let t=CMSampleBufferGetPresentationTimeStamp(sample).seconds
            guard abs(t-Double(count)/24)<0.002,
                let pixels=CMSampleBufferGetImageBuffer(sample),
                CVPixelBufferGetWidth(pixels)==width,CVPixelBufferGetHeight(pixels)==height
            else{fatalError("Frame \(count), time \(t)")}
            CVPixelBufferLockBaseAddress(pixels,.readOnly)
            let row=CVPixelBufferGetBytesPerRowOfPlane(pixels,0)
            let base=CVPixelBufferGetBaseAddressOfPlane(pixels,0)!.assumingMemoryBound(to:UInt8.self)
            var lo:UInt8=255,hi:UInt8=0
            for y in stride(from:0,to:height,by:11){
                for x in stride(from:0,to:width,by:13){
                    let value=base[row*y+x]
                    lo=min(value,lo);hi=max(value,hi)
                }
            }
            CVPixelBufferUnlockBaseAddress(pixels,.readOnly)
            minContrast=min(minContrast,Int(hi)-Int(lo))
            count+=1
        }
        guard reader.status == .completed && count==56*24 && minContrast>76 else{
            print("Incomplete or blank video:",reader.status.rawValue,String(describing:reader.error),count,minContrast);exit(1)
        }
        print("PASS",path,width,height,duration.seconds,"seconds",count,"decoded frames, minimum luma range",minContrast)
    }
    static func main()async throws{
        let folder=CommandLine.arguments.contains("--stage") ? "review/film-candidate/" : "delivery/"
        try await verify(folder+"rui-preview.mp4",width:1920,height:1080)
        try await verify(folder+"rui-preview-mobile.mp4",width:1080,height:1920)
    }
}
