#requires -Version 5.1
# Local comparisons only. Never connects to Neon, executes SQL or writes files.
[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$RotationFolder)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Read-HiddenUrl {
    param([string]$Prompt)
    $secure = Read-Host $Prompt -AsSecureString
    $pointer = [IntPtr]::Zero
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } finally {
        if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
        $secure.Dispose()
    }
}

function Get-NeonUrlParts {
    param([string]$Text)
    if ([string]::IsNullOrWhiteSpace($Text) -or $Text -match '[<>\r\n]') {
        throw 'Invalid URL input.'
    }
    try { $uri = New-Object System.Uri($Text.Trim(), [UriKind]::Absolute) }
    catch { throw 'Invalid URL input.' }
    if ($uri.Scheme -notin @('postgres', 'postgresql') -or
        -not $uri.DnsSafeHost.EndsWith('.neon.tech', [StringComparison]::OrdinalIgnoreCase) -or
        $uri.Fragment -or [string]::IsNullOrEmpty($uri.UserInfo)) {
        throw 'Expected a standard Neon PostgreSQL URL.'
    }
    $identity = $uri.UserInfo -split ':', 2
    if ($identity.Count -ne 2 -or -not $identity[0] -or -not $identity[1]) {
        throw 'Expected URL credentials.'
    }
    $password = [Uri]::UnescapeDataString($identity[1])
    if ($password -match '^(?:\*+|\u2022+|\[.*\]|YOUR_PASSWORD)$') {
        throw 'Paste the real complete URL, not a masked placeholder.'
    }
    $query = @{}
    foreach ($part in ($uri.Query.TrimStart('?') -split '&')) {
        if (-not $part) { continue }
        $pair = $part -split '=', 2
        $key = [Uri]::UnescapeDataString($pair[0]).ToLowerInvariant()
        if ($query.ContainsKey($key) -or
            $key -in @('user', 'username', 'password', 'host', 'hostaddr', 'port', 'dbname', 'database', 'connectionstring')) {
            throw 'Unsupported duplicate or overriding URL parameter.'
        }
        $query[$key] = if ($pair.Count -eq 2) { [Uri]::UnescapeDataString($pair[1]) } else { '' }
    }
    $database = [Uri]::UnescapeDataString($uri.AbsolutePath.TrimStart('/'))
    if (-not $database -or $database.Contains('/')) { throw 'Expected a database name.' }
    return @{
        Server = $uri.DnsSafeHost.ToLowerInvariant()
        Port = if ($uri.Port -gt 0) { $uri.Port } else { 5432 }
        Role = [Uri]::UnescapeDataString($identity[0])
        Password = $password
        Database = $database
        Parameters = $query
    }
}

function Test-SameNeonUrl {
    param([hashtable]$Left, [hashtable]$Right)
    foreach ($key in @('Server', 'Port', 'Role', 'Password', 'Database')) {
        if (-not [string]::Equals([string]$Left[$key], [string]$Right[$key], [StringComparison]::Ordinal)) { return $false }
    }
    if ($Left.Parameters.Count -ne $Right.Parameters.Count) { return $false }
    foreach ($key in $Left.Parameters.Keys) {
        if (-not $Right.Parameters.ContainsKey($key) -or
            -not [string]::Equals($Left.Parameters[$key], $Right.Parameters[$key], [StringComparison]::Ordinal)) { return $false }
    }
    return $true
}

