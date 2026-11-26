export type CodingCommand = { title: string; command: string; category: string; detail: string; sandbox: boolean }
export const CODING_COMMANDS: CodingCommand[] = [
 ['Run JavaScript','node main.js','Node','Execute main.js.',true],
 ['Check syntax','node --check main.js','Node','Validate JavaScript without executing it.',true],
 ['Run tests','node --test','Node','Run Node built-in tests in this workspace.',true],
 ['Run one test','node --test test/example.test.js','Node','Replace the path with your test file.',true],
 ['Node version','node --version','Node','Print the runner Node version.',true],
 ['List files','find . -type f','Files','List uploaded workspace files.',true],
 ['Working directory','pwd','Files','Show the isolated working directory.',true],
 ['Read entry file','cat main.js','Files','Display main.js.',true],
 ['First 40 lines','head -n 40 main.js','Files','Preview the beginning of a file.',true],
 ['Last 40 lines','tail -n 40 main.js','Files','Preview the end of a file.',true],
 ['Count lines','wc -l main.js','Files','Count lines in a file.',true],
 ['Find TODOs','grep -rn TODO .','Files','Search current files for TODO.',true],
 ['Find function definitions','grep -n function main.js','Files','Find matching lines.',true],
 ['Pretty-print JSON','node -e "console.log(JSON.stringify(JSON.parse(require(\'fs\').readFileSync(\'data.json\',\'utf8\')),null,2))"','Node','Requires data.json in the editor.',true],
 ['Environment isolation check','node -e "console.log(Boolean(process.env.DATABASE_URL))"','Node','Should print false; server secrets are not passed.',true],
 ['Package scripts','npm run','Project','List scripts in a local checkout with package.json.',false],
 ['Development server','npm run dev','Project','Run in your own project terminal; persistent servers are not supported here.',false],
 ['Production build','npm run build','Project','Compile your local checkout.',false],
 ['Lint project','npm run lint','Project','Requires an existing lint script.',false],
 ['Type check','npx tsc --noEmit','Project','Requires project TypeScript dependencies.',false],
 ['Dependency tree','npm ls --depth=0','Project','Inspect locally installed direct dependencies.',false],
 ['Security audit','npm audit','Project','Requires network access and a package lock.',false],
 ['Outdated dependencies','npm outdated','Project','Inspect available dependency versions; requires network.',false],
 ['Working tree','git status --short','Git','Inspect local checkout changes.',false],
 ['Unstaged changes','git diff','Git','Review changes before committing.',false],
 ['Change summary','git diff --stat','Git','Show changed file counts.',false],
 ['Staged changes','git diff --cached','Git','Review already staged changes.',false],
 ['Recent commits','git log --oneline -10','Git','Read the last ten commits.',false],
 ['Branches','git branch --show-current','Git','Show current branch.',false],
 ['Tracked files','git ls-files','Git','List tracked project files.',false],
 ['Check whitespace','git diff --check','Git','Detect whitespace errors in changes.',false],
 ['Prisma validation','npx prisma validate','Database','Validate schema locally without migrating data.',false],
 ['Prisma client','npx prisma generate','Database','Generate client after deliberate schema changes.',false],
 ['Migration status','npx prisma migrate status','Database','Inspect migration state; requires configured database.',false],
 ['Docker version','docker version','Tools','Inspect Docker on the host.',false],
 ['Running containers','docker ps','Tools','Inspect host containers.',false],
 ['Ollama models','ollama list','Models','List models installed on your server.',false],
 ['Ollama active models','ollama ps','Models','Inspect models currently loaded.',false],
 ['Gemma chat','ollama run gemma4:12b','Models','Requires downloaded weights and sufficient RAM.',false],
 ['Verify local images','node --env-file=.env --env-file=.env.local --experimental-strip-types scripts/verify-local-z-image.mjs','Models','Project root: generate a real image before activating local Z-Image.',false],
].map(([title,command,category,detail,sandbox])=>({title,command,category,detail,sandbox})) as CodingCommand[]

