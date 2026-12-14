import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
const server = {host:"127.0.0.1",port:5173,strictPort:true,proxy:{"/api":"http://127.0.0.1:8000"}}
export default defineConfig({plugins:[react()],server,preview:{...server,port:4173}})
