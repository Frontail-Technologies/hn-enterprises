# Excel as the oracle for the client-billing tests: for each scenario, opens the client's workbook
# (never saved), applies the scenario's cell edits, recalculates everything and reads the asked ranges.
# Input JSON: { "file": "...xlsx", "scenarios": [ { "name": "...", "edits": [ { "sheet": "...", "cell": "A1", "value": 1 } ] } ],
#               "reads": [ { "sheet": "...", "range": "A1:B2" } ] }
# Output JSON: { "<scenario>": { "<sheet>!<range>": [[...], ...] } }
param([string]$InputPath, [string]$OutputPath)
$ErrorActionPreference = "Stop"
$spec = Get-Content -Raw -Encoding UTF8 $InputPath | ConvertFrom-Json
$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.AskToUpdateLinks = $false
$result = @{}
function Find-Sheet($wb, $name) {
  $want = ($name -replace '\s', '').ToUpper()
  foreach ($ws in $wb.Worksheets) { if ((($ws.Name) -replace '\s', '').ToUpper() -eq $want) { return $ws } }
  throw "No sheet $name"
}
try {
  foreach ($sc in $spec.scenarios) {
    $wb = $xl.Workbooks.Open($spec.file, 0, $false)
    try {
      foreach ($e in $sc.edits) {
        $ws = Find-Sheet $wb $e.sheet
        if ($null -ne $e.formula) { $ws.Range($e.cell).Formula = $e.formula } else {
          $v = $e.value
          if ($v -is [string]) { $ws.Range($e.cell).Value2 = [string]$v } else { $ws.Range($e.cell).Value2 = [double]$v }
        }
      }
      $xl.CalculateFull()
      $out = @{}
      foreach ($r in $spec.reads) {
        $ws = Find-Sheet $wb $r.sheet
        $rng = $ws.Range($r.range)
        $v = $rng.Value2
        $rows = New-Object System.Collections.ArrayList
        if ($rng.Count -eq 1) { [void]$rows.Add(@(, $v)) }
        else {
          for ($i = 1; $i -le $rng.Rows.Count; $i++) {
            $line = New-Object System.Collections.ArrayList
            for ($j = 1; $j -le $rng.Columns.Count; $j++) { [void]$line.Add($v.GetValue($i, $j)) }
            [void]$rows.Add($line.ToArray())
          }
        }
        $out["$($r.sheet)!$($r.range)"] = $rows
      }
      $result[$sc.name] = $out
    } finally { $wb.Close($false) }
  }
} finally { $xl.Quit(); [System.Runtime.Interopservices.Marshal]::ReleaseComObject($xl) | Out-Null }
$result | ConvertTo-Json -Depth 8 -Compress | Set-Content -Encoding UTF8 $OutputPath
