import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
declare const process: {env: Record<string, string | undefined>}
const server = {host:"127.0.0.1",port:5173,strictPort:true,proxy:{"/api":process.env.VITE_BACKEND_URL || "http://127.0.0.1:8000"}}
export default defineConfig({plugins:[react()],server,preview:{...server,port:4173}})