// Additional curated host commands; these never run automatically.
const HOST_COMMANDS: Array<[string,string,string,string]> = [
 ['Git history graph','git log --oneline --graph -20','Git','Inspect recent branch history.'],
 ['Changed filenames','git diff --name-only','Git','List changed paths.'],
 ['Last commit','git show --stat HEAD','Git','Inspect the most recent commit.'],
 ['Remote URLs','git remote -v','Git','Inspect configured remotes; do not share private URLs.'],
 ['Ignored files','git status --ignored --short','Git','Inspect ignored local files.'],
 ['Git configuration source','git config --show-origin --list','Git','Inspect configuration locally; output may contain private values.'],
 ['File history','git log --follow -- main.js','Git','Inspect history for an existing file.'],
 ['Search tracked TODOs','git grep -n TODO','Git','Search tracked source files.'],
 ['Repository root','git rev-parse --show-toplevel','Git','Print repository root.'],
 ['Repository size','git count-objects -vH','Git','Inspect Git object storage.'],
 ['npm version','npm --version','Project','Print npm version.'],
 ['Package metadata','npm pkg get name version scripts','Project','Read package metadata.'],
 ['Explain dependency','npm explain react','Project','Explain why React is installed.'],
 ['Package lock audit','npm audit --package-lock-only','Project','Inspect lockfile vulnerabilities; requires network.'],
 ['Production vulnerabilities','npm audit --omit=dev','Project','Inspect production dependencies.'],
 ['Check npm cache','npm cache verify','Project','Verify local cache integrity.'],
 ['npm configuration','npm config get registry','Project','Inspect configured package registry.'],
 ['Run project tests','npm test','Testing','Run configured test script.'],
 ['Run tests once','npx vitest run','Testing','Requires installed Vitest.'],
 ['Test coverage','npx vitest run --coverage','Testing','Requires Vitest coverage dependencies.'],
 ['Browser tests','npx playwright test','Testing','Requires configured Playwright.'],
 ['Browser test UI','npx playwright test --ui','Testing','Open local test UI.'],
 ['Test report','npx playwright show-report','Testing','Open generated browser report.'],
 ['TypeScript version','npx tsc --version','Testing','Inspect installed compiler.'],
 ['Lint one file','npx eslint src/components/coding-workspace.tsx','Testing','Check the coding workspace component.'],
 ['Prisma version','npx prisma version','Database','Inspect Prisma versions.'],
 ['Prisma formatting','npx prisma format','Database','Formats schema; review resulting changes.'],
 ['Database admin UI','npx prisma studio','Database','Open local database UI; edits affect real data.'],
 ['Docker images','docker images','Tools','List downloaded images.'],
 ['Docker disk usage','docker system df','Tools','Inspect container disk use.'],
 ['Docker resources','docker stats --no-stream','Tools','Inspect current container resource use.'],
 ['Compose services','docker compose ps','Tools','Inspect configured compose services.'],
 ['Compose logs','docker compose logs --tail=100','Tools','Inspect logs locally; may contain private values.'],
 ['Python version','python3 --version','Tools','Inspect Python installation.'],
 ['Python packages','python3 -m pip list','Tools','List active Python environment packages.'],
 ['Python dependency health','python3 -m pip check','Tools','Inspect dependency conflicts.'],
 ['Create virtual environment','python3 -m venv .venv','Tools','Create an isolated Python environment.'],
 ['Python tests','python3 -m unittest discover','Testing','Run built-in Python tests.'],
 ['Disk space','df -h','Files','Inspect available disk space.'],
 ['Directory size','du -sh .','Files','Inspect current directory size.'],
 ['Find TypeScript','find src -name "*.ts"','Files','List TypeScript source paths.'],
 ['Find components','find src -name "*.tsx"','Files','List React component paths.'],
 ['Search project text','rg -n TODO src','Files','Requires ripgrep installed.'],
 ['List source paths','rg --files src','Files','List source files with ripgrep.'],
 ['Ollama version','ollama --version','Models','Inspect installed runtime.'],
 ['Gemma model details','ollama show gemma4:12b','Models','Inspect installed Gemma metadata.'],
 ['Download Gemma','ollama pull gemma4:12b','Models','Large download; do not duplicate an existing pull.'],
 ['Unload Gemma','ollama stop gemma4:12b','Models','Release model memory.'],
 ['Verify local chat','node --env-file=.env --env-file=.env.local --experimental-strip-types scripts/verify-local-gemma.mjs','Models','Real generation test followed by activation on success.'],
 ['Gemma setup log','tail -n 40 .local/gemma-activation.log','Models','Inspect background activation result.'],
 ['Image setup log','tail -n 40 .local/z-image-activation.log','Models','Inspect background image verification result.'],
 ['Model setup processes','pgrep -fl finish-model-setup','Models','Inspect local setup watcher.'],
 ['Image output metadata','file .local/z-image-verification.png','Media','Inspect generated image file type.'],
 ['Media file size','du -h .local/z-image-verification.png','Media','Inspect verification image size.'],
 ['ImageMagick version','magick -version','Media','Requires ImageMagick installed.'],
 ['Video tool version','ffmpeg -version','Media','Requires FFmpeg installed.'],
 ['Inspect video','ffprobe -hide_banner input.mp4','Media','Replace input.mp4 with your video path.'],
 ['Extract first video frame','ffmpeg -n -i input.mp4 -frames:v 1 preview.png','Media','Creates preview without overwriting an existing file.'],
 ['Inspect PDF metadata','pdfinfo document.pdf','Documents','Requires Poppler.'],
 ['Extract PDF text','pdftotext document.pdf -','Documents','Requires Poppler; prints document text locally.'],
]
CODING_COMMANDS.push(...HOST_COMMANDS.map(([title,command,category,detail])=>({title,command,category,detail,sandbox:false})))

