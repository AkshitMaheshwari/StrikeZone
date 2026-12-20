import {defineConfig} from '@playwright/test'
process.env.BASE ||= 'http://127.0.0.1:5174'
export default defineConfig({testDir:'tests',testMatch:'**/*.spec.ts',timeout:60000,workers:1,use:{baseURL:process.env.BASE||'http://127.0.0.1:5173',channel:'chrome',launchOptions:{args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']},viewport:{width:1366,height:768}}})
