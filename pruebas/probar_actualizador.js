// Corre probar_actualizador.ps1 junto con las demás pruebas (npm run check). El actualizador es solo de Windows.
const path = require('path');
const { spawnSync } = require('child_process');

if (process.platform !== 'win32') {
  console.log('Se saltea: el actualizador es solo de Windows');
  process.exit(0);
}
const ps1 = path.join(__dirname, 'probar_actualizador.ps1');
const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1], { stdio: 'inherit' });
process.exit(r.status ?? 1);
