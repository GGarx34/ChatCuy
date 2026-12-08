Add-Type -AssemblyName System.Drawing

$src = "Z:\DockerData\ChatCuy\api\src\assets\chatcuy-logo.png"
$outDir = "Z:\DockerData\ChatCuy\web\public\logo"
$img = [System.Drawing.Bitmap]::FromFile($src)
$w = $img.Width; $h = $img.Height

# Batas kanan mark: tinta mulai turun tajam di sekitar 78% dari tinggi kanvas.
$markRight = 790

# Bounding box mark dalam daerah ini.
$minX = -1; $maxX = -1; $minY = -1; $maxY = -1
for ($x = 0; $x -lt $markRight; $x++) {
  for ($y = 0; $y -lt $h; $y++) {
    if ($img.GetPixel($x, $y).A -gt 24) {
      if ($minX -lt 0) { $minX = $x }
      $maxX = $x
      if ($minY -lt 0 -or $y -lt $minY) { $minY = $y }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}

$mw = $maxX - $minX + 1
$mh = $maxY - $minY + 1
$side = [Math]::Max($mw, $mh)
$pad = [int]($side * 0.10)
$canvas = $side + ($pad * 2)
$cx = $minX + [int]($mw / 2)
$cy = $minY + [int]($mh / 2)

$square = New-Object System.Drawing.Bitmap($canvas, $canvas)
$g = [System.Drawing.Graphics]::FromImage($square)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$dst = New-Object System.Drawing.Rectangle(0, 0, $canvas, $canvas)
$sx = $cx - [int]($canvas / 2)
$sy = $cy - [int]($canvas / 2)
$srcRect = New-Object System.Drawing.Rectangle($sx, $sy, $canvas, $canvas)
$g.DrawImage($img, $dst, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$square.Save((Join-Path $outDir "logo-square.png"), [System.Drawing.Imaging.ImageFormat]::Png)

foreach ($size in @(192, 512)) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g2 = [System.Drawing.Graphics]::FromImage($bmp)
  $g2.Clear([System.Drawing.Color]::Transparent)
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g2.DrawImage($square, 0, 0, $size, $size)
  $g2.Dispose()
  $bmp.Save((Join-Path $outDir "logo-square-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

Write-Output ("mark x{0}..{1} y{2}..{3} = {4}x{5} | canvas {6} (src {7},{8})" -f $minX, $maxX, $minY, $maxY, $mw, $mh, $canvas, $sx, $sy)

$square.Dispose()
$img.Dispose()
