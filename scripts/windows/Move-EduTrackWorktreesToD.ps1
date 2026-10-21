# Run locally on Windows. Copy ALL registered worktrees, verify contents,
# reconnect ONLY the copies, verify Git identities/status, then remove C: copies.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Source,
    [string]$Destination = 'D:\Projects\edutrack-lms',
    [switch]$Resume
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-NormalPath {
    param([string]$Value)
    return [System.IO.Path]::GetFullPath($Value).TrimEnd('\')
}
function Test-IsInside {
    param([string]$Child, [string]$Parent)
    return $Child.StartsWith($Parent.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)
}
function ConvertTo-NativeArgument {
    param([string]$Value)
    if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') { return $Value }
    $escaped = [regex]::Replace($Value, '(\\*)"', '$1$1\"')
    $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
    return '"' + $escaped + '"'
}
function Invoke-ProjectGit {
    param([string]$Root, [string[]]$GitArguments, [switch]$AllowMissing)
    $commandArguments = @('-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false',
                          '-c', 'core.quotePath=true', '-C', $Root) + $GitArguments
    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = $script:GitExecutable
    $start.Arguments = (($commandArguments | ForEach-Object { ConvertTo-NativeArgument $_ }) -join ' ')
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $start.StandardErrorEncoding = [System.Text.Encoding]::UTF8
    $start.EnvironmentVariables['GIT_OPTIONAL_LOCKS'] = '0'
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $start
    try {
        $null = $process.Start()
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        $process.WaitForExit()
        $resultText = $stdout.GetAwaiter().GetResult()
        $errorText = $stderr.GetAwaiter().GetResult()
        if ($process.ExitCode -ne 0) {
            if ($AllowMissing -and $process.ExitCode -eq 1) { return '' }
            throw "Git failed in $Root (code $($process.ExitCode)): $errorText"
        }
        return $resultText.TrimEnd([char[]]"`r`n")
    } finally { $process.Dispose() }
}
function Get-ContentInventory {
    param([string]$Root)
    $pending = New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push($Root)
    while ($pending.Count -gt 0) {
        foreach ($entry in [System.IO.Directory]::EnumerateFileSystemEntries($pending.Pop())) {
            $item = Get-Item -LiteralPath $entry -Force
            if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw "Link/junction/cloud placeholder found: $entry. Migration stopped; preserve all copies."
            }
            if ($item.PSIsContainer) { $pending.Push($item.FullName) }
            else {
                [PSCustomObject]@{
                    RelativePath = $item.FullName.Substring($Root.Length).TrimStart('\')
                    Length = $item.Length
                    Modified = $item.LastWriteTimeUtc.Ticks
                    Hash = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash
                }
            }
        }
    }
}
function Assert-Inventory {
    param([object[]]$Expected, [string]$Root, [hashtable]$AllowedChanges = @{}, [switch]$CheckTime)
    $actual = @(Get-ContentInventory -Root $Root)
    if ($actual.Count -ne $Expected.Count) { throw "File count changed in $Root. Migration stopped; preserve all copies." }
    $lookup = @{}
    foreach ($item in $actual) { $lookup[$item.RelativePath] = $item }
    foreach ($item in $Expected) {
        if (-not $lookup.ContainsKey($item.RelativePath)) { throw "Missing file in $Root : $($item.RelativePath)" }
        $candidate = $lookup[$item.RelativePath]
        if ($AllowedChanges.ContainsKey($item.RelativePath)) { continue }
        if ($candidate.Length -ne $item.Length -or $candidate.Hash -cne $item.Hash) {
            throw "Content changed in $Root : $($item.RelativePath). Migration stopped; preserve all copies."
        }
        if ($CheckTime -and $candidate.Modified -ne $item.Modified) {
            throw "Source was modified while migrating: $Root. No source deletion performed."
        }
    }
}
function Assert-PlainDirectory {
    param([string]$Root)
    $item = Get-Item -LiteralPath $Root -Force
    if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw "Expected a real directory, not a link/junction: $Root"
    }
}
function Assert-NewDestination {
    param([string]$Root)
    if ([IO.Path]::GetPathRoot($Root) -ine 'D:\') { throw 'All destinations must be on D:.' }
    if (Test-Path -LiteralPath $Root) {
        if (-not $Resume) { throw "Destination already exists; use -Resume to verify an interrupted copy: $Root" }
        Assert-PlainDirectory -Root $Root
    } elseif ($Resume) { throw "A resume destination is missing: $Root. Preserve all existing copies." }
    $ancestor = Split-Path -Path $Root -Parent
    while (-not [string]::IsNullOrEmpty($ancestor)) {
        if (Test-Path -LiteralPath $ancestor) { Assert-PlainDirectory -Root $ancestor }
        $next = Split-Path -Path $ancestor -Parent
        if ($next -eq $ancestor) { break }
        $ancestor = $next
    }
}
function Write-ExistingGitLink {
    param([string]$Path, [string]$Text)
    $item = Get-Item -LiteralPath $Path -Force
    if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw "Expected an existing ordinary Git link file: $Path"
    }
    $attributes = $item.Attributes
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $bytes = $utf8.GetBytes($Text)
    try {
        if (($attributes -band [IO.FileAttributes]::ReadOnly) -ne 0) {
            $writable = [IO.FileAttributes]([int]$attributes -band (-bnot [int][IO.FileAttributes]::ReadOnly))
            [IO.File]::SetAttributes($Path, $writable)
        }
        # FileMode.Create (used by WriteAllText) fails on existing hidden files
        # on Windows. Open the existing file without replacing it or its ACL.
        $stream = [IO.File]::Open($Path, [IO.FileMode]::Open, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try {
            $stream.Write($bytes, 0, $bytes.Length)
            $stream.SetLength($bytes.Length)
            $stream.Flush()
        } finally { $stream.Dispose() }
    } finally { [IO.File]::SetAttributes($Path, $attributes) }
}

foreach ($variable in @('GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE',
                         'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES')) {
    if (-not [string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($variable))) {
        throw "Git override $variable is set. Use a clean PowerShell session; no source deletion performed."
    }
}
$gitCommand = Get-Command git.exe -ErrorAction Stop
$script:GitExecutable = $gitCommand.Source
if (-not (Get-Command robocopy.exe -ErrorAction SilentlyContinue)) { throw 'Windows robocopy.exe is required.' }
$sourceRoot = Get-NormalPath -Value (Get-Item -LiteralPath $Source -Force).FullName
$destinationRoot = Get-NormalPath -Value $Destination
Assert-PlainDirectory -Root $sourceRoot
if ([IO.Path]::GetPathRoot($sourceRoot) -ine 'C:\') { throw 'The main project must be on C:.' }
if (-not (Test-Path -LiteralPath 'D:\' -PathType Container)) { throw 'Drive D: is not available.' }
$originalGit = Join-Path $sourceRoot '.git'
Assert-PlainDirectory -Root $originalGit
foreach ($file in @('backend\package.json', 'frontend\package.json')) {
    if (-not (Test-Path -LiteralPath (Join-Path $sourceRoot $file))) { throw "Wrong project root: missing $file" }
}
$alternates = Join-Path $originalGit 'objects\info\alternates'
if ((Test-Path -LiteralPath $alternates) -and -not [string]::IsNullOrWhiteSpace([IO.File]::ReadAllText($alternates))) {
    throw 'This repository borrows Git objects from another location. Preserve that dependency before moving.'
}
$gitVersion = Invoke-ProjectGit -Root $sourceRoot -GitArguments @('--version')
if ($gitVersion -notmatch '(\d+)\.(\d+)' -or [version]($Matches[1] + '.' + $Matches[2]) -lt [version]'2.30') {
    throw 'Git 2.30 or later is required for worktree repair.'
}

$listing = Invoke-ProjectGit -Root $sourceRoot -GitArguments @('worktree', 'list', '--porcelain')
$records = New-Object 'System.Collections.Generic.List[object]'
$record = $null
foreach ($line in ($listing -split "`r?`n")) {
    if ($line.StartsWith('worktree ')) {
        if ($null -ne $record) { $records.Add($record) }
        $record = [PSCustomObject]@{ Source = (Get-NormalPath $line.Substring(9)); Destination = ''; Head = ''; Branch = ''; Status = ''; AdminRelative = ''; Inventory = @(); AllowedChanges = @{} }
    } elseif ($null -ne $record -and $line.StartsWith('HEAD ')) { $record.Head = $line.Substring(5) }
    elseif ($null -ne $record -and $line.StartsWith('branch ')) { $record.Branch = $line.Substring(7) }
    elseif ($line -eq 'bare') { throw 'A bare repository entry is not supported by this project migration.' }
}
if ($null -ne $record) { $records.Add($record) }
$main = @($records | Where-Object { $_.Source -ieq $sourceRoot })
if ($main.Count -ne 1) { throw 'The source is not the registered main worktree.' }
$main = $main[0]
$destinationParent = Split-Path -Path $destinationRoot -Parent
foreach ($entry in $records) {
    Assert-PlainDirectory -Root $entry.Source
    if ([IO.Path]::GetPathRoot($entry.Source) -ine 'C:\') { throw "A registered worktree is outside C:. Review its location first: $($entry.Source)" }
    if ($entry.Source -ieq $sourceRoot) { $entry.Destination = $destinationRoot }
    else { $entry.Destination = Join-Path $destinationParent (Split-Path -Path $entry.Source -Leaf) }
    Assert-NewDestination -Root $entry.Destination
    $top = Get-NormalPath (Invoke-ProjectGit -Root $entry.Source -GitArguments @('rev-parse', '--show-toplevel'))
    if ($top -ine $entry.Source) { throw "Worktree root mismatch: $($entry.Source)" }
    $common = Invoke-ProjectGit -Root $entry.Source -GitArguments @('rev-parse', '--git-common-dir')
    if (-not [IO.Path]::IsPathRooted($common)) { $common = Join-Path $entry.Source $common }
    if ((Get-NormalPath $common) -ine (Get-NormalPath $originalGit)) { throw 'A worktree uses unexpected external Git metadata.' }
    $coreWorktree = Invoke-ProjectGit -Root $entry.Source -GitArguments @('config', '--get', 'core.worktree') -AllowMissing
    if (-not [string]::IsNullOrWhiteSpace($coreWorktree)) { throw 'Custom core.worktree detected. Review its relocation before moving.' }
    if ($entry.Source -ine $sourceRoot) {
        $admin = Get-NormalPath (Invoke-ProjectGit -Root $entry.Source -GitArguments @('rev-parse', '--absolute-git-dir'))
        if ((Split-Path -Path $admin -Parent) -ine (Join-Path $originalGit 'worktrees')) { throw 'Linked worktree metadata is outside the expected worktrees directory.' }
        $entry.AdminRelative = $admin.Substring($sourceRoot.Length).TrimStart('\')
        foreach ($name in @('gitdir', 'commondir')) { $main.AllowedChanges[(Join-Path $entry.AdminRelative $name)] = $true }
        $entry.AllowedChanges['.git'] = $true
    }
    $actualHead = Invoke-ProjectGit -Root $entry.Source -GitArguments @('rev-parse', '--verify', 'HEAD^{commit}')
    if ($entry.Head -cne $actualHead) { throw 'HEAD changed during worktree discovery.' }
    $entry.Status = Invoke-ProjectGit -Root $entry.Source -GitArguments @('status', '--porcelain=v1', '--untracked-files=all')
}
for ($left = 0; $left -lt $records.Count; $left++) {
    for ($right = $left + 1; $right -lt $records.Count; $right++) {
        $a = $records[$left]; $b = $records[$right]
        if ($a.Destination -ieq $b.Destination -or (Test-IsInside $a.Destination $b.Destination) -or (Test-IsInside $b.Destination $a.Destination)) { throw 'Destination paths overlap.' }
        if ((Test-IsInside $a.Source $b.Source) -or (Test-IsInside $b.Source $a.Source)) { throw 'Nested worktrees require a custom relocation plan; source is unchanged.' }
    }
}

Write-Host 'Migrating ALL registered worktrees. Close VS Code and stop their backend/frontend processes.'
foreach ($entry in $records) { Write-Host ("  {0} -> {1}" -f $entry.Source, $entry.Destination) }
$totalBytes = [int64]0
foreach ($entry in $records) {
    Write-Host "Hashing source files, including .env and ignored files: $($entry.Source)"
    $entry.Inventory = @(Get-ContentInventory -Root $entry.Source)
    if ($entry.Inventory.Count -eq 0) { throw 'A source directory is empty.' }
    $totalBytes += [int64](($entry.Inventory | Measure-Object -Property Length -Sum).Sum)
}
$copyLog = $null
if (-not $Resume) {
    if ([double](Get-PSDrive -Name D).Free -lt ([double]$totalBytes + 100MB)) { throw 'Not enough free space on D: for all worktrees.' }
    $copyLog = Join-Path ([IO.Path]::GetTempPath()) ('edutrack-worktrees-' + [guid]::NewGuid().ToString('N') + '.log')
} else { Write-Host 'Resuming: verifying existing D: copies before repairing Git links.' }
foreach ($entry in $records) {
    if (-not $Resume) {
        New-Item -ItemType Directory -Path $entry.Destination -Force | Out-Null
        & robocopy.exe $entry.Source $entry.Destination /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /NP /NFL /NDL "/LOG+:$copyLog"
        if ($LASTEXITCODE -ge 8) { throw "Copy failed. ALL originals are still on C:. Log: $copyLog" }
    }
    Write-Host "Verifying copied files: $($entry.Destination)"
    Assert-Inventory -Expected $entry.Inventory -Root $entry.Source -CheckTime
    if ($Resume) { Assert-Inventory -Expected $entry.Inventory -Root $entry.Destination -AllowedChanges $entry.AllowedChanges }
    else { Assert-Inventory -Expected $entry.Inventory -Root $entry.Destination }
}

# Both ends of every Git connection are rewritten ONLY inside the verified D: copies.
# This prevents Git repair from following a copied pointer back into the C: originals.
foreach ($entry in $records) {
    if ($entry.Source -ieq $sourceRoot) { continue }
    $newAdmin = Join-Path $destinationRoot $entry.AdminRelative
    $linkedGitFile = Join-Path $entry.Destination '.git'
    Write-ExistingGitLink -Path $linkedGitFile -Text ('gitdir: ' + $newAdmin.Replace('\', '/') + "`n")
    Write-ExistingGitLink -Path (Join-Path $newAdmin 'gitdir') -Text ($linkedGitFile.Replace('\', '/') + "`n")
    Write-ExistingGitLink -Path (Join-Path $newAdmin 'commondir') -Text "../..`n"
}
$repairArguments = @('worktree', 'repair') + @($records | Where-Object { $_.Source -ine $sourceRoot } | ForEach-Object { $_.Destination })
$null = Invoke-ProjectGit -Root $destinationRoot -GitArguments $repairArguments

foreach ($entry in $records) {
    $head = Invoke-ProjectGit -Root $entry.Destination -GitArguments @('rev-parse', '--verify', 'HEAD^{commit}')
    $branch = Invoke-ProjectGit -Root $entry.Destination -GitArguments @('symbolic-ref', '-q', 'HEAD') -AllowMissing
    $status = Invoke-ProjectGit -Root $entry.Destination -GitArguments @('status', '--porcelain=v1', '--untracked-files=all')
    if ($head -cne $entry.Head -or $branch -cne $entry.Branch -or $status -cne $entry.Status) { throw 'Git HEAD, branch/detached state or local changes do not match. ALL originals are still on C:.' }
    $common = Invoke-ProjectGit -Root $entry.Destination -GitArguments @('rev-parse', '--git-common-dir')
    if (-not [IO.Path]::IsPathRooted($common)) { $common = Join-Path $entry.Destination $common }
    if ((Get-NormalPath $common) -ine (Join-Path $destinationRoot '.git')) { throw 'A copied worktree still points outside the new repository. ALL originals are still on C:.' }
    Assert-Inventory -Expected $entry.Inventory -Root $entry.Destination -AllowedChanges $entry.AllowedChanges
    Assert-Inventory -Expected $entry.Inventory -Root $entry.Source -CheckTime
}
$newListing = Invoke-ProjectGit -Root $destinationRoot -GitArguments @('worktree', 'list', '--porcelain')
$listed = @($newListing -split "`r?`n" | Where-Object { $_.StartsWith('worktree ') } | ForEach-Object { Get-NormalPath $_.Substring(9) })
if ($listed.Count -ne $records.Count) { throw 'The copied repository does not list every worktree. ALL originals are still on C:.' }
foreach ($entry in $records) { if ($listed -inotcontains $entry.Destination) { throw 'Unexpected worktree registration after repair. ALL originals are still on C:.' } }

Write-Host 'All file hashes, Git links, commits, branches and local changes verified on D:.'
Write-Host 'Removing C: worktree copies, then the original main project.'
$cleanup = @($records | Where-Object { $_.Source -ine $sourceRoot }) + @($main)
foreach ($entry in $cleanup) {
    # Recheck immediately before deleting this source, including any files newly
    # written since the earlier checks. A change here stops further cleanup.
    try {
        Assert-Inventory -Expected $entry.Inventory -Root $entry.Source -CheckTime
        Remove-Item -LiteralPath $entry.Source -Recurse -Force
    }
    catch { throw "Validation/cleanup stopped at $($entry.Source). Preserve all remaining C: folders and all D: copies. Close programs using these folders. Details: $($_.Exception.Message)" }
}
foreach ($entry in $records) {
    if ((Invoke-ProjectGit -Root $entry.Destination -GitArguments @('rev-parse', '--verify', 'HEAD^{commit}')) -cne $entry.Head) { throw 'Post-cleanup Git verification failed. Preserve all D: copies and the migration log.' }
}
Write-Host 'Move complete. All registered worktrees are now on D:.'
Write-Host $newListing
Write-Host ("Approximately {0:N2} GB of file contents moved off C:." -f ($totalBytes / 1GB))
Write-Host "Open the main project: $destinationRoot"
if ($null -ne $copyLog) { Write-Host "Copy log: $copyLog" }