function Get-LocalHandoffComparison {
    param([string]$SqlText, [string]$PreparedUrl, [string]$SentUrl, [string]$OldUrl)
    $prepared = $sent = $old = $matches = $null
    try {
        $prepared = Get-NeonUrlParts -Text $PreparedUrl
        $sent = Get-NeonUrlParts -Text $SentUrl
        $old = Get-NeonUrlParts -Text $OldUrl
        $matches = [regex]::Matches($SqlText, "(?im)^\s*ALTER\s+ROLE\s+edutrack_backend_an\s+PASSWORD\s+'([a-f0-9]{64})'\s*;\s*$")
        $expected = $prepared.Role -ceq 'edutrack_backend_an' -and $prepared.Database -ceq 'edutrack_integration'
        $oldExpected = $old.Role -ceq 'edutrack_backend_an' -and $old.Database -ceq 'edutrack_integration'
        $tls = $prepared.Parameters.ContainsKey('sslmode') -and
            $prepared.Parameters['sslmode'] -in @('require', 'verify-ca', 'verify-full') -and
            $prepared.Parameters.ContainsKey('channel_binding') -and $prepared.Parameters['channel_binding'] -ceq 'require'
        $sqlMatch = $matches.Count -eq 1 -and
            [string]::Equals($matches[0].Groups[1].Value, $prepared.Password, [StringComparison]::Ordinal)
        $sentMatch = Test-SameNeonUrl -Left $sent -Right $prepared
        $preparedOld = [string]::Equals($prepared.Password, $old.Password, [StringComparison]::Ordinal)
        return [ordered]@{
            FILE03_EXPECTED_ROLE_DB = [bool]$expected
            OLD_URL_EXPECTED_ROLE_DB = [bool]$oldExpected
            FILE03_TLS_OK = [bool]$tls
            SQL01_PASSWORD_MATCHES_FILE03 = [bool]$sqlMatch
            SENT_URL_MATCHES_FILE03 = [bool]$sentMatch
            SENT_PASSWORD_MATCHES_FILE03 = [string]::Equals($sent.Password, $prepared.Password, [StringComparison]::Ordinal)
            SENT_PASSWORD_MATCHES_OLD = [string]::Equals($sent.Password, $old.Password, [StringComparison]::Ordinal)
            FILE03_PASSWORD_MATCHES_OLD = [bool]$preparedOld
            SENT_URL_MATCHES_OLD = [bool](Test-SameNeonUrl -Left $sent -Right $old)
            LOCAL_HANDOFF_CONSISTENT = [bool]($expected -and $oldExpected -and $tls -and $sqlMatch -and $sentMatch -and -not $preparedOld)
        }
    } finally {
        $prepared = $sent = $old = $matches = $null
    }
}

$sqlText = $preparedUrl = $sentUrl = $oldUrl = $result = $null
try {
    $sqlPath = Join-Path $RotationFolder '01-reset-password-PRIVATE.sql'
    $urlPath = Join-Path $RotationFolder '03-DATABASE_URL-PRIVATE.txt'
    foreach ($file in @($sqlPath, $urlPath)) {
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw 'Private file missing.' }
        if ((Get-Item -LiteralPath $file).Length -gt 65536) { throw 'Unexpected private file size.' }
    }
    $sqlText = [IO.File]::ReadAllText($sqlPath)
    $preparedUrl = [IO.File]::ReadAllText($urlPath).Trim()
    Write-Host 'Local comparison only. No network, SQL execution, file writes or clipboard changes.'
    Write-Host 'Paste URLs at hidden prompts. Do not put a URL in the command line.'
    $sentUrl = Read-HiddenUrl -Prompt '1. URL JUST SENT to An (hidden input)'
    $oldUrl = Read-HiddenUrl -Prompt '2. OLD runtime URL from BEFORE this rotation (hidden input)'
    $result = Get-LocalHandoffComparison -SqlText $sqlText -PreparedUrl $preparedUrl -SentUrl $sentUrl -OldUrl $oldUrl
    foreach ($key in $result.Keys) { Write-Host ($key + '=' + $result[$key]) }
    Write-Host 'SERVER_PASSWORD_STATE=NOT_CHECKED. File consistency does not prove a password reset happened.'
} catch {
    Write-Host 'CHECK_FAILED: check the private folder and paste complete single-line Neon URLs at the hidden prompts. No credentials or raw errors are printed.'
    exit 1
} finally {
    $sqlText = $preparedUrl = $sentUrl = $oldUrl = $result = $null
}
