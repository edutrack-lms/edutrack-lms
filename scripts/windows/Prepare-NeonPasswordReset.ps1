#requires -Version 5.1
# Run on the user's Windows PC. Prepares private files; does NOT connect to Neon.
[CmdletBinding()]
param([string]$OutputRoot = 'D:\Private\EduTrack-Neon')
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function New-RuntimePassword {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
}
function Get-RuntimeUrl {
    param([string]$BaseUrl, [string]$Password)
    if ($Password -cnotmatch '^[a-f0-9]{64}$') { throw 'Expected a new 64-character random hex password.' }
    if ($BaseUrl -match '[<>\r\n]' -or $BaseUrl -match '^\s*\[') {
        throw 'Copy the real, single-line PostgreSQL URL from Neon, without brackets or placeholder text.'
    }
    try { $uri = New-Object System.Uri($BaseUrl.Trim(), [UriKind]::Absolute) }
    catch { throw 'Invalid connection URL. Use the Connection string option in Neon; no credentials are printed.' }
    if ($uri.Scheme -notin @('postgres', 'postgresql') -or
        -not $uri.DnsSafeHost.EndsWith('.neon.tech', [StringComparison]::OrdinalIgnoreCase) -or $uri.Fragment) {
        throw 'Expected a PostgreSQL URL for a *.neon.tech endpoint, with no URL fragment.'
    }
    $database = [Uri]::UnescapeDataString($uri.AbsolutePath.TrimStart('/'))
    if ($database -cne 'edutrack_integration') { throw 'The URL must select database edutrack_integration.' }
    $seen = @{}
    $query = $uri.Query.TrimStart('?')
    foreach ($part in ($query -split '&')) {
        if (-not $part) { continue }
        $pair = $part -split '=', 2
        $key = [Uri]::UnescapeDataString($pair[0]).ToLowerInvariant()
        $value = if ($pair.Count -eq 2) { [Uri]::UnescapeDataString($pair[1]) } else { '' }
        if ($seen.ContainsKey($key)) { throw 'Duplicate connection parameters detected. Copy the standard Neon URL.' }
        if ($key -in @('user', 'username', 'password', 'host', 'hostaddr', 'port', 'dbname', 'database', 'connectionstring')) {
            throw 'Authentication/location overrides in URL parameters are not supported. Copy the standard Neon URL.'
        }
        $seen[$key] = $value
    }
    if ($seen.ContainsKey('sslmode') -and $seen['sslmode'] -notin @('require', 'verify-ca', 'verify-full')) {
        throw 'TLS is required. Copy the Neon URL with sslmode=require or certificate verification enabled.'
    }
    if ($seen.ContainsKey('channel_binding') -and $seen['channel_binding'] -ne 'require') {
        throw 'Use the standard Neon URL with channel_binding=require.'
    }
    $parts = New-Object 'System.Collections.Generic.List[string]'
    if ($query) { $parts.Add($query) }
    if (-not $seen.ContainsKey('sslmode')) { $parts.Add('sslmode=require') }
    if (-not $seen.ContainsKey('channel_binding')) { $parts.Add('channel_binding=require') }
    $port = if ($uri.Port -gt 0) { ':' + $uri.Port } else { '' }
    return ('postgresql://edutrack_backend_an:' + $Password + '@' + $uri.DnsSafeHost + $port +
        '/edutrack_integration?' + ($parts -join '&'))
}
function Get-PasswordResetSql {
    param([string]$Password)
    if ($Password -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid generated password.' }
    return @"
-- PRIVATE: execute only on project edutrack-lms-integration / production.
-- This file changes only the password of edutrack_backend_an.
-- Run session termination separately after this statement succeeds.
DO `$rotation`$
BEGIN
  IF current_database() <> 'edutrack_integration' THEN
    RAISE EXCEPTION 'Wrong database: select edutrack_integration';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edutrack_backend_an'
      AND rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
      AND NOT rolreplication AND NOT rolbypassrls) THEN
    RAISE EXCEPTION 'Expected the existing non-admin LOGIN role; stop and check its provisioning';
  END IF;
  ALTER ROLE edutrack_backend_an PASSWORD '$Password';
END
`$rotation`$;
"@
}
function Get-RuntimeSessionResetSql {
    return @'
-- Run separately, after password reset succeeds and An/Tai have stopped their backends.
-- Only sessions authenticated as this runtime role are targeted.
SELECT pg_terminate_backend(pid) AS terminated
FROM pg_stat_activity
WHERE usename = 'edutrack_backend_an' AND pid <> pg_backend_pid();
'@
}
function Assert-NoLinkedAncestors {
    param([string]$Path)
    $current = [IO.Path]::GetFullPath($Path)
    while (-not [string]::IsNullOrEmpty($current)) {
        if (Test-Path -LiteralPath $current) {
            $item = Get-Item -LiteralPath $current -Force
            if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw 'The private output location must use ordinary directories, not links or junctions.'
            }
        }
        $next = Split-Path -Path $current -Parent
        if ($next -eq $current) { break }
        $current = $next
    }
}
function Protect-PrivateDirectory {
    param([string]$Path)
    $user = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $system = New-Object Security.Principal.SecurityIdentifier('S-1-5-18')
    $acl = New-Object Security.AccessControl.DirectorySecurity
    $acl.SetAccessRuleProtection($true, $false)
    $acl.SetOwner($user)
    $inheritance = [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'
    foreach ($sid in @($user, $system)) {
        $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid,
            [Security.AccessControl.FileSystemRights]::FullControl, $inheritance,
            [Security.AccessControl.PropagationFlags]::None, [Security.AccessControl.AccessControlType]::Allow)
        $acl.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $Path -AclObject $acl
    $actual = Get-Acl -LiteralPath $Path
    if (-not $actual.AreAccessRulesProtected) { throw 'Private folder permissions could not be protected; no credentials written.' }
    foreach ($rule in $actual.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        if ($rule.IdentityReference.Value -notin @($user.Value, $system.Value)) {
            throw 'Unexpected access rule in private folder; no credentials written.'
        }
    }
}
function Write-NewPrivateFile {
    param([string]$Path, [string]$Text)
    $bytes = (New-Object Text.UTF8Encoding($false)).GetBytes($Text)
    $stream = [IO.File]::Open($Path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
}

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Run this helper on your Windows PC.' }
Assert-NoLinkedAncestors -Path $OutputRoot
Write-Host 'Copy the existing Connection string from the correct Neon project / production branch.'
Write-Host 'Paste it at the hidden prompt below. It is used only to retain the endpoint/database/TLS options.'
$secure = Read-Host 'Existing Neon PostgreSQL URL (hidden input)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $baseUrl = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer); $secure.Dispose() }
$password = New-RuntimePassword
$runtimeUrl = Get-RuntimeUrl -BaseUrl $baseUrl -Password $password
$baseUrl = $null
$folder = Join-Path $OutputRoot ('rotation-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $folder -ErrorAction Stop | Out-Null
Protect-PrivateDirectory -Path $folder
Write-NewPrivateFile -Path (Join-Path $folder '01-reset-password-PRIVATE.sql') -Text (Get-PasswordResetSql -Password $password)
Write-NewPrivateFile -Path (Join-Path $folder '02-end-old-runtime-sessions.sql') -Text (Get-RuntimeSessionResetSql)
Write-NewPrivateFile -Path (Join-Path $folder '03-DATABASE_URL-PRIVATE.txt') -Text ($runtimeUrl + "`r`n")
Write-NewPrivateFile -Path (Join-Path $folder '04-next-steps.txt') -Text @'
PREPARED ONLY: this helper has NOT changed any password on Neon.
1. Ask An/Tai to pause their local backends. Keep the owner account for administration.
2. In Neon SQL Editor, select the correct project, production branch and edutrack_integration database, using owner.
3. Open 01-reset-password-PRIVATE.sql locally and execute its contents in that SQL Editor.
4. After it succeeds, execute 02-end-old-runtime-sessions.sql separately. If permission is denied, ask the Neon project admin to terminate these runtime sessions.
5. Only then copy 03-DATABASE_URL-PRIVATE.txt directly into DATABASE_URL in the correct Environment settings, or use the team's agreed secure secret-sharing tool. Do not send the URL in any chat, issue, Git or screenshot.
6. An/Tai update DATABASE_URL in their own runtime/backend configuration through that secure channel, remove obsolete shell overrides, then start a fresh runtime/backend.
7. Verify database, role, db:check and /health through the updated backend configuration in a fresh runtime. Follow the team's plan for application acceptance; record results without the URL/password.
8. Remove exposed messages where possible; an already disclosed password still requires this reset.
Do not execute these SQL files against another branch/database or repeat them with an older prepared password.
'@
$password = $null
$runtimeUrl = $null
Write-Host 'Private files prepared. Neon password has NOT been changed by this helper.'
Write-Host "Private folder: $folder"
Write-Host 'Follow 04-next-steps.txt. Do not upload the private SQL/URL files or post them in the group.'
