import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'e2e',timeout:120000,expect:{timeout:15000},
 use:{baseURL:'http://127.0.0.1:5173',viewport:{width:1600,height:960}},
 webServer:{command:'npm run dev',url:'http://127.0.0.1:5173',reuseExistingServer:true}
})
