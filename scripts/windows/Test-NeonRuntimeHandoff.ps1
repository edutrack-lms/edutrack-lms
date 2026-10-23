#requires -Version 5.1
# Local comparisons only. Never connects to Neon, executes SQL or writes files.
[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$RotationFolder)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script:CheckStage = 'START'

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
    if ([string]::IsNullOrWhiteSpace($Text)) { throw 'E_EMPTY_URL' }
    $normalized = $Text.Trim()
    $normalized = [regex]::Replace($normalized, '(?i)^DATABASE_URL\s*=\s*', '').Trim()
    if ($normalized.Length -ge 2 -and
        (($normalized[0] -eq [char]39 -and $normalized[$normalized.Length - 1] -eq [char]39) -or
         ($normalized[0] -eq [char]34 -and $normalized[$normalized.Length - 1] -eq [char]34))) {
        $normalized = $normalized.Substring(1, $normalized.Length - 2).Trim()
    }
    if ([string]::IsNullOrWhiteSpace($normalized)) { throw 'E_EMPTY_URL' }
    if ($normalized -match '[\r\n]') { throw 'E_MULTILINE_URL' }
    if ($normalized -match '[<>]' -or $normalized.StartsWith('[')) { throw 'E_URL_PLACEHOLDER' }
    if ($normalized -match '(?i)^psql(?:\s|$)') { throw 'E_COMMAND_NOT_URL' }
    $uri = $null
    if (-not [Uri]::TryCreate($normalized, [UriKind]::Absolute, [ref]$uri)) { throw 'E_URL_FORMAT' }
    if ($uri.Scheme -notin @('postgres', 'postgresql')) { throw 'E_URL_SCHEME' }
    if (-not $uri.DnsSafeHost.EndsWith('.neon.tech', [StringComparison]::OrdinalIgnoreCase)) { throw 'E_URL_HOST' }
    if ($uri.Fragment) { throw 'E_URL_FRAGMENT' }
    if ([string]::IsNullOrEmpty($uri.UserInfo)) { throw 'E_URL_CREDENTIALS' }
    $identity = $uri.UserInfo -split ':', 2
    if ($identity.Count -ne 2 -or -not $identity[0] -or -not $identity[1]) {
        throw 'E_URL_CREDENTIALS'
    }
    $password = [Uri]::UnescapeDataString($identity[1])
    if ($password -match '^(?:\*+|\u2022+|\[.*\]|YOUR_PASSWORD)$') {
        throw 'E_MASKED_PASSWORD'
    }
    $query = @{}
    foreach ($part in ($uri.Query.TrimStart('?') -split '&')) {
        if (-not $part) { continue }
        $pair = $part -split '=', 2
        $key = [Uri]::UnescapeDataString($pair[0]).ToLowerInvariant()
        if ($query.ContainsKey($key) -or
            $key -in @('user', 'username', 'password', 'host', 'hostaddr', 'port', 'dbname', 'database', 'connectionstring')) {
            throw 'E_URL_QUERY'
        }
        $query[$key] = if ($pair.Count -eq 2) { [Uri]::UnescapeDataString($pair[1]) } else { '' }
    }
    $database = [Uri]::UnescapeDataString($uri.AbsolutePath.TrimStart('/'))
    if (-not $database -or $database.Contains('/')) { throw 'E_URL_DATABASE' }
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
        $script:CheckStage = 'FILE03_URL'
        $prepared = Get-NeonUrlParts -Text $PreparedUrl
        $script:CheckStage = 'SENT_URL'
        $sent = Get-NeonUrlParts -Text $SentUrl
        $hasOld = -not [string]::IsNullOrWhiteSpace($OldUrl)
        if ($hasOld) {
            $script:CheckStage = 'OLD_URL'
            $old = Get-NeonUrlParts -Text $OldUrl
        }
        $script:CheckStage = 'COMPARE'
        $matches = [regex]::Matches($SqlText, "(?im)^\s*ALTER\s+ROLE\s+edutrack_backend_an\s+PASSWORD\s+'([a-f0-9]{64})'\s*;\s*$")
        $expected = $prepared.Role -ceq 'edutrack_backend_an' -and $prepared.Database -ceq 'edutrack_integration'
        $tls = $prepared.Parameters.ContainsKey('sslmode') -and
            $prepared.Parameters['sslmode'] -in @('require', 'verify-ca', 'verify-full') -and
            $prepared.Parameters.ContainsKey('channel_binding') -and $prepared.Parameters['channel_binding'] -ceq 'require'
        $sqlMatch = $matches.Count -eq 1 -and
            [string]::Equals($matches[0].Groups[1].Value, $prepared.Password, [StringComparison]::Ordinal)
        $sentMatch = Test-SameNeonUrl -Left $sent -Right $prepared
        $localFiles = [bool]($expected -and $tls -and $sqlMatch -and $sentMatch)
        $comparison = [ordered]@{
            OLD_URL_PROVIDED = [bool]$hasOld
            FILE03_EXPECTED_ROLE_DB = [bool]$expected
            FILE03_TLS_OK = [bool]$tls
            SQL01_PASSWORD_MATCHES_FILE03 = [bool]$sqlMatch
            SENT_URL_MATCHES_FILE03 = [bool]$sentMatch
            SENT_PASSWORD_MATCHES_FILE03 = [string]::Equals($sent.Password, $prepared.Password, [StringComparison]::Ordinal)
            LOCAL_FILES_CONSISTENT = $localFiles
        }
        if ($hasOld) {
            $oldExpected = $old.Role -ceq 'edutrack_backend_an' -and $old.Database -ceq 'edutrack_integration'
            $preparedOld = [string]::Equals($prepared.Password, $old.Password, [StringComparison]::Ordinal)
            $comparison['OLD_URL_EXPECTED_ROLE_DB'] = [bool]$oldExpected
            $comparison['SENT_PASSWORD_MATCHES_OLD'] = [string]::Equals($sent.Password, $old.Password, [StringComparison]::Ordinal)
            $comparison['FILE03_PASSWORD_MATCHES_OLD'] = [bool]$preparedOld
            $comparison['SENT_URL_MATCHES_OLD'] = [bool](Test-SameNeonUrl -Left $sent -Right $old)
            $comparison['LOCAL_HANDOFF_CONSISTENT'] = [bool]($localFiles -and $oldExpected -and -not $preparedOld)
        } else {
            foreach ($key in @('OLD_URL_EXPECTED_ROLE_DB', 'SENT_PASSWORD_MATCHES_OLD',
                'FILE03_PASSWORD_MATCHES_OLD', 'SENT_URL_MATCHES_OLD', 'LOCAL_HANDOFF_CONSISTENT')) {
                $comparison[$key] = 'NOT_CHECKED'
            }
        }
        return $comparison
    } finally {
        $prepared = $sent = $old = $matches = $null
    }
}

