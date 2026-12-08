Add-Type -AssemblyName System.Drawing

$logo = "Z:\DockerData\ChatCuy\web\public\logo\logo.png"
$out = "Z:\DockerData\ChatCuy\web\public\logo\og-image.png"

$W = 1200; $H = 630
$canvas = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($canvas)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

# Latar: kertas hangat.
$bg = [System.Drawing.Color]::FromArgb(255, 250, 249, 247)
$g.Clear($bg)

# Pita oranye tipis di kiri sebagai aksen.
$accent = [System.Drawing.Color]::FromArgb(255, 244, 85, 28)
$g.FillRectangle((New-Object System.Drawing.SolidBrush($accent)), 0, 0, 12, $H)

# Logo di tengah atas, lebar 560px.
$img = [System.Drawing.Image]::FromFile($logo)
$lw = 560
$lh = [int]($img.Height * ($lw / $img.Width))
$lx = [int](($W - $lw) / 2) + 6
$ly = 120
$g.DrawImage($img, $lx, $ly, $lw, $lh)
$img.Dispose()

# Tagline.
$ink = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 32, 36, 42))
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 92, 96, 104))
$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = [System.Drawing.StringAlignment]::Center

$fHead = New-Object System.Drawing.Font("Segoe UI", 21, [System.Drawing.FontStyle]::Bold)
$fSub = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Regular)

$rectHead = New-Object System.Drawing.RectangleF(70, ($ly + $lh + 34), ($W - 140), 90)
$g.DrawString("Inbox, katalog, dan pembayaran WhatsApp`nsemua dalam satu dashboard", $fHead, $ink, $rectHead, $fmt)

$rectSub = New-Object System.Drawing.RectangleF(70, ($ly + $lh + 132), ($W - 140), 40)
$g.DrawString("Dibuat untuk UMKM Indonesia", $fSub, $muted, $rectSub, $fmt)

$g.Dispose()
$canvas.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$canvas.Dispose()

Write-Output "og-image.png 1200x630 dibuat"
