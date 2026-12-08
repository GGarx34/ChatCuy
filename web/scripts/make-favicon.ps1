Add-Type -AssemblyName System.Drawing

$src = "Z:\DockerData\ChatCuy\web\public\logo\logo-square-192.png"
$img = [System.Drawing.Bitmap]::FromFile($src)
$tmp = $env:TEMP

$sizes = @(16, 32, 48)
$pngBytes = @()
foreach ($s in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap($s, $s)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($img, 0, 0, $s, $s)
  $g.Dispose()
  $path = Join-Path $tmp ("fav-$s.png")
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  $pngBytes += , ([System.IO.File]::ReadAllBytes($path))
  Remove-Item $path -Force
}

$headerSize = 6 + (16 * $pngBytes.Count)
$offset = $headerSize
$out = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($out)
$bw.Write([UInt16]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]$pngBytes.Count)
for ($i = 0; $i -lt $pngBytes.Count; $i++) {
  $s = $sizes[$i]
  $bw.Write([byte]$s); $bw.Write([byte]$s)
  $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([UInt16]1); $bw.Write([UInt16]32)
  $bw.Write([UInt32]$pngBytes[$i].Length)
  $bw.Write([UInt32]$offset)
  $offset += $pngBytes[$i].Length
}
foreach ($p in $pngBytes) { $bw.Write($p) }
$bw.Flush()

$bytes = $out.ToArray()
[System.IO.File]::WriteAllBytes("Z:\DockerData\ChatCuy\web\public\favicon.ico", $bytes)
[System.IO.File]::WriteAllBytes("Z:\DockerData\ChatCuy\web\src\app\favicon.ico", $bytes)

$bw.Dispose(); $out.Dispose(); $img.Dispose()
Write-Output ("favicon.ico {0} bytes" -f $bytes.Length)
