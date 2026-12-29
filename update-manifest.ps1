# Aggiunge a manifest.json (il catalogo letto da Jellyfin) la versione appena compilata in dist.
param(
    [string]$BaseUrl = 'https://github.com/exp018/jellyfin-helpdesk/releases/download',
    [string]$Manifest = "$PSScriptRoot/manifest.json"
)
$ErrorActionPreference = 'Stop'
$version = ([xml](Get-Content "$PSScriptRoot/Jellyfin.Plugin.Helpdesk/Jellyfin.Plugin.Helpdesk.csproj")).Project.PropertyGroup.Version
$name = "jellyfin-helpdesk_$version"
$meta = Get-Content "$PSScriptRoot/dist/$name/meta.json" -Raw | ConvertFrom-Json

$old = @()
if (Test-Path $Manifest) {
    $old = @((Get-Content $Manifest -Raw | ConvertFrom-Json)[0].versions | Where-Object { $_ -and $_.version -ne $version })
}

$entry = [ordered]@{
    version   = $version
    changelog = $meta.changelog
    targetAbi = $meta.targetAbi
    sourceUrl = "$BaseUrl/v$version/$name.zip"
    checksum  = (Get-FileHash "$PSScriptRoot/dist/$name.zip" -Algorithm MD5).Hash.ToLower()
    timestamp = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
}
$plugin = [ordered]@{
    guid        = $meta.guid
    name        = $meta.name
    overview    = $meta.overview
    description = $meta.description
    owner       = $meta.owner
    category    = $meta.category
    imageUrl    = 'https://raw.githubusercontent.com/exp018/jellyfin-helpdesk/main/icon.jpg'
    versions    = @($entry) + $old
}
$json = ConvertTo-Json -InputObject @($plugin) -Depth 5
[IO.File]::WriteAllText($Manifest, $json + "`n", (New-Object Text.UTF8Encoding $false))
Write-Host "Aggiornato: $Manifest"
