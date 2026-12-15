import {defineConfig} from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
 ...base,
 testMatch:'throughput.spec.ts',
 webServer:[
  {command:String.raw`..\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir ../backend --port 8000`,
   env:{DATA_DIR:'.codex-tasks/e2e-throughput-'+Date.now()},url:'http://127.0.0.1:8000/api/v1/health'},
  {command:'npm run dev',url:'http://127.0.0.1:5173'}
 ]
})
