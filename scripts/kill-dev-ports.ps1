# 結束佔用 3000 / 3001 的行程（本機 Next 殘留）
$ports = 3000, 3001
foreach ($port in $ports) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    $pid = $c.OwningProcess
    Write-Host "Stopping PID $pid (port $port)..."
    Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
  }
}
Write-Host "Done. Ports 3000 / 3001 should be free."