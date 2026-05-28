$url = "http://localhost:1420/"

try {
  $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
  if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
    Write-Host "Vite dev server already running on $url"
    exit 0
  }
} catch {
}

Write-Host "Starting Vite dev server on $url"
npm.cmd run dev
