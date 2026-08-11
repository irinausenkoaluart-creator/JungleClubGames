$ErrorActionPreference = "Stop"

$projectRoot = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd("\")
$nodeDir = Join-Path $projectRoot ".tools\node-v24.18.1-win-x64"
$nodeExe = Join-Path $nodeDir "node.exe"
$npmCmd = Join-Path $nodeDir "npm.cmd"
$vinextCli = Join-Path $projectRoot "node_modules\vinext\dist\cli.js"
$logFile = Join-Path $projectRoot "START_GAME.log"

function Stop-WithError {
    param([string]$Message, [int]$ExitCode = 1)

    Write-Host ""
    Write-Host "ERROR: $Message" -ForegroundColor Red
    Add-Content -LiteralPath $logFile -Value "ERROR: $Message"
    exit $ExitCode
}

function Get-PortListener {
    param([int]$Port)

    return Get-NetTCPConnection `
        -LocalPort $Port `
        -State Listen `
        -ErrorAction SilentlyContinue |
        Select-Object -First 1
}

function Get-ProcessAncestry {
    param([int]$ProcessId)

    $result = @()
    $seen = @{}
    $currentId = $ProcessId

    for ($depth = 0; $depth -lt 12 -and $currentId -gt 0; $depth++) {
        if ($seen.ContainsKey($currentId)) {
            break
        }
        $seen[$currentId] = $true

        $process = Get-CimInstance `
            Win32_Process `
            -Filter "ProcessId=$currentId" `
            -ErrorAction SilentlyContinue

        if (-not $process) {
            break
        }

        $result += $process
        $currentId = [int]$process.ParentProcessId
    }

    return $result
}

function Test-JungleServerAncestry {
    param([array]$Ancestry)

    if (-not $Ancestry -or $Ancestry.Count -eq 0) {
        return $false
    }

    $allCommands = ($Ancestry |
        ForEach-Object { [string]$_.CommandLine }) -join " "

    $belongsToProject =
        $allCommands.IndexOf(
            $projectRoot,
            [StringComparison]::OrdinalIgnoreCase
        ) -ge 0

    $isGameServer =
        $allCommands -match "(?i)(vinext|vite|wrangler|workerd)"

    return $belongsToProject -and $isGameServer
}

function Write-PortOwner {
    param(
        [int]$Port,
        $Listener,
        [array]$Ancestry
    )

    $owner = $Ancestry | Select-Object -First 1
    if ($owner) {
        $command = [string]$owner.CommandLine
        if ([string]::IsNullOrWhiteSpace($command)) {
            $command = "(command line unavailable)"
        }
        Write-Host "Port $Port is occupied by $($owner.Name) (PID $($Listener.OwningProcess))."
        Write-Host "Command: $command"
        Add-Content -LiteralPath $logFile -Value @(
            "Port $Port owner: $($owner.Name) (PID $($Listener.OwningProcess))"
            "Command: $command"
        )
    }
    else {
        Write-Host "Port $Port is occupied by PID $($Listener.OwningProcess)."
        Add-Content -LiteralPath $logFile -Value `
            "Port $Port owner PID: $($Listener.OwningProcess)"
    }
}

function Clear-StaleJungleServer {
    param([int]$Port)

    $releaseDeadline = (Get-Date).AddSeconds(12)

    while ((Get-Date) -lt $releaseDeadline) {
        $listener = Get-PortListener -Port $Port
        if (-not $listener) {
            return $true
        }

        $ancestry = @(Get-ProcessAncestry -ProcessId $listener.OwningProcess)
        Write-PortOwner -Port $Port -Listener $listener -Ancestry $ancestry

        if (-not (Test-JungleServerAncestry -Ancestry $ancestry)) {
            Write-Host "This is not a JungleClubGames server. It will not be stopped." `
                -ForegroundColor Yellow
            return $false
        }

        Write-Host "The listener belongs to a stale JungleClubGames server."

        # Stop only Node/Workerd members of the verified project server ancestry.
        # The listener is first, followed by its parents, so children stop first.
        $targets = @($ancestry | Where-Object {
            $_.Name -match "(?i)^(node|workerd)\.exe$"
        })

        if ($targets.Count -eq 0) {
            Write-Host "No safe Node/Workerd target was found. Leaving it untouched." `
                -ForegroundColor Yellow
            return $false
        }

        foreach ($target in $targets) {
            try {
                Write-Host "Stopping stale Jungle Club process $($target.Name) PID $($target.ProcessId)..."
                Stop-Process -Id $target.ProcessId -Force -ErrorAction Stop
            }
            catch {
                Write-Host "Could not stop PID $($target.ProcessId): $($_.Exception.Message)" `
                    -ForegroundColor Yellow
            }
        }

        # Do not assume Stop-Process immediately releases the listening socket.
        for ($check = 0; $check -lt 20; $check++) {
            Start-Sleep -Milliseconds 250
            if (-not (Get-PortListener -Port $Port)) {
                Write-Host "Port $Port is now free." -ForegroundColor Green
                Add-Content -LiteralPath $logFile -Value "Port $Port released."
                return $true
            }
        }
    }

    return -not [bool](Get-PortListener -Port $Port)
}

