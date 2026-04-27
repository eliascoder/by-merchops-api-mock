$BaseUrl = if ($env:BASE_URL) { $env:BASE_URL.TrimEnd('/') } else { "http://localhost:8089" }

function Get-ErrorResponseDetails {
  param(
    [Parameter(Mandatory = $true)]
    [System.Exception]$Exception
  )

  $details = [ordered]@{
    StatusCode = 0
    Body = ""
  }

  if (-not ($Exception.PSObject.Properties.Name -contains 'Response') -or -not $Exception.Response) {
    return [pscustomobject]$details
  }

  $response = $Exception.Response

  if ($response -is [System.Net.HttpWebResponse]) {
    $details.StatusCode = [int]$response.StatusCode
    $stream = $response.GetResponseStream()
    if ($stream) {
      $reader = New-Object System.IO.StreamReader($stream)
      try {
        $details.Body = $reader.ReadToEnd()
      } finally {
        $reader.Dispose()
        $stream.Dispose()
      }
    }
    return [pscustomobject]$details
  }

  if ($response -is [System.Net.Http.HttpResponseMessage]) {
    $details.StatusCode = [int]$response.StatusCode
    if ($response.Content) {
      $details.Body = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    }
    return [pscustomobject]$details
  }

  return [pscustomobject]$details
}

function Invoke-MockCall {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Title,
    [Parameter(Mandatory = $true)]
    [string]$Uri,
    [string]$Method = "GET",
    [hashtable]$Headers = @{},
    [string]$Body,
    [string]$ContentType
  )

  Write-Host ""
  Write-Host "== $Title =="

  $params = @{
    Uri = $Uri
    Method = $Method
    Headers = $Headers
    UseBasicParsing = $true
    ErrorAction = "Stop"
  }

  if ($PSBoundParameters.ContainsKey('Body')) {
    $params.Body = $Body
  }

  if ($PSBoundParameters.ContainsKey('ContentType')) {
    $params.ContentType = $ContentType
  }

  try {
    $response = Invoke-WebRequest @params
    Write-Host ("HTTP {0}" -f [int]$response.StatusCode)
    if ($response.Content) {
      Write-Host $response.Content
    }
    return
  } catch {
    $errorDetails = Get-ErrorResponseDetails -Exception $_.Exception
    Write-Host ("HTTP {0}" -f $errorDetails.StatusCode)
    if ($errorDetails.Body) {
      Write-Host $errorDetails.Body
    } else {
      throw
    }
    return
  }
}

Invoke-MockCall `
  -Title "GET /mms/accounting/entries/changes sin lastSync (400)" `
  -Uri "$BaseUrl/mms/accounting/entries/changes" `
  -Headers @{
    "X-country" = "SV"
    "X-B3-TraceId" = "trace-001"
    "X-B3-SpanId" = "span-001"
  }

Invoke-MockCall `
  -Title "GET /mms/accounting/entries/changes con lastSync (200)" `
  -Uri "$BaseUrl/mms/accounting/entries/changes?lastSync=2026-01-10T00:00:00Z" `
  -Headers @{
    "X-country" = "SV"
    "X-B3-TraceId" = "trace-002"
    "X-B3-SpanId" = "span-002"
  }

Invoke-MockCall `
  -Title "GET /mms/products/changes con lastSync (200)" `
  -Uri "$BaseUrl/mms/products/changes?lastSync=7604" `
  -Headers @{
    "X-country" = "SV"
    "X-B3-TraceId" = "trace-002b"
    "X-B3-SpanId" = "span-002b"
  }

Invoke-MockCall `
  -Title "POST /mms/annual-purchase-budgets valido (201)" `
  -Uri "$BaseUrl/mms/annual-purchase-budgets" `
  -Method "POST" `
  -ContentType "application/json" `
  -Headers @{
    "X-country" = "SV"
    "X-B3-TraceId" = "trace-003"
    "X-B3-SpanId" = "span-003"
  } `
  -Body '{
    "purchaseBudgetNumber": "APB-2026-0001",
    "fiscalYear": 2026,
    "organizationNumbers": ["100"],
    "statusCode": "DRAFT",
    "currencyCode": "USD"
  }'

Invoke-MockCall `
  -Title "POST /mms/annual-purchase-budgets invalido (400)" `
  -Uri "$BaseUrl/mms/annual-purchase-budgets" `
  -Method "POST" `
  -ContentType "application/json" `
  -Body '{}'

Invoke-MockCall `
  -Title "PUT /mms/annual-purchase-budgets/{purchaseBudgetNumber} valido (200)" `
  -Uri "$BaseUrl/mms/annual-purchase-budgets/APB-2026-0001" `
  -Method "PUT" `
  -ContentType "application/json" `
  -Headers @{
    "X-country" = "GT"
    "X-B3-TraceId" = "trace-004"
    "X-B3-SpanId" = "span-004"
  } `
  -Body '{
    "fiscalYear": 2026,
    "organizationNumbers": ["100"],
    "statusCode": "APPROVED",
    "currencyCode": "USD"
  }'

Invoke-MockCall `
  -Title "GET /mms/catalogs/countries/SV (200)" `
  -Uri "$BaseUrl/mms/catalogs/countries/SV" `
  -Headers @{ "X-country" = "SV" }

Invoke-MockCall `
  -Title "GET /mms/catalogs/countries/XX (404)" `
  -Uri "$BaseUrl/mms/catalogs/countries/XX" `
  -Headers @{ "X-country" = "SV" }
