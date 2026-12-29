# Compila il plugin e crea dist\jellyfin-helpdesk_<versione> (cartella da copiare in plugins) e il relativo zip.
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'Jellyfin.Plugin.Helpdesk'
$version = ([xml](Get-Content "$project\Jellyfin.Plugin.Helpdesk.csproj")).Project.PropertyGroup.Version

dotnet build $project -c Release --nologo -v quiet
if ($LASTEXITCODE -ne 0) { throw 'Compilazione non riuscita.' }

$name = "jellyfin-helpdesk_$version"
$out = Join-Path $PSScriptRoot "dist\$name"
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item "$project\bin\Release\net10.0\Jellyfin.Plugin.Helpdesk.dll" $out -Force
Copy-Item "$PSScriptRoot\icon.jpg" $out -Force

$meta = [ordered]@{
    category    = 'General'
    changelog   = 'TV notices of unread messages are repeated up to two more times. Unread messages also appear in the bell of the Bacheca plugin, if installed.'
    description = 'Lets users contact the administrators, and administrators contact users, from inside Jellyfin. Also shows short notices on TV apps, never during playback.'
    guid        = '886b4511-633d-49d9-867a-25f4c45b9275'
    name        = 'jellyfin-helpdesk'
    overview    = 'Private chat between users and administrators.'
    owner       = 'exp018'
    targetAbi   = '12.0.0.0'
    timestamp   = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.0000000Z')
    version     = $version
    status      = 'Active'
    autoUpdate  = $false
    imagePath   = 'icon.jpg'
    assemblies  = @('Jellyfin.Plugin.Helpdesk.dll')
} | ConvertTo-Json
# Senza BOM: Jellyfin lo legge come JSON puro.
[IO.File]::WriteAllText("$out\meta.json", $meta, (New-Object Text.UTF8Encoding $false))

Compress-Archive -Path "$out\*" -DestinationPath "$out.zip" -Force
Write-Host "Pronto: $out"
