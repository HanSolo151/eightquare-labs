$ErrorActionPreference = "Continue"
$failures = [System.Collections.Generic.List[string]]::new()

function Invoke-Step([string]$Label, [scriptblock]$Command) {
  Write-Host "`n=== $Label ===" -ForegroundColor Cyan
  & $Command
  if ($LASTEXITCODE -ne 0) { $failures.Add($Label); Write-Host "FAIL ($LASTEXITCODE)" -ForegroundColor Red }
  else { Write-Host "PASS" -ForegroundColor Green }
}

Invoke-Step "Cheap signals" { npm run test:cheap-signals }
Invoke-Step "Phase 3 resolver" { npx tsx scripts/test-phase3.ts }
Invoke-Step "What Changed" { npm run test:what-changed }
Invoke-Step "Spar schedule" { npm run test:spar-schedule }
Invoke-Step "Skill map" { npm run test:skillmap }
Invoke-Step "Billing gates and webhook transitions" { npm run test:billing-gate }
Invoke-Step "Stripe webhook state transitions" { npm run test:billing-webhook }
Invoke-Step "Weekly digest and unsubscribe" { npm run test:weekly-digest }
Invoke-Step "Export ply alignment (controlled public account)" { npm run test:ply-alignment }
Invoke-Step "Critical resolver tiers (controlled linked account)" { npm run test:resolver-tiers }
Invoke-Step "Diagnosis quality report" { npm run report:diagnosis-quality }
Invoke-Step "Desktop browser smoke" { npm run test:verification-e2e -- e2e/skillmap.spec.ts }
Invoke-Step "Mobile WebKit smoke" { npm run test:verification-mobile -- e2e/pwa-offline.spec.ts e2e/mobile-touch.spec.ts e2e/ios-png.spec.ts e2e/skillmap.spec.ts }
Invoke-Step "TypeScript" { npx tsc --noEmit }
Invoke-Step "Lint" { npm run lint }
Invoke-Step "Production build" { npm run build }

Write-Host "`n=== Verification summary ===" -ForegroundColor Cyan
if ($failures.Count -eq 0) { Write-Host "All commands passed (Playwright cases can report skipped when optional E2E inputs are absent)." -ForegroundColor Green; exit 0 }
Write-Host ($failures -join "`n") -ForegroundColor Red
exit 1
