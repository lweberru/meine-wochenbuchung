import AppKit
let folder=CommandLine.arguments[1]
try FileManager.default.createDirectory(atPath:folder,withIntermediateDirectories:true)
for size in [16,32,64,128,256,512,1024] {
    let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:size,pixelsHigh:size,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    let context=NSGraphicsContext(bitmapImageRep:rep)!
    NSGraphicsContext.saveGraphicsState();NSGraphicsContext.current=context
    let scale=CGFloat(size)/1024
    let transform=NSAffineTransform();transform.scale(by:scale);transform.concat()
    NSColor(calibratedRed:0.13,green:0.25,blue:0.64,alpha:1).setFill()
    NSBezierPath(roundedRect:NSRect(x:40,y:40,width:944,height:944),xRadius:205,yRadius:205).fill()
    NSColor.white.setFill();NSBezierPath(roundedRect:NSRect(x:195,y:200,width:634,height:620),xRadius:72,yRadius:72).fill()
    NSColor(calibratedRed:0.84,green:0.90,blue:1,alpha:1).setFill()
    NSBezierPath(roundedRect:NSRect(x:195,y:666,width:634,height:154),xRadius:65,yRadius:65).fill()
    NSColor.white.setFill();NSRect(x:195,y:666,width:634,height:70).fill()
    NSColor(calibratedRed:0.13,green:0.25,blue:0.64,alpha:1).setStroke()
    for x in [350,674] { let binder=NSBezierPath();binder.lineWidth=44;binder.lineCapStyle = .round;binder.move(to:NSPoint(x:x,y:765));binder.line(to:NSPoint(x:x,y:855));binder.stroke() }
    NSColor(calibratedRed:0.15,green:0.65,blue:0.48,alpha:1).setStroke()
    let tick=NSBezierPath();tick.lineWidth=65;tick.lineCapStyle = .round;tick.lineJoinStyle = .round;tick.move(to:NSPoint(x:330,y:449));tick.line(to:NSPoint(x:459,y:330));tick.line(to:NSPoint(x:695,y:570));tick.stroke()
    NSGraphicsContext.restoreGraphicsState()
    let data=rep.representation(using:.png,properties:[:])!
    let names:[String]
    switch size {case 16:names=["icon_16x16"];case 32:names=["icon_16x16@2x","icon_32x32"];case 64:names=["icon_32x32@2x"];case 128:names=["icon_128x128"];case 256:names=["icon_128x128@2x","icon_256x256"];case 512:names=["icon_256x256@2x","icon_512x512"];default:names=["icon_512x512@2x"]}
    for name in names {try data.write(to:URL(fileURLWithPath:folder).appendingPathComponent(name+".png"))}
}
