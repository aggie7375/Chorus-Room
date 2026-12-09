import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const work=join(root,'.engine');
const rev='30f0e9377bfe58ef5c90a3efe5e08bbfd3eb04ef';
const archive=join(root,'.chimera.tar.gz');
const run=(cmd,args,cwd=root)=>execFileSync(cmd,args,{cwd,stdio:'inherit'});
if(!existsSync(archive))run('curl',['-fLsS','--retry','3','-o',archive,'https://codeload.github.com/jamesondh/chimera-vocal-synth/tar.gz/'+rev]);
if(createHash('sha256').update(readFileSync(archive)).digest('hex')!=='60290da9d97e086121675125b1eb35dbde61fcccb99aa2e4271b3ecd4e8a11f9')throw Error('Pinned engine archive checksum mismatch. Remove .chimera.tar.gz and retry.');
mkdirSync(work,{recursive:true});
for(const folder of ['src','public'])rmSync(join(work,folder),{recursive:true,force:true});
run('tar',['-xzf',archive,'--strip-components=1','-C',work]);
for(const name of ['src','public','index.html'])cpSync(join(root,name),join(work,name),{recursive:true});
cpSync(join(root,'src/DuetPage.tsx'),join(work,'src/ui/components/DuetPage.tsx'));
cpSync(join(root,'src/transport.ts'),join(work,'src/show/transport.ts'));
for(const name of ['src/DuetPage.tsx','src/transport.ts','public/install.sh','public/plugin'])rmSync(join(work,name),{recursive:true,force:true});
cpSync(join(root,'vendor/chimera.wasm'),join(work,'src/wasm/chimera.wasm'));
if(process.argv[2]==='dev')run(join(root,'node_modules/.bin/vite'),['--host','127.0.0.1'],work);
else{
 run(join(root,'node_modules/.bin/tsc'),['--noEmit'],work);
 run(join(root,'node_modules/.bin/vite'),['build','--outDir','../dist','--emptyOutDir','--sourcemap','false'],work);
}
