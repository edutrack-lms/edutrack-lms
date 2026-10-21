# Run on the user's Windows computer, not in the Codex cloud shell.
# Copies and verifies every ordinary file before deleting the source project.
# No repository resets, reinstallations or environment-file changes are made.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Source,

    [string]$Destination = 'D:\Projects\edutrack-lms'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-ProjectInventory {
    param([string]$Root)
    $pending = New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push($Root)
    while ($pending.Count -gt 0) {
        $directory = $pending.Pop()
        foreach ($entry in [System.IO.Directory]::EnumerateFileSystemEntries($directory)) {
            $item = Get-Item -LiteralPath $entry -Force
            if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw "Link/junction/cloud placeholder found: $entry. Source is unchanged; inspect this link before moving."
            }
            if ($item.PSIsContainer) {
                $pending.Push($item.FullName)
            } else {
                [PSCustomObject]@{
                    RelativePath = $item.FullName.Substring($Root.Length).TrimStart('\')
                    Length = $item.Length
                    Modified = $item.LastWriteTimeUtc.Ticks
                }
            }
        }
    }
}

$sourceItem = Get-Item -LiteralPath $Source -Force
if (-not $sourceItem.PSIsContainer) { throw 'Source must be a project directory.' }
if (($sourceItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
    throw 'Source is a link/junction. Resolve its real location before moving.'
}
$sourceRoot = $sourceItem.FullName.TrimEnd('\')
$destinationRoot = [System.IO.Path]::GetFullPath($Destination).TrimEnd('\')
if ([System.IO.Path]::GetPathRoot($sourceRoot) -ine 'C:\') {
    throw 'This script only moves a project from C: to D:.'
}
if ([System.IO.Path]::GetPathRoot($destinationRoot) -ine 'D:\') {
    throw 'Destination must be on D:.'
}
if (-not (Test-Path -LiteralPath 'D:\' -PathType Container)) {
    throw 'Drive D: is not available.'
}
foreach ($required in @('.git', 'backend\package.json', 'frontend\package.json')) {
    if (-not (Test-Path -LiteralPath (Join-Path $sourceRoot $required))) {
        throw "Not the expected EduTrack project root: missing $required."
    }
}
if (-not (Test-Path -LiteralPath (Join-Path $sourceRoot '.git') -PathType Container)) {
    throw 'Linked Git worktree detected. Preserve its external Git metadata before moving; source is unchanged.'
}
if (Test-Path -LiteralPath (Join-Path $sourceRoot '.git\worktrees')) {
    throw 'Other worktrees depend on this repository. Reconcile their paths before moving; source is unchanged.'
}
if (Test-Path -LiteralPath $destinationRoot) {
    throw "Destination already exists: $destinationRoot. Nothing will be overwritten."
}
$ancestor = Split-Path -Path $destinationRoot -Parent
while (-not [string]::IsNullOrEmpty($ancestor)) {
    if (Test-Path -LiteralPath $ancestor) {
        $parentItem = Get-Item -LiteralPath $ancestor -Force
        if (($parentItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "Destination parent is a link/junction: $ancestor. Source is unchanged."
        }
    }
    $nextAncestor = Split-Path -Path $ancestor -Parent
    if ($nextAncestor -eq $ancestor) { break }
    $ancestor = $nextAncestor
}
if (-not (Get-Command robocopy.exe -ErrorAction SilentlyContinue)) {
    throw 'Windows robocopy.exe is required.'
}

Write-Host 'Close VS Code and stop this project''s frontend/backend before proceeding.'
Write-Host "Scanning all files, including hidden and ignored files: $sourceRoot"
$before = @(Get-ProjectInventory -Root $sourceRoot)
if ($before.Count -eq 0) { throw 'Source is empty.' }
$totalBytes = [int64](($before | Measure-Object -Property Length -Sum).Sum)
$destinationDrive = Get-PSDrive -Name D
if ([double]$destinationDrive.Free -lt ([double]$totalBytes + 100MB)) {
    throw 'D: does not have enough free space for the complete project.'
}

Write-Host ("Project: {0} files, {1:N2} GB." -f $before.Count, ($totalBytes / 1GB))
New-Item -ItemType Directory -Path $destinationRoot -Force | Out-Null
$copyLog = Join-Path ([System.IO.Path]::GetTempPath()) ('edutrack-move-' + [guid]::NewGuid().ToString('N') + '.log')
& robocopy.exe $sourceRoot $destinationRoot /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /NP /NFL /NDL "/LOG:$copyLog"
$copyExitCode = $LASTEXITCODE
if ($copyExitCode -ge 8) {
    throw "Copy failed (robocopy code $copyExitCode). Source kept intact. Log: $copyLog"
}

$after = @(Get-ProjectInventory -Root $sourceRoot)
$copied = @(Get-ProjectInventory -Root $destinationRoot)
if ($before.Count -ne $after.Count -or $before.Count -ne $copied.Count) {
    throw 'File counts changed or copy is incomplete. Source kept intact.'
}
$sourceIndex = @{}
foreach ($item in $after) { $sourceIndex[$item.RelativePath] = $item }
$destinationIndex = @{}
foreach ($item in $copied) { $destinationIndex[$item.RelativePath] = $item }
$position = 0
foreach ($item in $before) {
    $position++
    Write-Progress -Activity 'Verifying every file before removing C: copy' -Status "$position / $($before.Count)" -PercentComplete ($position * 100 / $before.Count)
    if (-not $sourceIndex.ContainsKey($item.RelativePath) -or -not $destinationIndex.ContainsKey($item.RelativePath)) {
        throw 'A file appeared/disappeared during the move. Source kept intact.'
    }
    $current = $sourceIndex[$item.RelativePath]
    $target = $destinationIndex[$item.RelativePath]
    if ($current.Length -ne $item.Length -or $current.Modified -ne $item.Modified -or $target.Length -ne $item.Length) {
        throw "File changed during copy: $($item.RelativePath). Source kept intact."
    }
    $sourceHash = (Get-FileHash -LiteralPath (Join-Path $sourceRoot $item.RelativePath) -Algorithm SHA256).Hash
    $destinationHash = (Get-FileHash -LiteralPath (Join-Path $destinationRoot $item.RelativePath) -Algorithm SHA256).Hash
    if ($sourceHash -cne $destinationHash) {
        throw "Content verification failed: $($item.RelativePath). Source kept intact."
    }
}
Write-Progress -Activity 'Verifying every file before removing C: copy' -Completed

# Verify the source inventory is still stable immediately before cleanup.
$final = @(Get-ProjectInventory -Root $sourceRoot)
if ($final.Count -ne $before.Count) { throw 'Source changed during verification. Source kept intact.' }
foreach ($item in $final) {
    if (-not $sourceIndex.ContainsKey($item.RelativePath)) { throw 'Source changed during verification. Source kept intact.' }
    $previous = $sourceIndex[$item.RelativePath]
    if ($item.Length -ne $previous.Length -or $item.Modified -ne $previous.Modified) {
        throw 'Source changed during verification. Source kept intact.'
    }
}

Write-Host 'All file contents verified. Removing the original C: project to release space.'
try {
    Remove-Item -LiteralPath $sourceRoot -Recurse -Force
} catch {
    throw "The complete verified project is on D:, but cleanup on C: could not finish. Close programs using the old folder. Do not delete the D: copy. Details: $($_.Exception.Message)"
}
Write-Host "Move complete: $destinationRoot"
Write-Host ("Approximately {0:N2} GB of source file contents moved off C:." -f ($totalBytes / 1GB))
Write-Host "Open this folder in VS Code: $destinationRoot"
Write-Host "Copy log: $copyLog"