if (-not (Test-Path -LiteralPath $nodeExe -PathType Leaf)) {
    Stop-WithError "Project-local Node.js was not found at: $nodeExe"
}

if (-not (Test-Path -LiteralPath $npmCmd -PathType Leaf)) {
    Stop-WithError "Project-local npm was not found at: $npmCmd"
}

if (-not (Test-Path -LiteralPath $vinextCli -PathType Leaf)) {
    Stop-WithError "The Vinext server command was not found at: $vinextCli"
}

$env:Path = "$nodeDir;$env:Path"
Set-Location -LiteralPath $projectRoot

Set-Content -LiteralPath $logFile -Encoding UTF8 -Value @(
    "Jungle Club Phonics Games startup log"
    "Started: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    "Project: $projectRoot"
    ""
)

Write-Host ""
Write-Host "=================================================="
Write-Host "      JUNGLE CLUB PHONICS GAMES"
Write-Host "=================================================="
Write-Host ""
Write-Host "Checking local server ports..."

$selectedPort = $null
for ($candidatePort = 3000; $candidatePort -le 3099; $candidatePort++) {
    $listener = Get-PortListener -Port $candidatePort

    if (-not $listener) {
        $selectedPort = $candidatePort
        break
    }

    $wasReleased = Clear-StaleJungleServer -Port $candidatePort
    if ($wasReleased -and -not (Get-PortListener -Port $candidatePort)) {
        $selectedPort = $candidatePort
        break
    }

    Write-Host "Leaving port $candidatePort untouched and trying the next port." `
        -ForegroundColor Yellow
    Add-Content -LiteralPath $logFile -Value `
        "Port $candidatePort remained occupied; trying the next port."
}

if ($null -eq $selectedPort) {
    Stop-WithError "No free local port was found between 3000 and 3099." 30
}

$gameUrl = "http://localhost:$selectedPort/"
$arguments = @(
    $vinextCli
    "dev"
    "--hostname"
    "127.0.0.1"
    "--port"
    [string]$selectedPort
)

Write-Host ""
Write-Host "Selected port: $selectedPort" -ForegroundColor Green
Write-Host "Starting the Windows game server at $gameUrl"
Write-Host ""
Write-Host "Keep this window open while you play."
Write-Host "Press Ctrl+C when you want to stop the server."
Write-Host "Full output is also saved to START_GAME.log."
Write-Host ""

Add-Content -LiteralPath $logFile -Value @(
    "Selected URL: $gameUrl"
    "Node: $nodeExe"
    "Command: node `"$vinextCli`" dev --hostname 127.0.0.1 --port $selectedPort"
    ""
)

# This bounded background job opens the browser only after HTTP 200.
$browserWaiter = Start-Job -ScriptBlock {
    param($Url)

    $deadline = (Get-Date).AddSeconds(90)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest `
                -Uri $Url `
                -UseBasicParsing `
                -TimeoutSec 2

            if ($response.StatusCode -eq 200) {
                Start-Process $Url
                return
            }
        }
        catch {
            # The server is still starting; retry until the bounded deadline.
        }
        Start-Sleep -Milliseconds 500
    }
} -ArgumentList $gameUrl

$serverExitCode = 1
$savedErrorActionPreference = $ErrorActionPreference
try {
    # Windows PowerShell 5 converts redirected native stderr into PowerShell
    # error records. With the script-wide Stop preference, one Vinext warning
    # would otherwise terminate this launcher at the Node invocation line.
    $ErrorActionPreference = "Continue"
    & $nodeExe @arguments 2>&1 | ForEach-Object {
        $line = $_.ToString()
        Write-Host $line
        Add-Content -LiteralPath $logFile -Encoding UTF8 -Value $line
    }
    if ($null -ne $LASTEXITCODE) {
        $serverExitCode = [int]$LASTEXITCODE
    }
}
finally {
    $ErrorActionPreference = $savedErrorActionPreference
    if ($browserWaiter.State -eq "Running") {
        Stop-Job -Job $browserWaiter -ErrorAction SilentlyContinue
    }
    Remove-Job -Job $browserWaiter -Force -ErrorAction SilentlyContinue
}

if ($serverExitCode -ne 0) {
    Stop-WithError `
        "The game server failed or stopped with exit code $serverExitCode. See START_GAME.log." `
        $serverExitCode
}

exit 0