/** Parameterized recipes, not 100,000 distinct CLI operations. No generated recipe auto-executes. */
export const COMMAND_LIBRARY_SIZE = 100000
export const COMMAND_CATEGORIES = [...new Set(CODING_COMMANDS.map(command => command.category))]
const RECIPE_PATHS = Array.from({length:1000},(_,index)=>`src/module-${String(index+1).padStart(4,'0')}.js`)
function quoteShell(value:string){return `'${value.replace(/'/g,`'\\''`)}'`}
export function commandAt(index:number):CodingCommand {
 if(!Number.isInteger(index)||index<0||index>=COMMAND_LIBRARY_SIZE)throw new RangeError('Invalid command index')
 if(index<CODING_COMMANDS.length)return CODING_COMMANDS[index]
 const recipe=index-CODING_COMMANDS.length
 const base=CODING_COMMANDS[recipe%CODING_COMMANDS.length]
 const target=RECIPE_PATHS[Math.floor(recipe/CODING_COMMANDS.length)]
 const file=quoteShell(target)
 // Execute the documented base operation from a selected module's directory.
 // The directory is an explicit example parameter, never an existing-path assertion.
 const directory=target.replace(/\/[^/]+$/,'')+`/task-${String(Math.floor(recipe/CODING_COMMANDS.length)+1).padStart(4,'0')}`
 return {...base,title:`${base.title} · recipe ${Math.floor(recipe/CODING_COMMANDS.length)+1}`,command:`(cd ${quoteShell(directory)} && ${base.command})`,detail:`Parameterized template: replace ${directory} with your actual project directory before use. ${base.detail} Reference file: ${file}.`,sandbox:false}
}
export function searchCommandLibrary(search:string,category:string,page:number,pageSize=24){
 const terms=search.toLowerCase().trim().split(/\s+/).filter(Boolean)
 const items:Array<{id:number;entry:CodingCommand}>=[]
 let total=0
 const offset=Math.max(0,page)*pageSize
 for(let id=0;id<COMMAND_LIBRARY_SIZE;id++){
  const entry=commandAt(id)
  if(category!=='All'&&entry.category!==category)continue
  const text=`${entry.title} ${entry.command} ${entry.detail} ${entry.category}`.toLowerCase()
  if(!terms.every(term=>text.includes(term)))continue
  if(total>=offset&&items.length<pageSize)items.push({id,entry})
  total++
 }
 return {items,total,pages:Math.ceil(total/pageSize)}
}
