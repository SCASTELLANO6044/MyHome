# Rasterize the app's original geometric house/TV mark. No external artwork.
Add-Type -AssemblyName System.Drawing
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$bitmap = New-Object System.Drawing.Bitmap 1024,1024
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#070708'))
$pen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#D9DDE4')),56
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$graphics.DrawLines($pen, [System.Drawing.Point[]]@([System.Drawing.Point]::new(224,480),[System.Drawing.Point]::new(512,240),[System.Drawing.Point]::new(800,480)))
$graphics.DrawLines($pen, [System.Drawing.Point[]]@([System.Drawing.Point]::new(304,424),[System.Drawing.Point]::new(304,760),[System.Drawing.Point]::new(720,760),[System.Drawing.Point]::new(720,424)))
$pen.Width = 36
$graphics.DrawRectangle($pen,404,488,216,152)
$graphics.DrawLine($pen,470,698,554,698)
$bitmap.Save((Join-Path $projectRoot 'mobile\assets\myhome.png'),[System.Drawing.Imaging.ImageFormat]::Png)
$pen.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