$sqlText = $preparedUrl = $sentUrl = $oldUrl = $result = $null
Write-Host 'CHECK_VERSION=3'
Write-Host ('POWERSHELL_VERSION=' + $PSVersionTable.PSVersion.ToString())
try {
    $script:CheckStage = 'PRIVATE_FILES'
    $sqlPath = Join-Path $RotationFolder '01-reset-password-PRIVATE.sql'
    $urlPath = Join-Path $RotationFolder '03-DATABASE_URL-PRIVATE.txt'
    foreach ($file in @($sqlPath, $urlPath)) {
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw 'E_FILE_MISSING' }
        if ((Get-Item -LiteralPath $file).Length -gt 65536) { throw 'E_FILE_SIZE' }
    }
    $sqlText = [IO.File]::ReadAllText($sqlPath)
    $preparedUrl = [IO.File]::ReadAllText($urlPath).Trim()
    Write-Host 'Local comparison only. No network, SQL execution, file writes or clipboard changes.'
    Write-Host 'Paste URLs at hidden prompts. Do not put a URL in the command line.'
    Write-Host 'If the old URL is unavailable, press Enter at prompt 2. Old-password comparisons will be NOT_CHECKED.'
    $script:CheckStage = 'FILE03_URL'
    $null = Get-NeonUrlParts -Text $preparedUrl
    $script:CheckStage = 'READ_SENT_URL'
    $sentUrl = Read-HiddenUrl -Prompt '1. URL JUST SENT to An (hidden input)'
    $script:CheckStage = 'SENT_URL'
    $null = Get-NeonUrlParts -Text $sentUrl
    $script:CheckStage = 'READ_OLD_URL'
    $oldUrl = Read-HiddenUrl -Prompt '2. OLD runtime URL BEFORE this rotation; Enter to skip if unavailable (hidden input)'
    if (-not [string]::IsNullOrWhiteSpace($oldUrl)) {
        $script:CheckStage = 'OLD_URL'
        $null = Get-NeonUrlParts -Text $oldUrl
    }
    $result = Get-LocalHandoffComparison -SqlText $sqlText -PreparedUrl $preparedUrl -SentUrl $sentUrl -OldUrl $oldUrl
    $script:CheckStage = 'REPORT'
    foreach ($key in $result.Keys) { Write-Host ($key + '=' + $result[$key]) }
    Write-Host 'SERVER_PASSWORD_STATE=NOT_CHECKED. File consistency does not prove a password reset happened.'
} catch {
    $allowed = @('E_EMPTY_URL', 'E_MULTILINE_URL', 'E_URL_PLACEHOLDER', 'E_COMMAND_NOT_URL',
        'E_URL_FORMAT', 'E_URL_SCHEME', 'E_URL_HOST', 'E_URL_FRAGMENT', 'E_URL_CREDENTIALS',
        'E_MASKED_PASSWORD', 'E_URL_QUERY', 'E_URL_DATABASE', 'E_FILE_MISSING', 'E_FILE_SIZE')
    $reason = if ($_.Exception.Message -in $allowed) { $_.Exception.Message } else { 'E_RUNTIME' }
    Write-Host ('CHECK_STAGE=' + $script:CheckStage)
    Write-Host ('CHECK_REASON=' + $reason)
    Write-Host ('CHECK_ERROR_KIND=' + $_.Exception.GetType().Name)
    Write-Host ('CHECK_SCRIPT_LINE=' + $_.InvocationInfo.ScriptLineNumber)
    Write-Host 'CHECK_FAILED: only safe diagnostic codes are shown; URL/password and raw exception text are not printed.'
    exit 1
} finally {
    $sqlText = $preparedUrl = $sentUrl = $oldUrl = $result = $null
}
