param([string]$Node = 'node')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$tools = Join-Path $PSScriptRoot '..\tools'
$dir = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
Push-Location $dir
try {
    $bitmap = [Drawing.Bitmap]::new(7, 3)
    foreach ($color in 'Red', 'Blue') {
        $g = [Drawing.Graphics]::FromImage($bitmap)
        $g.Clear([Drawing.Color]::FromName($color))
        $g.Dispose()
        $bitmap.Save("$dir\$color.png", [Drawing.Imaging.ImageFormat]::Png)
        $bitmap.Save("$dir\$color.jpg", [Drawing.Imaging.ImageFormat]::Jpeg)
    }
    $bitmap.Dispose()
    function New-TestRecord($name) {
        $bytes = [IO.File]::ReadAllBytes("$dir\$name")
        [BitConverter]::GetBytes($bytes.Length) + [byte[]]::new(28) + $bytes + [byte[]]::new((4 - $bytes.Length % 4) % 4)
    }
    $png = New-TestRecord Red.png
    $jpg = New-TestRecord Red.jpg
    [IO.File]::WriteAllBytes("$dir\in.bin", ([byte[]]::new(32) + $png + $jpg + $png))
    & $Node "$tools\unpack_asus_ui_bundle.mjs" in.bin images manifest.txt
    if ($LASTEXITCODE -or (Get-FileHash images/0001_7x3.jpg).Hash -ne (Get-FileHash Red.jpg).Hash) { throw 'JPEG unpack failed' }
    & $Node "$tools\replace_ui_bundle_images.mjs" in.bin out.bin 1=Blue.jpg 2=Blue.png
    if ($LASTEXITCODE) { throw 'Mixed replacement failed' }
    [IO.File]::WriteAllBytes("$dir\expected.bin", ([byte[]]::new(32) + $png + (New-TestRecord Blue.jpg) + (New-TestRecord Blue.png)))
    if ((Get-FileHash expected.bin).Hash -ne (Get-FileHash out.bin).Hash) { throw 'Unexpected bundle bytes' }
    & $Node "$tools\replace_ui_bundle_images.mjs" in.bin bad.bin 1=Blue.png 2>$null
    if (!$LASTEXITCODE -or (Test-Path bad.bin)) { throw 'Accepted wrong format' }
    $small = [Drawing.Bitmap]::new(3, 7)
    $small.Save("$dir\small.jpg", [Drawing.Imaging.ImageFormat]::Jpeg)
    $small.Dispose()
    & $Node "$tools\replace_ui_bundle_images.mjs" in.bin bad.bin 1=small.jpg 2>$null
    if (!$LASTEXITCODE -or (Test-Path bad.bin)) { throw 'Accepted wrong dimensions' }
    $broken = [IO.File]::ReadAllBytes("$dir\in.bin")
    $broken[32 + $png.Length + 32 + (Get-Item Red.jpg).Length - 1] = 0
    [IO.File]::WriteAllBytes("$dir\broken.bin", $broken)
    & $Node "$tools\unpack_asus_ui_bundle.mjs" broken.bin images 2>$null
    if (!$LASTEXITCODE) { throw 'Accepted missing JPEG end marker' }
    $broken = [IO.File]::ReadAllBytes("$dir\in.bin")
    $broken[32]--
    [IO.File]::WriteAllBytes("$dir\broken.bin", $broken)
    & $Node "$tools\unpack_asus_ui_bundle.mjs" broken.bin images 2>$null
    if (!$LASTEXITCODE) { throw 'Accepted inconsistent PNG length' }
    'PASS'
} finally {
    Pop-Location
    Remove-Item -LiteralPath $dir.FullName -Recurse -Force
}
