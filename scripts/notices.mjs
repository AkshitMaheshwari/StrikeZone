import {readFileSync,writeFileSync} from 'node:fs'
const packages=['react','react-dom','scheduler','zustand','three','lucide-react','ws','@fontsource/barlow','@fontsource/barlow-condensed','@fontsource/teko']
const all=packages.map(name=>name+'\n'+readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
writeFileSync('public/notices.txt',all)
